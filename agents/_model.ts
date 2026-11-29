import OpenAI from 'openai';
import { getCurrentSpan, OpenAIChatCompletionsModel, Usage, type ModelRequest, type StreamEventResponseCompleted } from '@openai/agents';

const DEFAULT_MODEL = '@makers/deepseek-v4-flash';
const MAX_PREAMBLE_CHARS = 180;
const CHINESE_SEARCH_PREAMBLE = /^(?:让我|我(?:再|先|会|将|来|需要|还要)|(?:下面|接下来)我?)\s*(?:(?:再|先|去|来|进一步)\s*)*(?:检索|查询|搜索|查找|查阅|查一下|查一查)(?![了过到])/;
const ENGLISH_SEARCH_PREAMBLE = /^(?:let me|i(?:['’]ll| will| need to))\s+(?:also |first |now |try to )*(?:search|look up|check|verify)\b/i;

function isSearchPreamble(text: string) {
  const trimmed = text.trim().replace(/^(?:好的?|稍等)[，,。！!\s]+/, '');
  return trimmed.length <= MAX_PREAMBLE_CHARS &&
    !/[\r\n]|[。！？!?]\s*\S/.test(trimmed) &&
    (CHINESE_SEARCH_PREAMBLE.test(trimmed) || ENGLISH_SEARCH_PREAMBLE.test(trimmed));
}

export class IncompleteAnswerError extends Error {
  override name = 'IncompleteAnswerError';
}

class GatewayChatCompletionsModel extends OpenAIChatCompletionsModel {
  #retriedSearchPreamble = false;

  get retriedSearchPreamble() {
    return this.#retriedSearchPreamble;
  }

  async *getStreamedResponse(request: ModelRequest) {
    const first = yield* this.streamCandidate(request);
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

  private async *streamCandidate(request: ModelRequest) {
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
        if (!request.tools.length && text.trim().length > MAX_PREAMBLE_CHARS) {
          streamingAnswer = true;
          yield { ...event, delta: text };
        }
      } else {
        yield event;
      }
    }
    if (!completed) return;

    const hasToolCall = completed.response.output.some(item => item.type === 'function_call');
    const needsRetry = !streamingAnswer && !hasToolCall && isSearchPreamble(text);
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
  };
}

export function createGatewayModel(env: AgentEnv) {
  const client = new OpenAI({
    apiKey: env.AI_GATEWAY_API_KEY,
    baseURL: env.AI_GATEWAY_BASE_URL,
    timeout: 60_000,
  });
  return new GatewayChatCompletionsModel(client, resolveModelName(env));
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
