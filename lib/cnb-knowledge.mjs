const DEFAULT_REPO_SLUG = 'shenzhen/lecturer/vector-mcp-edge'
const DEFAULT_DOCS_SITE_URL = 'https://vector-mcp-edge.mintimate.cn'
const EXCLUDED_DOC_DIRS = new Set([
  'slides',
  'skills',
  'public',
  'agents',
  'cloud-functions',
  'lib',
  'node_modules',
  'docvitepressomr'
])

/** @param {{ url?: string, token?: string, query: string, topK?: number | string, keyword?: string, signal?: AbortSignal }} options */
export async function queryKnowledgeBase({ url, token, query, topK = 5, keyword, signal }) {
  const endpoint = url?.trim()
  const credential = token?.trim()
  if (!endpoint || !credential) {
    throw new Error('CNB knowledge-base environment variables are missing')
  }

  const requestUrl = new URL(endpoint)
  const terms = typeof keyword === 'string' ? keyword.trim() : ''
  const searchQuery = query.trim()
  requestUrl.searchParams.set('query', terms ? `${searchQuery} ${terms}` : searchQuery)
  const count = Number(topK)
  const resultCount = Number.isFinite(count) ? Math.max(1, Math.min(10, Math.floor(count))) : 5
  requestUrl.searchParams.set('top_k', String(resultCount))

  const timeout = AbortSignal.timeout(12_000)
  const response = await fetch(requestUrl, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: /^Bearer\s/i.test(credential) ? credential : `Bearer ${credential}`
    },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  })

  if (!response.ok) {
    throw new Error(`CNB knowledge-base request failed with HTTP ${response.status}`)
  }
  return response.json()
}

/**
 * 将 CNB 知识库返回的仓库 blob 链接映射为文档站原文地址；
 * 仅转换可公开访问的 Markdown 文档路径，源码或排除目录保持原链接不变。
 *
 * @param {{ url?: string, path?: string, knowledgeBaseUrl?: string, siteUrl?: string, docsRoot?: string, cleanUrls?: boolean }} [options]
 * @returns {string | undefined}
 */
export function resolveKnowledgeSourceUrl({
  url,
  path,
  knowledgeBaseUrl,
  siteUrl,
  docsRoot = '',
  cleanUrls = false
} = {}) {
  const safeRawUrl = sanitizeHttpUrl(url)
  const kbRepoSlug = extractCnbRepoSlug(knowledgeBaseUrl)
  const blob = safeRawUrl ? parseCnbBlobUrl(safeRawUrl, kbRepoSlug) : null

  // 已指向非 CNB blob 的地址（如外部网页或已加工站点链接）原样保留
  if (safeRawUrl && !blob) return safeRawUrl

  const repoSlug = blob?.repoSlug || kbRepoSlug
  const baseUrl = resolveSiteBaseUrl(siteUrl, repoSlug)
  if (!baseUrl) return safeRawUrl

  const candidatePath = (typeof path === 'string' && path.trim()) ? path.trim() : blob?.path
  const routePath = candidatePath ? toDocRoutePath(candidatePath, { docsRoot, cleanUrls }) : null
  if (!routePath) return safeRawUrl

  return `${baseUrl}${routePath}${blob?.hash || ''}`
}

/**
 * 从知识库命中的片段与元数据中提取更易读的文档标题，同时返回优先级 rank（越小越优先）。
 *
 * @param {{ item?: Record<string, unknown>, metadata?: Record<string, unknown>, content?: string, path?: string }} [options]
 * @returns {{ title: string, rank: number }}
 */
export function extractKnowledgeTitle({ item = {}, metadata = {}, content = '', path = '' } = {}) {
  const heading = extractHeadingFromMarkdown(content)
  if (heading && heading.rank === 1) return heading

  const metaTitle = firstNonEmptyString(metadata.title, item.title)
  if (metaTitle) return { title: metaTitle, rank: 2 }

  if (heading) return heading

  const metaName = firstNonEmptyString(metadata.name, item.name)
  if (metaName) {
    if (metaName.toLowerCase() === 'index') {
      const normalized = normalizeRepoPath(path)
      if (normalized && normalized.length === 1) return { title: '首页', rank: 4 }
      if (normalized && normalized.length > 1) return { title: normalized.at(-2), rank: 4 }
    }
    return { title: metaName, rank: 4 }
  }

  const normalized = normalizeRepoPath(path)
  if (normalized?.length) {
    const last = normalized.at(-1).replace(/\.md$/i, '')
    const fallback = last.toLowerCase() === 'index'
      ? (normalized.length > 1 ? normalized.at(-2) : '首页')
      : last
    return { title: fallback, rank: 5 }
  }

  return { title: '文档片段', rank: 6 }
}

function sanitizeHttpUrl(raw) {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    if (parsed.username || parsed.password) return undefined
    return parsed.toString()
  } catch {
    return undefined
  }
}

