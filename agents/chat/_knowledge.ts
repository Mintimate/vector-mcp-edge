import { tool } from '@openai/agents';
import { z } from 'zod';
import { queryKnowledgeBase } from '../../lib/cnb-knowledge.mjs';
import type { AgentEnv } from '../_model';

export const KNOWLEDGE_TOOL_NAME = 'query_knowledge_base';

type KnowledgeSummary = {
  status: 'ok' | 'empty' | 'error';
  content: string;
};

export function createKnowledgeTool(
  env: AgentEnv,
  signal: AbortSignal,
  onResult: (summary: KnowledgeSummary) => void,
) {
  let searched = false;
  return tool({
    name: KNOWLEDGE_TOOL_NAME,
    description: 'Search CNB for vector-mcp-edge documentation and source links. Use once for factual questions in scope.',
    parameters: z.object({
      query: z.string().min(2).max(500).describe('A focused documentation question.'),
      top_k: z.number().int().min(1).max(8).nullable().describe('Maximum results. Use null for the default of 5.'),
    }),
    isEnabled: () => !searched,
    async execute({ query, top_k }) {
      if (searched) return 'Use the documentation already retrieved in this turn.';
      searched = true;
      const topK = top_k ?? 5;
      try {
        const payload = await queryKnowledgeBase({
          url: env.CNB_KNOWLEDGE_BASE_URL,
          token: env.CNB_KNOWLEDGE_BASE_TOKEN,
          query,
          topK,
          signal,
        });
        const hits = collectItems(payload).flatMap(item => {
          if (!isRecord(item)) return [];
          const content = firstString(item, ['chunk', 'content', 'text', 'pageContent', 'page_content']);
          if (!content) return [];
          const metadata = isRecord(item.metadata) ? item.metadata : {};
          const source = firstString(metadata, ['url', 'source']) || firstString(item, ['url', 'source']);
          return [{
            title: firstString(metadata, ['name', 'title', 'path']) || firstString(item, ['title', 'name']),
            url: source && /^https?:\/\//i.test(source) ? source : undefined,
            content: content.slice(0, 1800),
          }];
        }).slice(0, topK);

        if (!hits.length) {
          onResult({ status: 'empty', content: '没有检索到相关文档' });
          return 'No matching documentation was found.';
        }

        onResult({ status: 'ok', content: `已找到 ${hits.length} 条文档片段` });
        return JSON.stringify(hits);
      } catch (error) {
        signal.throwIfAborted();
        console.error('[agent/chat] CNB search failed', error instanceof Error ? error.name : 'Unknown error');
        onResult({ status: 'error', content: '知识库查询失败' });
        return 'CNB knowledge retrieval failed. Tell the user that documentation could not be verified.';
      }
    },
  });
}

function collectItems(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return [];
  for (const key of ['data', 'results', 'documents', 'chunks', 'items', 'list']) {
    const nested = value[key];
    if (Array.isArray(nested) || isRecord(nested)) return collectItems(nested);
  }
  return [value];
}

function firstString(value: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
