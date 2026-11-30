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
const DEFAULT_TOP_K = 5;
const MAX_TOP_K = 8;
const MAX_CHUNK_CHARS = 1_800;
const MAX_SUMMARY_SOURCES = 5;

export type KnowledgeSource = {
  title: string;
  url?: string;
  path?: string;
};

export type KnowledgeSummary = {
  status: 'ok' | 'empty' | 'error';
  content: string;
  query?: string;
  sources?: KnowledgeSource[];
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
      top_k: z.number().int().min(1).max(MAX_TOP_K).nullable().describe(`Maximum results. Use null for the default of ${DEFAULT_TOP_K}.`),
    }),
    isEnabled: () => searches < MAX_KNOWLEDGE_SEARCHES,
    async execute({ query, top_k }, _context, details) {
      if (searches >= MAX_KNOWLEDGE_SEARCHES) return 'Search budget exhausted. Answer from the evidence already retrieved.';
      searches += 1;
      const callId = details?.toolCall?.callId;
      const topK = top_k ?? DEFAULT_TOP_K;
      const queryText = query.trim();
      try {
        const payload = await queryKnowledgeBase({
          url: env.CNB_KNOWLEDGE_BASE_URL,
          token: env.CNB_KNOWLEDGE_BASE_TOKEN,
          query: queryText,
          topK,
          signal,
        });
        const rawHits = collectItems(payload).flatMap(item => {
          if (!isRecord(item)) return [];
          const content = firstString(item, ['chunk', 'content', 'text', 'pageContent', 'page_content']);
          if (!content) return [];
          const metadata = isRecord(item.metadata) ? item.metadata : {};
          const rawSource = firstString(metadata, ['url', 'source']) || firstString(item, ['url', 'source']);
          const rawPath = firstString(metadata, ['path']) || firstString(item, ['path']);
          const { title, rank } = extractKnowledgeTitle({ item, metadata, content, path: rawPath });
          const url = resolveKnowledgeSourceUrl({
            url: rawSource,
            path: rawPath,
            knowledgeBaseUrl: env.CNB_KNOWLEDGE_BASE_URL,
            siteUrl: env.DOCS_SITE_URL,
            docsRoot: env.DOCS_SOURCE_DIR,
          });
          return [{
            title,
            rank,
            url,
            path: rawPath,
            content: content.slice(0, MAX_CHUNK_CHARS),
          }];
        }).slice(0, topK);

        if (!rawHits.length) {
          onResult(callId, { status: 'empty', content: '没有检索到相关文档', query: queryText, sources: [] });
          return 'No matching documentation was found.';
        }

        const sources = dedupeSources(rawHits).slice(0, MAX_SUMMARY_SOURCES);
        onResult(callId, {
          status: 'ok',
          content: `已找到 ${rawHits.length} 条文档片段`,
          query: queryText,
          sources,
        });
        return JSON.stringify(rawHits.map(({ title, url, content }) => ({ title, url, content })));
      } catch (error) {
        signal.throwIfAborted();
        console.error('[agent/chat] CNB search failed', error instanceof Error ? error.name : 'Unknown error');
        onResult(callId, { status: 'error', content: '知识库查询失败', query: queryText });
        return 'CNB knowledge retrieval failed. Tell the user that documentation could not be verified.';
      }
    },
  });
}

function dedupeSources(
  hits: Array<{ title: string; rank: number; url?: string; path?: string }>,
): KnowledgeSource[] {
  const byKey = new Map<string, { source: KnowledgeSource; rank: number }>();
  for (const hit of hits) {
    const key = (hit.url || hit.path || hit.title).toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        rank: hit.rank,
        source: {
          title: hit.title,
          ...(hit.url ? { url: hit.url } : {}),
          ...(hit.path ? { path: hit.path } : {}),
        },
      });
    } else if (hit.rank < existing.rank) {
      existing.rank = hit.rank;
      existing.source.title = hit.title;
    }
  }
  return Array.from(byKey.values(), entry => entry.source);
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