function extractCnbRepoSlug(knowledgeBaseUrl) {
  const safe = sanitizeHttpUrl(knowledgeBaseUrl)
  if (!safe) return undefined
  try {
    const parsed = new URL(safe)
    const host = parsed.hostname.toLowerCase()
    if (host !== 'api.cnb.cool' && host !== 'cnb.cool') return undefined
    const match = parsed.pathname.match(/^\/(.+?)\/-\/knowledge\/base\/query\/?$/i)
    return match ? match[1].replace(/^\/+|\/+$/g, '') : undefined
  } catch {
    return undefined
  }
}

function parseCnbBlobUrl(rawUrl, expectedRepoSlug) {
  let parsed
  try {
    parsed = new URL(rawUrl)
  } catch {
    return null
  }
  if (parsed.hostname.toLowerCase() !== 'cnb.cool') return null

  const match = parsed.pathname.match(/^\/(.+?)\/-\/blob\/([^/]+)\/(.+)$/)
  if (!match) return null

  const repoSlug = match[1].replace(/^\/+|\/+$/g, '')
  if (expectedRepoSlug && repoSlug.toLowerCase() !== expectedRepoSlug.toLowerCase()) {
    return null
  }

  return {
    repoSlug,
    ref: match[2],
    path: match[3],
    hash: parsed.hash || ''
  }
}

function resolveSiteBaseUrl(siteUrl, repoSlug) {
  const configured = sanitizeHttpUrl(siteUrl)
  if (configured) {
    const parsed = new URL(configured)
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`
  }
  if (repoSlug && repoSlug.toLowerCase() === DEFAULT_REPO_SLUG) {
    return DEFAULT_DOCS_SITE_URL
  }
  return undefined
}

function normalizeRepoPath(rawPath) {
  if (typeof rawPath !== 'string') return null
  const cleaned = rawPath.trim().replace(/\\/g, '/').replace(/^(?:\.\/|\/)+/, '')
  if (!cleaned) return null

  const rawSegments = cleaned.split('/')
  const segments = []
  for (const seg of rawSegments) {
    let decoded = seg
    try {
      decoded = decodeURIComponent(seg)
    } catch {
      // keep raw segment if percent-encoding is malformed
    }
    if (!decoded || decoded === '.' || decoded === '..' || decoded.startsWith('.')) {
      return null
    }
    segments.push(decoded)
  }
  return segments.length ? segments : null
}

function toDocRoutePath(rawPath, { docsRoot = '', cleanUrls = false } = {}) {
  let segments = normalizeRepoPath(rawPath)
  if (!segments) return null

  const rootSegments = docsRoot ? normalizeRepoPath(docsRoot) : null
  if (rootSegments) {
    if (segments.length <= rootSegments.length) return null
    for (let i = 0; i < rootSegments.length; i += 1) {
      if (segments[i] !== rootSegments[i]) return null
    }
    segments = segments.slice(rootSegments.length)
  }

  const filename = segments.at(-1)
  if (!filename || !/\.md$/i.test(filename)) return null

  const lowerFilename = filename.toLowerCase()
  if (lowerFilename === 'readme.md') return null
  if (segments.length === 1 && lowerFilename === '404.md') return null
  if (!rootSegments && segments.length > 1 && EXCLUDED_DOC_DIRS.has(segments[0].toLowerCase())) {
    return null
  }

  const dirSegments = segments.slice(0, -1).map(encodeURIComponent)
  if (lowerFilename === 'index.md') {
    return dirSegments.length ? `/${dirSegments.join('/')}/` : '/'
  }

  const stem = filename.replace(/\.md$/i, '')
  const encodedFile = `${encodeURIComponent(stem)}${cleanUrls ? '' : '.html'}`
  return dirSegments.length ? `/${dirSegments.join('/')}/${encodedFile}` : `/${encodedFile}`
}

function firstNonEmptyString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return undefined
}

function cleanHeadingText(raw) {
  return raw
    .replace(/\s*\{#[^}]+\}\s*$/, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64)
}

function extractHeadingFromMarkdown(content) {
  if (typeof content !== 'string' || !content.trim()) return null
  const lines = content.split(/\r?\n/)
  let inFence = false
  let firstNonEmpty = true
  let leadingH2 = null

  for (const line of lines) {
    const trimmed = line.trim()
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      inFence = !inFence
      firstNonEmpty = false
      continue
    }
    if (inFence || !trimmed) continue

    const h1 = trimmed.match(/^#\s+(.+)$/)
    if (h1) {
      const title = cleanHeadingText(h1[1])
      if (title) return { title, rank: 1 }
    }
    if (firstNonEmpty) {
      const h2 = trimmed.match(/^##\s+(.+)$/)
      if (h2) {
        const title = cleanHeadingText(h2[1])
        if (title) leadingH2 = { title, rank: 3 }
      }
    }
    firstNonEmpty = false
  }
  return leadingH2
}
