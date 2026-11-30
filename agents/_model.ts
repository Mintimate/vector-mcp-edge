import OpenAI from 'openai';
import { getCurrentSpan, OpenAIChatCompletionsModel, Usage, type ModelRequest, type StreamEventResponseCompleted } from '@openai/agents';

const DEFAULT_MODEL = '@makers/deepseek-v4-flash';
const DEFAULT_MAX_TOKENS = 2048;
const MAX_PREAMBLE_CHARS = 180;
const PREAMBLE_PREFIX_CHARS = 32;
const NEED_MORE_EVIDENCE = 'NEED_MORE_EVIDENCE';
const CHINESE_SEARCH_PREAMBLE = /^(?:让我|我(?:再|先|会|将|来|需要|还要)|(?:下面|接下来)我?)\s*(?:(?:再|先|去|来|进一步)\s*)*(?:检索|查询|搜索|查找|查阅|查一下|查一查)(?![了过到])/;
const ENGLISH_SEARCH_PREAMBLE = /^(?:let me|i(?:['’]ll| will| need to))\s+(?:also |first |now |try to )*(?:search|look up|check|verify)\b/i;
const PSEUDO_TOOL_TAG_NAME_RE = /^(?:ask_[a-z0-9_-]+|tool_?call|function_?call|call_?tool|tool_?use|invoke|query_knowledge_base|search_knowledge_base|knowledge_search|search_docs)$/i;
const PSEUDO_TOOL_TAG_OPEN_RE = /^<(\/?)([a-z][a-z0-9_-]*)(?:\s[^>]*)?>$/i;
const TRAILING_NEED_MORE_EVIDENCE_RE = /\n+\s*NEED_MORE_EVIDENCE\s*$/i;
const MAX_TAG_BUFFER_CHARS = 64;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 流式拦截模型偶发吐出的伪工具调用 XML 标签（如 <ask_makers>...</ask_makers>、<tool_call>...</tool_call>），
 * 同时保留围栏代码块、行内代码以及正常 HTML/占位符尖括号内容。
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
  #suppressingTag: string | null = null;
  #suppressBuffer = '';
  #suppressedAny = false;
  #hasEmitted = false;

  get suppressedAny() {
    return this.#suppressedAny;
  }

  push(chunk: string): string {
    if (!chunk) return '';
    let out = '';
    let i = 0;

    while (i < chunk.length) {
      if (this.#suppressingTag) {
        this.#suppressBuffer += chunk[i++];
        const closeRe = new RegExp(`</${escapeRegex(this.#suppressingTag)}\\s*>`, 'i');
        const match = closeRe.exec(this.#suppressBuffer);
        if (match) {
          let rest = this.#suppressBuffer.slice(match.index + match[0].length);
          this.#suppressingTag = null;
          this.#suppressBuffer = '';
          this.#atLineStart = true;
          this.#lineBuf = '';
          if (!this.#hasEmitted) rest = rest.replace(/^(?:\r?\n)+/, '');
          if (rest) out += this.push(rest);
        } else {
          const keep = this.#suppressingTag.length + 16;
          if (this.#suppressBuffer.length > keep * 2) {
            this.#suppressBuffer = this.#suppressBuffer.slice(-keep);
          }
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
        if (ch === '<') {
          out += this.#emit(this.#tagBuffer);
          this.#tagBuffer = '<';
          continue;
        }
        this.#tagBuffer += ch;
        if (ch === '>') {
          const match = this.#tagBuffer.match(PSEUDO_TOOL_TAG_OPEN_RE);
          if (match && PSEUDO_TOOL_TAG_NAME_RE.test(match[2])) {
            this.#suppressedAny = true;
            this.#pendingWhitespace = '';
            this.#tagBuffer = '';
            if (!match[1]) {
              this.#suppressingTag = match[2].toLowerCase();
              this.#suppressBuffer = '';
            }
          } else {
            out += this.#emit(this.#tagBuffer);
            this.#tagBuffer = '';
          }
          continue;
        }
        if (
          this.#tagBuffer.length > MAX_TAG_BUFFER_CHARS ||
          ch === '\n' ||
          ch === '\r' ||
          !this.#isPossiblePseudoTagPrefix(this.#tagBuffer)
        ) {
          out += this.#emit(this.#tagBuffer);
          this.#tagBuffer = '';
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
        if (this.#hasEmitted || !this.#suppressedAny) {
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
    if (this.#suppressingTag) {
      this.#suppressingTag = null;
      this.#suppressBuffer = '';
      this.#pendingWhitespace = '';
      this.#delimiterRun = '';
      return '';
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
      if (!this.#suppressedAny) out += this.#pendingWhitespace;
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

  #isPossiblePseudoTagPrefix(buf: string): boolean {
    if (buf.length === 1) return buf === '<';
    if (buf.length === 2) return /^<[a-z/]$/i.test(buf);
    const spaceIdx = buf.search(/\s/);
    if (spaceIdx !== -1) {
      const namePart = buf.slice(1, spaceIdx).replace(/^\//, '');
      return PSEUDO_TOOL_TAG_NAME_RE.test(namePart);
    }
    return /^<\/?[a-z][a-z0-9_-]*$/i.test(buf);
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

export function stripPseudoToolTags(text: string): string {
  if (!text) return '';
  const filter = new PseudoToolTagFilter();
  let cleaned = filter.push(text) + filter.flush();
  cleaned = cleaned.replace(TRAILING_NEED_MORE_EVIDENCE_RE, '');
  if (filter.suppressedAny) cleaned = cleaned.trimEnd();
  return cleaned;
}

function sanitizeCompletedEvent(completed: StreamEventResponseCompleted): StreamEventResponseCompleted {
  let changed = false;
  const output = completed.response.output.map(item => {
    if (item.type !== 'message' || !Array.isArray(item.content)) return item;
    let itemChanged = false;
    const content = item.content.map(part => {
      if (part.type !== 'output_text' || typeof part.text !== 'string') return part;
      const cleaned = stripPseudoToolTags(part.text);
      if (cleaned === part.text) return part;
      itemChanged = true;
      return { ...part, text: cleaned };
    });
    if (!itemChanged) return item;
    changed = true;
    return { ...item, content };
  });
  return changed ? { ...completed, response: { ...completed.response, output } } : completed;
}

function answerStart(text: string) {
  return text.trim().replace(/^(?:好的?|稍等)[，,。！!\s]+/, '');
}

function isSearchPreamble(text: string) {
  return text.length <= MAX_PREAMBLE_CHARS &&
    !/[\r\n]|[。！？!?]\s*\S/.test(text) &&
    (CHINESE_SEARCH_PREAMBLE.test(text) || ENGLISH_SEARCH_PREAMBLE.test(text));
}

function searchRequestStart(text: string) {
  return text.replace(/^[\s`*'"‘“]+/, '').toUpperCase();
}

function isPotentialPseudoTagStart(start: string) {
  if (!start.startsWith('<')) return false;
  const closeIdx = start.indexOf('>');
  if (closeIdx === -1) {
    return start.length <= MAX_TAG_BUFFER_CHARS && /^<\/?[a-z][a-z0-9_\s-]*$/i.test(start);
  }
  const openTag = start.slice(0, closeIdx + 1);
  const match = openTag.match(PSEUDO_TOOL_TAG_OPEN_RE);
  return Boolean(match && PSEUDO_TOOL_TAG_NAME_RE.test(match[2]));
}

function canStreamAnswer(text: string, canRequestSearch: boolean) {
  const start = answerStart(text);
  if (!start) return false;
  if (isPotentialPseudoTagStart(start)) return false;
  if (canRequestSearch) {
    const signal = searchRequestStart(start);
    if (NEED_MORE_EVIDENCE.startsWith(signal) || signal.startsWith(NEED_MORE_EVIDENCE)) return false;
  }
  // A prefix like “我再” or “let me” can still become a search-only response.
  if (start.length < PREAMBLE_PREFIX_CHARS && /^[我让好稍下接li]/i.test(start)) return false;
  return !isSearchPreamble(start);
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
    const shouldAnswer = request.tools.length > 0 && this.hasSearched();
    const canRequestSearch = shouldAnswer && !this.#retriedSearchPreamble;
    const answerInstruction = 'Answer concisely and directly from the search results. Only note missing details if they are essential to the user\'s question. Do not call tools or output any XML/JSON tool-call tags in this response.';
    const searchInstruction = canRequestSearch
      ? ` Only if a critical part of the question is completely missing from the results, reply with the exact single token ${NEED_MORE_EVIDENCE} and nothing else (never append it after an answer).`
      : '';
    const answerRequest: ModelRequest = shouldAnswer ? {
      ...request,
      tools: [],
      modelSettings: { ...request.modelSettings, toolChoice: undefined },
      systemInstructions: `${request.systemInstructions ?? ''}\n\n${answerInstruction}${searchInstruction}`,
    } : request;
    const first = yield* this.streamCandidate(answerRequest, canRequestSearch);
    if (!first) return;
    if (!first.needsRetry) {
      yield first.event;
      return;
    }
    if (this.#retriedSearchPreamble) throw new IncompleteAnswerError();

    this.#retriedSearchPreamble = true;
    request.signal?.throwIfAborted();
    const second = yield* this.streamCandidate({
      ...request,
      systemInstructions: `${request.systemInstructions ?? ''}\n\nYour last attempt only announced or simulated a search. If a tool is available and you need specific evidence, call it now using the native tool schema. Otherwise give the user a concise actual answer now. Never write XML or JSON tool-call tags as plain text.`,
    });
    if (!second || second.needsRetry) throw new IncompleteAnswerError();

    const usage = new Usage(first.event.response.usage);
    usage.add(new Usage(second.event.response.usage));
    yield { ...second.event, response: { ...second.event.response, usage } };
  }

  private async *streamCandidate(request: ModelRequest, canRequestSearch = false) {
    let completed: StreamEventResponseCompleted | undefined;
    let text = '';
    let streamingAnswer = false;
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
        if (!streamingAnswer) {
          text += event.delta;
          // While tools are available, later chunks can still turn this into a tool call.
          if (!request.tools.length) {
            const candidate = stripPseudoToolTags(text);
            if (canStreamAnswer(candidate, canRequestSearch)) {
              streamingAnswer = true;
              const emitted = tagFilter.push(text);
              if (emitted) yield { ...event, delta: emitted };
            }
          }
        } else {
          const filtered = tagFilter.push(event.delta);
          if (filtered) yield { ...event, delta: filtered };
        }
      } else {
        yield event;
      }
    }
    if (!completed) return;

    if (streamingAnswer) {
      const remainder = tagFilter.flush();
      if (remainder) yield { type: 'output_text_delta' as const, delta: remainder };
    }

    const sanitizedCompleted = sanitizeCompletedEvent(completed);
    const hasToolCall = sanitizedCompleted.response.output.some(item => item.type === 'function_call');
    const cleanedText = stripPseudoToolTags(text);
    const start = answerStart(cleanedText);
    const onlyPseudoToolTag = !streamingAnswer && !hasToolCall && !cleanedText.trim() && Boolean(text.trim());
    const needsRetry = !streamingAnswer && !hasToolCall && (
      onlyPseudoToolTag ||
      isSearchPreamble(start) ||
      (canRequestSearch && searchRequestStart(start).startsWith(NEED_MORE_EVIDENCE))
    );
    if (!streamingAnswer && !hasToolCall && !needsRetry && cleanedText) {
      yield { type: 'output_text_delta' as const, delta: cleanedText };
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
