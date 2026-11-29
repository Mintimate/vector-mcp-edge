import MarkdownIt from 'markdown-it'
import { renderMermaid } from '../mermaid.js'

const DEFAULT_SITE_ORIGIN = 'https://vector-mcp-edge.mintimate.cn'
const SITE_HOSTS = new Set(['vector-mcp-edge.mintimate.cn'])
const CNB_DOC_REPO_SLUGS = new Set(['shenzhen/lecturer/vector-mcp-edge'])
const CNB_BLOB_RE = /^\/(.+?)\/-\/blob\/[^/]+\/(.+)$/
const EXCLUDED_CNB_DOC_DIRS = new Set([
  'slides',
  'skills',
  'public',
  'agents',
  'cloud-functions',
  'lib',
  'node_modules',
  'docvitepressomr'
])
const NON_SPA_PREFIXES = ['/mcp', '/api', '/slides', '/chat', '/stop']
const STATIC_ASSET_RE = /\.(?:png|jpe?g|gif|webp|svg|ico|pdf|zip|json|xml|txt|css|js|mjs)$/i

/**
 * 将本仓库的 CNB 公开文档 blob 链接转换为站内 VitePress 路径（非公开文档或源码文件返回 null）。
 */
export function resolveCnbDocHref(url) {
  if (!url || url.hostname.toLowerCase() !== 'cnb.cool') return null
  const match = url.pathname.match(CNB_BLOB_RE)
  if (!match) return null

  const repoSlug = match[1].replace(/^\/+|\/+$/g, '').toLowerCase()
  if (!CNB_DOC_REPO_SLUGS.has(repoSlug)) return null

  const rawSegments = match[2].replace(/^\/+/, '').split('/')
  const segments = []
  for (const seg of rawSegments) {
    let decoded = seg
    try {
      decoded = decodeURIComponent(seg)
    } catch {
      // ignore malformed percent encoding
    }
    if (!decoded || decoded === '.' || decoded === '..' || decoded.startsWith('.')) {
      return null
    }
    segments.push(decoded)
  }

  const filename = segments.at(-1)
  if (!filename || !/\.md$/i.test(filename)) return null

  const lowerFilename = filename.toLowerCase()
  if (lowerFilename === 'readme.md') return null
  if (segments.length === 1 && lowerFilename === '404.md') return null
  if (segments.length > 1 && EXCLUDED_CNB_DOC_DIRS.has(segments[0].toLowerCase())) {
    return null
  }

  const dirSegments = segments.slice(0, -1).map(encodeURIComponent)
  const routePath = lowerFilename === 'index.md'
    ? (dirSegments.length ? `/${dirSegments.join('/')}/` : '/')
    : `${dirSegments.length ? `/${dirSegments.join('/')}` : ''}/${encodeURIComponent(filename.replace(/\.md$/i, ''))}.html`

  return `${routePath}${url.hash || ''}`
}

/**
 * 判断链接是否为 VitePress 站内文档路由（含本仓库 CNB 文档兜底映射），若是则返回归一化后的站内路径（含 search 与 hash），否则返回 null。
 */
export function resolveInternalHref(rawHref, currentOrigin, currentHref) {
  if (!rawHref) return null
  const href = rawHref.trim()
  if (!href || /^(?:mailto:|tel:|javascript:)/i.test(href)) return null

  const base = currentHref || (typeof window !== 'undefined' ? window.location.href : `${DEFAULT_SITE_ORIGIN}/`)
  const origin = currentOrigin || (typeof window !== 'undefined' ? window.location.origin : DEFAULT_SITE_ORIGIN)

  let url
  try {
    url = new URL(href, base)
  } catch {
    return null
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

  const cnbDocHref = resolveCnbDocHref(url)
  if (cnbDocHref) return cnbDocHref

  const isSameOrigin = url.origin === origin
  const isKnownSiteHost = SITE_HOSTS.has(url.hostname.toLowerCase())
  if (!isSameOrigin && !isKnownSiteHost) return null

  const pathname = url.pathname || '/'
  if (pathname.startsWith('//') || NON_SPA_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return null
  }
  if (STATIC_ASSET_RE.test(pathname)) return null

  // 兼容 AI 可能输出带 .md 后缀的文档链接
  const normalizedPath = pathname
    .replace(/\/index\.md$/i, '/')
    .replace(/\.md$/i, '.html')

  return `${normalizedPath}${url.search}${url.hash}`
}

function createMarkdownRenderer() {
  const md = new MarkdownIt({
    html: false,
    linkify: true,
    breaks: true
  }).disable('image')

  const defaultFence = md.renderer.rules.fence
  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const language = token.info.trim().split(/\s+/, 1)[0].toLowerCase()
    if (language === 'mermaid' && token.content.trim()) {
      // MarkdownIt also emits fence tokens when the closing marker is missing.
      const contentLines = token.content.replace(/\n$/, '').split('\n').length
      if (token.map[1] - token.map[0] === contentLines + 2) {
        token.attrSet('data-chat-mermaid', '')
      }
    }
    return defaultFence(tokens, idx, options, env, self)
  }

  const defaultTableOpen = md.renderer.rules.table_open || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options))
  const defaultTableClose = md.renderer.rules.table_close || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options))

  md.renderer.rules.table_open = (tokens, idx, options, env, self) =>
    `<div class="md-table-wrap">${defaultTableOpen(tokens, idx, options, env, self)}`

  md.renderer.rules.table_close = (tokens, idx, options, env, self) =>
    `${defaultTableClose(tokens, idx, options, env, self)}</div>`

  const defaultLinkOpen = md.renderer.rules.link_open || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options))

  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const href = token.attrGet('href') || ''
    const internalPath = resolveInternalHref(href)

    if (internalPath) {
      token.attrSet('href', internalPath)
      token.attrSet('data-spa-link', 'true')
      const nextToken = tokens[idx + 1]
      if (nextToken?.type === 'text' && nextToken.content.trim() === href && /^https?:\/\/cnb\.cool\//i.test(href)) {
        nextToken.content = `${DEFAULT_SITE_ORIGIN}${internalPath}`
      }
    } else if (/^https?:\/\//i.test(href) || /^\/\//.test(href)) {
      token.attrSet('target', '_blank')
      token.attrSet('rel', 'noopener noreferrer')
      token.attrSet('data-external-link', 'true')
    }

    return defaultLinkOpen(tokens, idx, options, env, self)
  }

  return md
}

const markdown = createMarkdownRenderer()
let nextDiagramId = 0

async function renderDiagram(code, onRender) {
  let svg
  try {
    svg = await renderMermaid(`chat-mermaid-${++nextDiagramId}`, code.textContent)
  } catch {
    // Leave the original code visible if the diagram cannot be rendered.
    return
  }
  if (!code.isConnected) return

  const wrapper = document.createElement('div')
  wrapper.className = 'md-mermaid'
  wrapper.innerHTML = svg
  const diagram = wrapper.querySelector('svg')
  if (!diagram) return
  const width = diagram.viewBox.baseVal.width
  if (width > 0) diagram.setAttribute('width', width)
  code.parentElement.replaceWith(wrapper)
  onRender?.()
}

export function useMarkdown(onRender) {
  function renderDiagrams(element, { value: ready }) {
    if (!ready) return
    for (const code of element.querySelectorAll('pre > code[data-chat-mermaid]')) {
      code.removeAttribute('data-chat-mermaid')
      void renderDiagram(code, onRender)
    }
  }

  return {
    convertToHtml: text => markdown.render(text || ''),
    vMermaid: { mounted: renderDiagrams, updated: renderDiagrams }
  }
}
