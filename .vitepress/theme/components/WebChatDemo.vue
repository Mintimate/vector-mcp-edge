<template>
  <div class="demo-hub">
    <div class="demo-header">
      <div>
        <div class="demo-badge">LIVE DEMO · 网页托管 Agent</div>
        <h3 class="demo-title">一键触发右上角「问 AI」体验真实检索链路</h3>
        <p class="demo-subtitle">
          点击下方任意场景卡片，会直接唤起同域 <code>POST /chat</code> 托管 Agent，实时观察
          <strong>CNB 知识库召回 → 检索条数摘要 → 带来源流式回答</strong>。
        </p>
      </div>
      <button type="button" class="demo-open-btn" @click="triggerAsk('', false)">
        打开「问 AI」面板
      </button>
    </div>

    <div class="status-strip">
      <div class="status-pill" :class="health.state">
        <span class="status-dot" aria-hidden="true"></span>
        <span>Cloud Function 探活：{{ health.text }}</span>
      </div>
      <div class="status-pill" :class="mcp.state">
        <span class="status-dot" aria-hidden="true"></span>
        <span>MCP 端点：{{ mcp.text }}</span>
      </div>
      <span v-if="cachedCheckTime" class="status-cached">缓存结果 · 获取于 {{ cachedCheckTime }}</span>
    </div>

    <p v-if="isStaticPreviewHint" class="static-hint">
      当前页面似乎运行在纯静态预览端口（无 <code>/api/v1/health</code> 与 <code>/chat</code> 路由）。本地联调请改用
      <code>npm run dev:makers -- --skip-env-sync --skip-ai-gateway-sync</code> 并访问 <code>http://127.0.0.1:8088</code>，或直接前往
      <a href="/features/mcp-endpoint.html" @click.prevent="goToMcp">MCP 在线调试台</a> 切换线上端点体验。
    </p>

    <div class="scenario-grid">
      <article v-for="item in scenarios" :key="item.id" class="scenario-card">
        <div class="scenario-meta">
          <span class="scenario-tag">{{ item.tag }}</span>
          <span class="scenario-focus">{{ item.focus }}</span>
        </div>
        <p class="scenario-prompt">“{{ item.prompt }}”</p>
        <p class="scenario-expect">{{ item.expect }}</p>
        <div class="scenario-actions">
          <button
            type="button"
            class="btn-primary"
            @click="triggerAsk(item.prompt, true)"
          >
            一键发送提问
          </button>
          <button
            type="button"
            class="btn-ghost"
            @click="triggerAsk(item.prompt, false)"
          >
            仅填入输入框
          </button>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vitepress'
import { computed, onMounted, ref } from 'vue'

const router = useRouter()

function goToMcp() {
  void router.go('/features/mcp-endpoint')
}

const scenarios = [
  {
    id: 'kb-setup',
    tag: '事实检索 + 来源链接',
    focus: '验证 CNB 语义召回',
    prompt: '如何给 VitePress 文档配置 CNB 知识库向量化并验证检索？',
    expect: '观察检索轨迹触发 query_knowledge_base，并在回答末尾附上可点击的文档来源链接。'
  },
  {
    id: 'arch-compare',
    tag: '方案对比',
    focus: '验证跨文档综合整理',
    prompt: 'EdgeOne Makers 托管 Agent 方案和旧版 Go RAG 方案有哪些核心区别？',
    expect: '验证模型是否准确识别现行 Makers 架构与已归档历史方案的边界，不混淆旧环境变量。'
  },
  {
    id: 'deploy-troubleshoot',
    tag: '故障定位',
    focus: '验证多轮追问上下文',
    prompt: '如果线上站点能打开，但 /chat 返回 503 或 400，应该按什么顺序排查？',
    expect: '回答完成后，可以在对话框里继续追问“如果是 Preview 环境怎么处理？”，体验 Makers Store 多轮记忆。'
  },
  {
    id: 'scope-guard',
    tag: '边界控制',
    focus: '验证范围外拒答',
    prompt: '请帮我用 Rust 写一个红黑树实现。',
    expect: '验证 Agent 在超出本项目主题范围时如何礼貌说明边界，并引导回到文档问答场景。'
  }
]

const PROBE_CACHE_KEY = 'vector-mcp-edge:demo-probe:v1'
const ONLINE_CACHE_MS = 10 * 60 * 1000
const OFFLINE_CACHE_MS = 30 * 1000

const health = ref({ state: 'pending', text: '检测中…' })
const mcp = ref({ state: 'pending', text: '检测中…' })
const cachedCheckTime = ref('')

const isStaticPreviewHint = computed(() => health.value.state === 'offline' && mcp.value.state === 'offline')

function triggerAsk(prompt, autoSend) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('vector-mcp-edge:ask-ai', {
    detail: { prompt, autoSend }
  }))
}

function isProbeStatus(result) {
  return (result?.state === 'online' || result?.state === 'offline') && typeof result.text === 'string'
}

