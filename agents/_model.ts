import OpenAI from 'openai';
import {
  getCurrentSpan,
  OpenAIChatCompletionsModel,
  Usage,
  type ModelRequest,
  type StreamEventResponseCompleted,
} from '@openai/agents';

const DEFAULT_MODEL = '@makers/deepseek-v4-flash';
const DEFAULT_MAX_TOKENS = 4096;
const MAX_PREAMBLE_CHARS = 240;
const STREAM_PREFIX_CHARS = 36;
const TOOL_TURN_STREAM_PREFIX_CHARS = 96;
const MAX_TAG_BUFFER_CHARS = 80;
const MAX_SUPPRESS_CHARS = 1_500;
const KNOWLEDGE_TOOL_FALLBACK = 'query_knowledge_base';

const CHINESE_DIRECT_SEARCH_PREAMBLE =
  /^(?:让我|我(?:再|先|会|将|来|需要|还要|还得|准备|去)|先(?:去|来|再|补充|进一步)?|(?:下面|接下来)我?)\s*[^。\n！？!?]{0,44}?(?:检索|查询|搜索|查找|查阅|查一下|查一查|核实一下|确认一下)(?![了过到]|结果)/;
const CHINESE_CONTEXT_SEARCH_PREAMBLE =
  /^(?:目前|当前|现有|刚才|上面|第一[次轮])[^。\n]{0,68}?(?:让我|我(?:再|先|会|将|来|需要|还要|还得|去)|再(?:补充|进一步|继续)?)\s*[^。\n！？!?]{0,36}?(?:检索|查询|搜索|查找|查阅|查一下|查一查)(?![了过到]|结果)/;
