import { tool } from '@openai/agents';
import { z } from 'zod';
import {
  extractKnowledgeTitle,
  queryKnowledgeBase,
  resolveKnowledgeSourceUrl,
} from '../../lib/cnb-knowledge.mjs';
import type { AgentEnv } from '../_model';

export const KNOWLEDGE_TOOL_NAME = 'query_knowledge_base';
export const MAX_KNOWLEDGE_SEARCHES = 2;

export type KnowledgeSummary = {
  status: 'ok' | 'empty' | 'error';
  content: string;
};

export function createKnowledgeTool(
  env: AgentEnv,
  signal: AbortSignal,
  onResult: (callId: string | undefined, summary: KnowledgeSummary) => void,
) {
  let searches = 0;
  return tool({
    name: KNOWLEDGE_TOOL_NAME,
    description: 'Search CNB for project documentation and source links. Use a second query only to fill a specific gap in the first results.',
    parameters: z.object({
      query: z.string().min(2).max(500).describe('A focused documentation question.'),
      top_k: z.number().int().min(1).max(8).nullable().describe('Maximum results. Use null for the default of 5.'),
    }),
    isEnabled: () => searches < MAX_KNOWLEDGE_SEARCHES,
    async execute({ query, top_k }, _context, details) {
      if (searches >= MAX_KNOWLEDGE_SEARCHES) return 'Search budget exhausted. Answer from the evidence already retrieved.';
      searches += 1;
      const callId = details?.toolCall?.callId;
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
          const rawSource = firstString(metadata, ['url', 'source']) || firstString(item, ['url', 'source']);
          const rawPath = firstString(metadata, ['path']) || firstString(item, ['path']);
          const { title } = extractKnowledgeTitle({ item, metadata, content, path: rawPath });
          const url = resolveKnowledgeSourceUrl({
            url: rawSource,
            path: rawPath,
            knowledgeBaseUrl: env.CNB_KNOWLEDGE_BASE_URL,
            siteUrl: env.DOCS_SITE_URL,
            docsRoot: env.DOCS_SOURCE_DIR,
          });
          return [{
            title,
            url,
            content: content.slice(0, 1800),
          }];
        }).slice(0, topK);

        if (!hits.length) {
          onResult(callId, { status: 'empty', content: '没有检索到相关文档' });
          return 'No matching documentation was found.';
        }

        onResult(callId, { status: 'ok', content: `已找到 ${hits.length} 条文档片段` });
        return JSON.stringify(hits);
      } catch (error) {
        signal.throwIfAborted();
        console.error('[agent/chat] CNB search failed', error instanceof Error ? error.name : 'Unknown error');
        onResult(callId, { status: 'error', content: '知识库查询失败' });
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