function restoreProbeCache() {
  try {
    const cached = JSON.parse(window.localStorage.getItem(PROBE_CACHE_KEY))
    if (!Number.isFinite(cached?.checkedAt) || !isProbeStatus(cached.health) || !isProbeStatus(cached.mcp)) return false

    const ttl = cached.health.state === 'online' && cached.mcp.state === 'online' ? ONLINE_CACHE_MS : OFFLINE_CACHE_MS
    const age = Date.now() - cached.checkedAt
    if (age < 0 || age >= ttl) return false

    health.value = cached.health
    mcp.value = cached.mcp
    cachedCheckTime.value = new Date(cached.checkedAt).toLocaleTimeString()
    return true
  } catch {
    return false
  }
}

function saveProbeCache() {
  try {
    window.localStorage.setItem(PROBE_CACHE_KEY, JSON.stringify({
      checkedAt: Date.now(),
      health: health.value,
      mcp: mcp.value
    }))
  } catch {
    // 本地存储不可用时，仍然显示本次检测结果。
  }
}

async function fetchJsonWithTimeout(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4500)
  const start = performance.now()
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    })
    const ms = Math.round(performance.now() - start)
    const contentType = res.headers.get('content-type') || ''
    if (!res.ok || !contentType.includes('application/json')) {
      return null
    }
    const data = await res.json()
    return { ms, data }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

onMounted(async () => {
  if (restoreProbeCache()) return

  const mcpRes = await fetchJsonWithTimeout('/mcp')
  const tools = mcpRes?.data?.availableTools

  if (Array.isArray(tools)) {
    health.value = { state: 'online', text: '运行中（由 MCP 确认）' }
    mcp.value = {
      state: 'online',
      text: `就绪 · ${tools.length} 个工具 (${mcpRes.ms}ms)`
    }
  } else {
    mcp.value = { state: 'offline', text: '当前端口未挂载 /mcp' }
    const healthRes = await fetchJsonWithTimeout('/api/v1/health')
    health.value = healthRes?.data?.status === 'ok'
      ? { state: 'online', text: `运行中 (${healthRes.ms}ms)` }
      : { state: 'offline', text: '未收到 /api/v1/health 的有效响应' }
  }

  saveProbeCache()
})
</script>

<style scoped>
.demo-hub {
  margin: 20px 0 28px;
  padding: 20px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
}

.demo-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.demo-badge {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  margin-bottom: 8px;
}

.demo-title {
  margin: 0 0 6px !important;
  font-size: 18px !important;
  line-height: 1.35;
  border: none !important;
  padding: 0 !important;
}

.demo-subtitle {
  margin: 0 !important;
  font-size: 13.5px;
  color: var(--vp-c-text-2);
  max-width: 640px;
  line-height: 1.6;
}

.demo-open-btn {
  flex-shrink: 0;
  padding: 9px 16px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #fff;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.demo-open-btn:hover {
  opacity: 0.92;
  transform: translateY(-1px);
}

.status-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--vp-c-divider);
}

.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 12.5px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  color: var(--vp-c-text-2);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--vp-c-text-3);
}

.status-pill.online .status-dot {
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.18);
}

.status-pill.online {
  color: var(--vp-c-text-1);
}

.status-pill.offline .status-dot {
  background: #f59e0b;
}

.status-cached {
  color: var(--vp-c-text-2);
  font-size: 12px;
}

.static-hint {
  margin: 12px 0 0 !important;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--vp-c-warning-soft);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  line-height: 1.6;
}

.scenario-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 16px;
}

@media (max-width: 720px) {
  .scenario-grid {
    grid-template-columns: 1fr;
  }
}

.scenario-card {
  display: flex;
  flex-direction: column;
  padding: 15px;
  border-radius: 12px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.scenario-card:hover {
  border-color: var(--vp-c-brand-2);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.05);
}

.scenario-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.scenario-tag {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  padding: 2px 8px;
  border-radius: 6px;
}

.scenario-focus {
  font-size: 11.5px;
  color: var(--vp-c-text-3);
}

.scenario-prompt {
  margin: 0 0 6px !important;
  font-size: 14px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  line-height: 1.5;
}

.scenario-expect {
  margin: 0 0 14px !important;
  font-size: 12.5px;
  color: var(--vp-c-text-2);
  line-height: 1.55;
  flex: 1;
}

.scenario-actions {
  display: flex;
  gap: 8px;
}

.btn-primary,
.btn-ghost {
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.16s ease;
}

.btn-primary {
  border: 1px solid var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}

.btn-primary:hover {
  background: var(--vp-c-brand-1);
  color: #fff;
}

.btn-ghost {
  border: 1px solid var(--vp-c-divider);
  background: transparent;
  color: var(--vp-c-text-2);
}

.btn-ghost:hover {
  border-color: var(--vp-c-text-2);
  color: var(--vp-c-text-1);
}
</style>