const ENGLISH_SEARCH_PREAMBLE =
  /^(?:let me|i(?:['’]ll| will| need to| am going to)|first,? let me)\s+[^.\n!?]{0,56}?\b(?:search|look up|query|retrieve|check|verify)\b/i;

const PSEUDO_TOOL_TAG_NAME_RE =
  /^(?:ask_[a-z0-9_-]+|tool_?calls?|function_?calls?|call_?tool|tool_?use|invoke|query_knowledge_base|search_knowledge_base|knowledge_search|search_docs)$/i;
const WRAPPER_TAG_NAME_RE = /^(?:answer|final_answer)$/i;
const TAG_OPEN_RE = /^<(\/?)((?:[|｜]dsml[|｜])?[a-z][a-z0-9_-]*)(?:\s[^>]*)?(\/?)>$/i;
const TRAILING_NEED_MORE_EVIDENCE_RE = /\n*\s*NEED_MORE_EVIDENCE\s*$/i;
const MARKDOWN_STRUCTURED_BODY_RE = /\n\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```|~~~|\|)/;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTagName(rawName: string) {
  return rawName.replace(/^[|｜]dsml[|｜]/i, '').toLowerCase();
}

function classifyTagName(rawName: string): 'pseudo_tool' | 'wrapper' | null {
  const normalized = normalizeTagName(rawName);
  if (PSEUDO_TOOL_TAG_NAME_RE.test(normalized)) return 'pseudo_tool';
  if (WRAPPER_TAG_NAME_RE.test(normalized)) return 'wrapper';
  return null;
}

function looksLikeTruncatedToolPayload(buffer: string, openedAtLineStart: boolean): boolean {
  const trimmed = buffer.trim();
  if (!trimmed) return true;
  if (/^[{[<"']/.test(trimmed)) return true;
  if (openedAtLineStart && /(?:^|\s)(?:"?query"?\s*:|<query>)/i.test(trimmed)) return true;
  return false;
}

/**
 * 流式过滤模型偶发输出的伪工具调用标签（如 <ask_makers>...</ask_makers>、<tool_call>...</tool_call>）
 * 以及外层包装标签（如 <answer> / </answer>），同时保留代码块、行内代码以及未闭合的正文尖括号内容。
 */
export class PseudoToolTagFilter {
  #inFenceChar: string | null = null;
  #inFenceLen = 0;
  #inInlineTicks = 0;
  #atLineStart = true;
  #lineBuf = '';
  #pendingWhitespace = '';
  #delimiterRun = '';
  #tagBuffer = '';
  #tagOpenedAtLineStart = false;
  #suppressingRawTag: string | null = null;
  #suppressOpenTag = '';
  #suppressOpenedAtLineStart = false;
  #suppressBuffer = '';
  #suppressedPseudoTool = false;
  #strippedWrapper = false;
  #hasEmitted = false;

  get suppressedAny() {
    return this.#suppressedPseudoTool || this.#strippedWrapper;
  }

  get suppressedPseudoTool() {
    return this.#suppressedPseudoTool;
  }

  get inProgressTag() {
    return Boolean(this.#tagBuffer || this.#suppressingRawTag);
  }

  push(chunk: string): string {
    if (!chunk) return '';
    let out = '';
    let i = 0;

    while (i < chunk.length) {
      if (this.#suppressingRawTag) {
        this.#suppressBuffer += chunk[i++];
        const closeRe = new RegExp(`</${escapeRegex(this.#suppressingRawTag)}\\s*>`, 'i');
        const match = closeRe.exec(this.#suppressBuffer);
        if (match) {
          let rest = this.#suppressBuffer.slice(match.index + match[0].length);
          this.#suppressingRawTag = null;
          this.#suppressOpenTag = '';
          this.#suppressBuffer = '';
          this.#suppressedPseudoTool = true;
          this.#atLineStart = true;
          this.#lineBuf = '';
          if (!this.#hasEmitted) rest = rest.replace(/^(?:\r?\n)+/, '');
          if (rest) out += this.push(rest);
        } else if (this.#suppressBuffer.length > MAX_SUPPRESS_CHARS) {
          // Exceeded plausible tool-call block length without a closing tag: restore prose intact.
          const restoredOpen = this.#suppressOpenTag;
          const restoredRest = this.#suppressBuffer;
          this.#suppressingRawTag = null;
          this.#suppressOpenTag = '';
          this.#suppressBuffer = '';
          out += this.#emit(restoredOpen);
          this.#atLineStart = false;
          if (restoredRest) out += this.push(restoredRest);
        }
        continue;
      }

      const ch = chunk[i++];

      if (this.#delimiterRun) {
        if (ch === this.#delimiterRun[0]) {
          this.#delimiterRun += ch;
          continue;
        }
        out += this.#resolveDelimiterRun();
      }

      if (this.#tagBuffer) {
        if (ch === '>') {
          const candidate = this.#tagBuffer + '>';
          const match = candidate.match(TAG_OPEN_RE);
          const kind = match ? classifyTagName(match[2]) : null;
          if (match && kind === 'wrapper') {
            this.#strippedWrapper = true;
            this.#tagBuffer = '';
            if (!this.#hasEmitted) this.#pendingWhitespace = '';
          } else if (match && kind === 'pseudo_tool') {
            this.#tagBuffer = '';
            const isClosing = Boolean(match[1]);
            const isSelfClosing = Boolean(match[3]);
            if (isClosing || isSelfClosing) {
              this.#suppressedPseudoTool = true;
              this.#pendingWhitespace = '';
            } else {
              this.#suppressingRawTag = match[2];
              this.#suppressOpenTag = candidate;
              this.#suppressOpenedAtLineStart = this.#tagOpenedAtLineStart;
              this.#suppressBuffer = '';
            }
          } else {
            out += this.#emit(candidate);
            this.#tagBuffer = '';
            this.#atLineStart = false;
          }
          continue;
        }

        const nextCandidate = this.#tagBuffer + ch;
        if (
          nextCandidate.length > MAX_TAG_BUFFER_CHARS ||
          ch === '\n' ||
          ch === '\r' ||
          ch === '<' ||
          !this.#isPossibleTagPrefix(nextCandidate)
        ) {
          out += this.#emit(this.#tagBuffer);
          this.#tagBuffer = '';
          this.#atLineStart = false;
          // Re-process `ch` so backticks, newlines, or a new `<` are handled properly.
          i -= 1;
        } else {
          this.#tagBuffer = nextCandidate;
        }
        continue;
      }

      if (this.#inFenceChar) {
        if (this.#updateFenceLine(ch)) {
          this.#pendingWhitespace += ch;
        } else {
          out += ch;
          this.#hasEmitted = true;
        }
        continue;
      }

      if (this.#inInlineTicks > 0) {
        if (ch === '`') {
          this.#delimiterRun = '`';
          continue;
        }
        out += ch;
        this.#hasEmitted = true;
        if (ch === '\n') {
          // Avoid letting an unmatched stray backtick disable filtering across paragraphs.
          this.#inInlineTicks = 0;
          this.#atLineStart = true;
          this.#lineBuf = '';
        }
        continue;
      }

      if (ch === '\n' || ch === '\r') {
        if (this.#hasEmitted || !this.suppressedAny) {
          this.#pendingWhitespace += ch;
        }
        this.#atLineStart = true;
        this.#lineBuf = '';
        continue;
      }

      if ((ch === ' ' || ch === '\t') && this.#atLineStart) {
        this.#pendingWhitespace += ch;
        if (this.#lineBuf.length < 4) this.#lineBuf += ch;
        continue;
      }

      if (ch === '<') {
        this.#tagBuffer = '<';
        this.#tagOpenedAtLineStart = this.#atLineStart;
        continue;
      }

      if (ch === '`' || (ch === '~' && this.#atLineStart)) {
        this.#delimiterRun = ch;
        continue;
      }

      out += this.#emit(ch);
      this.#atLineStart = false;
    }

    return out;
  }

  flush(): string {
    if (this.#suppressingRawTag) {
      const openTag = this.#suppressOpenTag;
      const buffered = this.#suppressBuffer;
      const openedAtLineStart = this.#suppressOpenedAtLineStart;
      this.#suppressingRawTag = null;
      this.#suppressOpenTag = '';
      this.#suppressBuffer = '';

      if (looksLikeTruncatedToolPayload(buffered, openedAtLineStart)) {
        this.#suppressedPseudoTool = true;
        this.#pendingWhitespace = '';
        this.#delimiterRun = '';
        return '';
      }
      // Inline unclosed tag followed by normal prose (e.g. "出现 <tool_call> 事件"): keep prose intact.
      let restored = this.#emit(openTag);
      this.#atLineStart = false;
      if (buffered) restored += this.push(buffered);
      return restored + this.flush();
    }

    let out = '';
    if (this.#delimiterRun) {
      out += this.#resolveDelimiterRun();
    }
    if (this.#tagBuffer) {
      out += this.#emit(this.#tagBuffer);
      this.#tagBuffer = '';
    }
    if (this.#pendingWhitespace) {
      if (!this.suppressedAny) out += this.#pendingWhitespace;
      this.#pendingWhitespace = '';
    }
    return out;
  }

  #resolveDelimiterRun(): string {
    const run = this.#delimiterRun;
    this.#delimiterRun = '';
    const ch = run[0];
    if (this.#inInlineTicks > 0) {
      if (ch === '`' && run.length === this.#inInlineTicks) {
        this.#inInlineTicks = 0;
      }
      this.#hasEmitted = true;
      return run;
    }
    const out = this.#emit(run);
    if (this.#atLineStart && run.length >= 3 && /^\s{0,3}$/.test(this.#lineBuf)) {
      this.#inFenceChar = ch;
      this.#inFenceLen = run.length;
      this.#atLineStart = false;
      this.#lineBuf = '';
    } else if (ch === '`') {
      this.#inInlineTicks = run.length;
      this.#atLineStart = false;
    } else {
      this.#atLineStart = false;
    }
    return out;
  }

  #emit(text: string): string {
    const combined = this.#pendingWhitespace + text;
    this.#pendingWhitespace = '';
    if (combined) this.#hasEmitted = true;
    return combined;
  }

  #isPossibleTagPrefix(buf: string): boolean {
    if (buf.length === 1) return buf === '<';
    if (buf.length === 2) return /^<[a-z/|｜]$/i.test(buf);
    const spaceIdx = buf.search(/\s/);
    if (spaceIdx !== -1) {
      const namePart = buf.slice(1, spaceIdx).replace(/^\//, '');
      return classifyTagName(namePart) !== null;
    }
    return /^<\/?(?:[|｜](?:d(?:s(?:m(?:l[|｜]?)?)?)?)?)?[a-z0-9_-]*$/i.test(buf);
  }

  #updateFenceLine(ch: string): boolean {
    if (ch === '\n' || ch === '\r') {
      const closeFence = new RegExp(`^\\s{0,3}${escapeRegex(this.#inFenceChar!)}{${this.#inFenceLen},}\\s*$`);
      const closed = closeFence.test(this.#lineBuf);
      if (closed) {
        this.#inFenceChar = null;
        this.#inFenceLen = 0;
      }
      this.#lineBuf = '';
      this.#atLineStart = true;
      return closed;
    } else if (this.#lineBuf.length < 32) {
      this.#lineBuf += ch;
    }
    return false;
  }
}

export function inspectPseudoToolTags(text: string): {
  cleaned: string;
  suppressedPseudoTool: boolean;
  inProgressTag: boolean;
} {
  if (!text) return { cleaned: '', suppressedPseudoTool: false, inProgressTag: false };
  const filter = new PseudoToolTagFilter();
  const pushed = filter.push(text);
  const inProgressTag = filter.inProgressTag;
  const flushed = filter.flush();
  let cleaned = (pushed + flushed).replace(TRAILING_NEED_MORE_EVIDENCE_RE, '');
  if (filter.suppressedAny) cleaned = cleaned.trimEnd();
  return {
    cleaned,
    suppressedPseudoTool: filter.suppressedPseudoTool,
    inProgressTag,
  };
}

export function stripPseudoToolTags(text: string): string {
  return inspectPseudoToolTags(text).cleaned;
}

export interface RecoveredToolCallItem {
  id: string;
  type: 'function_call';
  callId: string;
  name: string;
  status: 'completed';
  arguments: string;
}

function parseQueryPayload(rawBody: string): { query: string; topK?: number | null } | null {
  const body = rawBody.trim();
  if (!body) return null;

  // 1. JSON payload: {"query": "..."} or {"name": "...", "arguments": {"query": "..."}}
  const jsonStart = body.indexOf('{');
  const jsonEnd = body.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(body.slice(jsonStart, jsonEnd + 1)) as Record<string, unknown>;
      const nestedArgs = typeof parsed.arguments === 'string'
        ? (JSON.parse(parsed.arguments) as Record<string, unknown>)
        : (parsed.arguments && typeof parsed.arguments === 'object'
            ? (parsed.arguments as Record<string, unknown>)
            : (parsed.parameters && typeof parsed.parameters === 'object'
                ? (parsed.parameters as Record<string, unknown>)
                : parsed));
      const query = typeof nestedArgs.query === 'string' ? nestedArgs.query.trim() : '';
      const rawTopK = nestedArgs.top_k;
      const topK = typeof rawTopK === 'number' && Number.isInteger(rawTopK) ? rawTopK : null;
      if (query.length >= 2 && query.length <= 500) {
        return { query, topK };
      }
    } catch {
      // Fall through to XML/plain extraction.
    }
  }

  // 2. XML / DSML parameter tags: <query>...</query> or <parameter name="query">...</parameter>
  const xmlQueryMatch =
    body.match(/<(?:[|｜]dsml[|｜])?parameter\b[^>]*\bname=["']query["'][^>]*>([\s\S]*?)<\/(?:[|｜]dsml[|｜])?parameter\s*>/i) ??
    body.match(/<query\b[^>]*>([\s\S]*?)<\/query\s*>/i);
  if (xmlQueryMatch) {
    const query = xmlQueryMatch[1].trim();
    const xmlTopKMatch =
      body.match(/<(?:[|｜]dsml[|｜])?parameter\b[^>]*\bname=["']top_k["'][^>]*>\s*(\d+)\s*<\/(?:[|｜]dsml[|｜])?parameter\s*>/i) ??
      body.match(/<top_k\b[^>]*>\s*(\d+)\s*<\/top_k\s*>/i);
    const topK = xmlTopKMatch ? Number(xmlTopKMatch[1]) : null;
    if (query.length >= 2 && query.length <= 500) {
      return { query, topK };
    }
  }

  // 3. Plain-text query inside <query_knowledge_base>...</query_knowledge_base> or <ask_makers>...</ask_makers>
  if (!/^[<{[]/.test(body) && !body.includes('\n\n') && body.length >= 2 && body.length <= 300) {
    return { query: body, topK: null };
  }

  return null;
}

export function recoverPseudoToolCall(
  rawText: string,
  tools: ModelRequest['tools'],
  responseId?: string,
): RecoveredToolCallItem | null {
  if (!rawText || !tools.length) return null;
  const knowledgeTool = tools.find(
    (item): item is Extract<ModelRequest['tools'][number], { type: 'function' }> =>
      item.type === 'function' && item.name === KNOWLEDGE_TOOL_FALLBACK,
  ) ?? tools.find(
    (item): item is Extract<ModelRequest['tools'][number], { type: 'function' }> => item.type === 'function',
  );
  if (!knowledgeTool) return null;

  const blockRe = /<((?:[|｜]dsml[|｜])?[a-z][a-z0-9_-]*)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(rawText)) !== null) {
    if (classifyTagName(match[1]) !== 'pseudo_tool') continue;
    const parsed = parseQueryPayload(match[2]);
    if (!parsed) continue;
    return {
      id: responseId || 'fc_recovered',
      type: 'function_call',
      callId: `call_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      name: knowledgeTool.name,
      status: 'completed',
      arguments: JSON.stringify({ query: parsed.query, top_k: parsed.topK ?? null }),
    };
  }
  return null;
}

function sanitizeCompletedEvent(
  completed: StreamEventResponseCompleted,
  options: { dropToolCalls?: boolean } = {},
): StreamEventResponseCompleted {
  let changed = false;
  const output = completed.response.output.flatMap(item => {
    if (options.dropToolCalls && item.type === 'function_call') {
      changed = true;
      return [];
    }
    if (item.type !== 'message' || !Array.isArray(item.content)) return [item];
    let itemChanged = false;
    const content = item.content.map(part => {
      if (part.type !== 'output_text' || typeof part.text !== 'string') return part;
      const cleaned = stripPseudoToolTags(part.text);
      if (cleaned === part.text) return part;
      itemChanged = true;
      return { ...part, text: cleaned };
    });
    if (!itemChanged) return [item];
    changed = true;
    return [{ ...item, content }];
  });
  return changed ? { ...completed, response: { ...completed.response, output } } : completed;
}

export function answerStart(text: string) {
  return text.trim().replace(/^(?:好的?|稍等|明白|收到)[，,。！!：:\s]+/, '');
}

export function isSearchPreamble(text: string): boolean {
  const start = answerStart(text);
  if (!start || start.length > MAX_PREAMBLE_CHARS) return false;
  if (MARKDOWN_STRUCTURED_BODY_RE.test(start) || /\n\s*\S/.test(start)) return false;
  // Reject multi-sentence answers whose second sentence is already delivering substantive explanation.
  const sentences = start.split(/[。！？!?]+/).map(s => s.trim()).filter(Boolean);
  if (sentences.length > 2) return false;

  return (
    CHINESE_DIRECT_SEARCH_PREAMBLE.test(start) ||
    CHINESE_CONTEXT_SEARCH_PREAMBLE.test(start) ||
    ENGLISH_SEARCH_PREAMBLE.test(start)
  );
}

function isPotentialTagStart(start: string) {
  if (!start.startsWith('<')) return false;
  const closeIdx = start.indexOf('>');
  if (closeIdx === -1) {
    return start.length <= MAX_TAG_BUFFER_CHARS;
  }
  const openTag = start.slice(0, closeIdx + 1);
  const match = openTag.match(TAG_OPEN_RE);
  return Boolean(match && classifyTagName(match[2]) !== null);
}

export function canStreamAnswer(text: string, hasTools = false): boolean {
  const start = answerStart(text);
  if (!start) return false;
  if (isPotentialTagStart(start)) return false;
  if (isSearchPreamble(start)) return false;

  const firstLine = start.split(/\r?\n/, 1)[0];
  if (MARKDOWN_STRUCTURED_BODY_RE.test(start) && !isSearchPreamble(firstLine)) {
    return true;
  }

  const minPrefix = hasTools ? TOOL_TURN_STREAM_PREFIX_CHARS : STREAM_PREFIX_CHARS;
  if (start.length < minPrefix) return false;
  return true;
}

export class IncompleteAnswerError extends Error {
  override name = 'IncompleteAnswerError';
}

class GatewayChatCompletionsModel extends OpenAIChatCompletionsModel {
  #retriedSearchPreamble = false;
  private readonly hasSearched: () => boolean;

  constructor(client: OpenAI, model: string, hasSearched: () => boolean) {
    super(client, model);
    this.hasSearched = hasSearched;
  }

  get retriedSearchPreamble() {
    return this.#retriedSearchPreamble;
  }

  async *getStreamedResponse(request: ModelRequest) {
    const hasSearched = this.hasSearched();
    const first = yield* this.streamCandidate(request, hasSearched);
    if (!first) return;
    if (!first.needsRetry) {
      yield first.event;
      return;
    }

    this.#retriedSearchPreamble = true;
    request.signal?.throwIfAborted();

    const forceDirectAnswer = hasSearched || request.tools.length === 0;
    const retryRequest: ModelRequest = forceDirectAnswer
      ? {
          ...request,
          tools: [],
          modelSettings: { ...request.modelSettings, toolChoice: undefined },
          systemInstructions: `${request.systemInstructions ?? ''}\n\nYour previous attempt stopped after announcing a search instead of answering. Give the user a clear, complete final answer now based on the retrieved documentation already in this conversation. Start immediately with the answer itself.`,
        }
      : {
          ...request,
          systemInstructions: `${request.systemInstructions ?? ''}\n\nYour previous attempt only announced a search without invoking a tool. Invoke ${KNOWLEDGE_TOOL_FALLBACK} using native tool calling now if you need documentation evidence, or give the complete answer directly.`,
        };

    const second = yield* this.streamCandidate(retryRequest, hasSearched);
    if (!second || second.needsRetry) throw new IncompleteAnswerError();

    const usage = new Usage(first.event.response.usage);
    usage.add(new Usage(second.event.response.usage));
    yield { ...second.event, response: { ...second.event.response, usage } };
  }

  private async *streamCandidate(request: ModelRequest, hasSearched = false) {
    let completed: StreamEventResponseCompleted | undefined;
    let rawText = '';
    let streamingAnswer = false;
    let sawNativeToolCall = false;
    const hasTools = request.tools.length > 0;
    const canStreamWhileRunning = !hasTools || hasSearched;
    const tagFilter = new PseudoToolTagFilter();

    for await (const event of super.getStreamedResponse(request)) {
      if (event.type === 'response_done') {
        completed = event;
        if (request.tracing === 'enabled_without_data') {
          const span = getCurrentSpan();
          if (span?.spanData.type === 'generation') {
            // The adapter omits usage when streaming output is excluded from traces.
            const { inputTokens, outputTokens } = event.response.usage;
            span.spanData.usage ??= { input_tokens: inputTokens, output_tokens: outputTokens };
          }
        }
      } else if (event.type === 'output_text_delta') {
        rawText += event.delta;
        if (!streamingAnswer) {
          if (canStreamWhileRunning && !sawNativeToolCall) {
            const probe = inspectPseudoToolTags(rawText);
            if (
              !probe.suppressedPseudoTool &&
              !probe.inProgressTag &&
              canStreamAnswer(probe.cleaned, hasTools)
            ) {
              streamingAnswer = true;
              const emitted = tagFilter.push(rawText);
              if (emitted) yield { ...event, delta: emitted };
            }
          }
        } else if (!sawNativeToolCall) {
          const filtered = tagFilter.push(event.delta);
          if (filtered) yield { ...event, delta: filtered };
        }
      } else {
        if (event.type === 'model') {
          const rawChunk = (event as { event?: { choices?: Array<{ index?: number; delta?: { tool_calls?: unknown[] } }> } }).event;
          const primaryChoice = rawChunk?.choices?.find(choice => choice.index === 0) ?? rawChunk?.choices?.[0];
          if (primaryChoice?.delta?.tool_calls?.length) {
            sawNativeToolCall = true;
          }
        }
        yield event;
      }
    }
    if (!completed) return;

    if (streamingAnswer) {
      const remainder = tagFilter.flush();
      if (remainder) yield { type: 'output_text_delta' as const, delta: remainder };
      return {
        event: sanitizeCompletedEvent(completed, { dropToolCalls: true }),
        needsRetry: false,
      };
    }

    const sanitizedCompleted = sanitizeCompletedEvent(completed);
    const hasNativeToolCall = sanitizedCompleted.response.output.some(item => item.type === 'function_call');
    if (hasNativeToolCall) {
      return { event: sanitizedCompleted, needsRetry: false };
    }

    if (hasTools) {
      const recovered = recoverPseudoToolCall(rawText, request.tools, sanitizedCompleted.response.id);
      if (recovered) {
        return {
          event: {
            ...sanitizedCompleted,
            response: {
              ...sanitizedCompleted.response,
              output: [recovered],
            },
          },
          needsRetry: false,
        };
      }
    }

    const { cleaned, suppressedPseudoTool } = inspectPseudoToolTags(rawText);
    const start = answerStart(cleaned);
    const emptyOutput = !cleaned.trim();
    const pseudoToolAttempt = suppressedPseudoTool && cleaned.trim().length <= MAX_PREAMBLE_CHARS;
    const needsRetry = emptyOutput || pseudoToolAttempt || isSearchPreamble(start);

    if (!needsRetry && cleaned) {
      yield { type: 'output_text_delta' as const, delta: cleaned };
    }
    return { event: sanitizedCompleted, needsRetry };
  }
}

export interface AgentEnv {
  AI_GATEWAY_API_KEY: string;
  AI_GATEWAY_BASE_URL: string;
  AI_GATEWAY_MODEL?: string;
  CNB_KNOWLEDGE_BASE_URL: string;
  CNB_KNOWLEDGE_BASE_TOKEN: string;
  DOCS_SITE_URL?: string;
  DOCS_SOURCE_DIR?: string;
}

export function getAgentEnv(source: Record<string, string | undefined> | undefined): AgentEnv {
  const env = source ?? {};
  const knowledgeUrl = env.CNB_KNOWLEDGE_BASE_URL || env.KNOWLEDGE_API_URL;
  const knowledgeToken = env.CNB_KNOWLEDGE_BASE_TOKEN || env.CNB_TOKEN;
  const missing = [
    !env.AI_GATEWAY_API_KEY?.trim() && 'AI_GATEWAY_API_KEY',
    !env.AI_GATEWAY_BASE_URL?.trim() && 'AI_GATEWAY_BASE_URL',
    !knowledgeUrl?.trim() && 'CNB_KNOWLEDGE_BASE_URL',
    !knowledgeToken?.trim() && 'CNB_KNOWLEDGE_BASE_TOKEN',
  ].filter(Boolean);
  if (missing.length) {
    throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  }

  return {
    AI_GATEWAY_API_KEY: env.AI_GATEWAY_API_KEY!.trim(),
    AI_GATEWAY_BASE_URL: env.AI_GATEWAY_BASE_URL!.trim().replace(/\/chat\/completions\/?$/, ''),
    AI_GATEWAY_MODEL: env.AI_GATEWAY_MODEL?.trim(),
    CNB_KNOWLEDGE_BASE_URL: knowledgeUrl!.trim(),
    CNB_KNOWLEDGE_BASE_TOKEN: knowledgeToken!.trim(),
    DOCS_SITE_URL: env.DOCS_SITE_URL?.trim() || undefined,
    DOCS_SOURCE_DIR: env.DOCS_SOURCE_DIR?.trim() || undefined,
  };
}

export function createGatewayModel(env: AgentEnv, hasSearched: () => boolean) {
  const client = new OpenAI({
    apiKey: env.AI_GATEWAY_API_KEY,
    baseURL: env.AI_GATEWAY_BASE_URL,
    timeout: 60_000,
  });
  return new GatewayChatCompletionsModel(client, resolveModelName(env), hasSearched);
}

function resolveModelName(env: AgentEnv): string {
  return env.AI_GATEWAY_MODEL || DEFAULT_MODEL;
}

export function gatewayModelSettings(env: AgentEnv) {
  const model = resolveModelName(env).toLowerCase();
  const providerData = model.includes('deepseek')
    ? { thinking: { type: 'disabled' } }
    : model.includes('qwen')
      ? { chat_template_kwargs: { enable_thinking: false } }
      : undefined;
  return { maxTokens: DEFAULT_MAX_TOKENS, parallelToolCalls: false, providerData };
}
