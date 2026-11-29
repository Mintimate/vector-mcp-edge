import OpenAI from 'openai';
import { getCurrentSpan, OpenAIChatCompletionsModel, Usage, type ModelRequest, type StreamEventResponseCompleted } from '@openai/agents';

const DEFAULT_MODEL = '@makers/deepseek-v4-flash';
const MAX_PREAMBLE_CHARS = 180;
const PREAMBLE_PREFIX_CHARS = 32;
const NEED_MORE_EVIDENCE = 'NEED_MORE_EVIDENCE';
const CHINESE_SEARCH_PREAMBLE = /^(?:让我|我(?:再|先|会|将|来|需要|还要)|(?:下面|接下来)我?)\s*(?:(?:再|先|去|来|进一步)\s*)*(?:检索|查询|搜索|查找|查阅|查一下|查一查)(?![了过到])/;
const ENGLISH_SEARCH_PREAMBLE = /^(?:let me|i(?:['’]ll| will| need to))\s+(?:also |first |now |try to )*(?:search|look up|check|verify)\b/i;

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

function canStreamAnswer(text: string, canRequestSearch: boolean) {
  const start = answerStart(text);
  if (!start) return false;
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
    const answerInstruction = 'Answer directly from the search results. State which details the results did not establish.';
    const searchInstruction = canRequestSearch
      ? ` If a narrower search is needed to answer a specific part, output only ${NEED_MORE_EVIDENCE}. The application will handle the search.`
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
      systemInstructions: `${request.systemInstructions ?? ''}\n\nYour last attempt only announced a search. If a tool is available and you need specific evidence, call it now. Otherwise give the user the actual answer now, including any limits in the available evidence. Start with the answer itself.`,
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
      } else if (event.type === 'output_text_delta' && !streamingAnswer) {
        text += event.delta;
        // While tools are available, later chunks can still turn this into a tool call.
        if (!request.tools.length && canStreamAnswer(text, canRequestSearch)) {
          streamingAnswer = true;
          yield { ...event, delta: text };
        }
      } else {
        yield event;
      }
    }
    if (!completed) return;

    const hasToolCall = completed.response.output.some(item => item.type === 'function_call');
    const start = answerStart(text);
    const needsRetry = !streamingAnswer && !hasToolCall &&
      (isSearchPreamble(start) || (canRequestSearch && searchRequestStart(start).startsWith(NEED_MORE_EVIDENCE)));
    if (!streamingAnswer && !hasToolCall && !needsRetry && text) {
      yield { type: 'output_text_delta' as const, delta: text };
    }
    return { event: completed, needsRetry };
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
  return { parallelToolCalls: false, providerData };
}
