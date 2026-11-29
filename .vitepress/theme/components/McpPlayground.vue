<template>
  <div class="mcp-playground">
    <div class="pg-top">
      <div>
        <div class="pg-badge">INTERACTIVE PLAYGROUND</div>
        <h3 class="pg-title">MCP 端点在线调试台</h3>
        <p class="pg-desc">
          直接在浏览器发起真实 <code>GET /mcp</code> 与 <code>JSON-RPC 2.0</code> 请求，无需先配本地客户端即可体验工具发现与语义检索。
        </p>
      </div>

      <div class="endpoint-switch" role="group" aria-label="切换 MCP 目标端点">
        <button
          type="button"
          class="ep-btn"
          :class="{ active: endpointMode === 'local' }"
          @click="endpointMode = 'local'"
        >
          当前站点 (/mcp)
        </button>
        <button
          type="button"
          class="ep-btn"
          :class="{ active: endpointMode === 'live' }"
          @click="endpointMode = 'live'"
        >
          线上 Live Demo
        </button>
      </div>
    </div>

    <div class="pg-tabs" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        role="tab"
        class="pg-tab"
        :class="{ active: activeTab === tab.id }"
        :aria-selected="activeTab === tab.id"
        @click="activeTab = tab.id"
      >
        <span class="tab-method">{{ tab.method }}</span>
        <span>{{ tab.label }}</span>
      </button>
    </div>

    <div class="pg-controls">
      <template v-if="activeTab === 'call'">
        <div class="control-row">
          <label class="field">
            <span class="field-label">工具名称</span>
            <select v-model="selectedTool" class="field-input">
              <option value="query_knowledge_base">query_knowledge_base（文档语义搜索）</option>
              <option value="get_project_info">get_project_info（项目概览）</option>
              <option value="get_quickstart">get_quickstart（快速开始指南）</option>
              <option value="get_solutions">get_solutions（方案演进对比）</option>
            </select>
          </label>

          <label v-if="selectedTool === 'query_knowledge_base'" class="field field-topk">
            <span class="field-label">top_k（1–10）</span>
            <input
              v-model.number="topK"
              type="number"
              min="1"
              max="10"
              class="field-input"
            />
          </label>
        </div>

        <template v-if="selectedTool === 'query_knowledge_base'">
          <div class="control-row">
            <label class="field field-grow">
              <span class="field-label">query（自然语言查询）</span>
              <input
                v-model="queryText"
                type="text"
                class="field-input"
                placeholder="输入你想检索的文档问题…"
                @keydown.enter.prevent="runRequest"
              />
            </label>
            <label class="field field-keyword">
              <span class="field-label">keyword（可选补充术语）</span>
              <input
                v-model="keywordText"
                type="text"
                class="field-input"
                placeholder="例如 EdgeOne Makers"
                @keydown.enter.prevent="runRequest"
              />
            </label>
          </div>

          <div class="preset-row">
            <span class="preset-label">快捷测试词：</span>
            <button
              v-for="preset in queryPresets"
              :key="preset"
              type="button"
              class="preset-chip"
              @click="applyPreset(preset)"
            >
              {{ preset }}
            </button>
          </div>
        </template>
      </template>

      <p v-else class="tab-summary">{{ currentTabInfo.summary }}</p>

      <div class="action-bar">
        <button
          type="button"
          class="run-btn"
          :disabled="loading || (activeTab === 'call' && selectedTool === 'query_knowledge_base' && !queryText.trim())"
          @click="runRequest"
        >
          {{ loading ? '请求中…' : '发送真实请求' }}
        </button>
        <button type="button" class="copy-btn" @click="copyCurl">
          {{ copied ? '已复制 curl 命令' : '复制等效 curl' }}
        </button>
        <span class="target-url" :title="targetUrl">{{ targetUrl }}</span>
      </div>
    </div>

    <div class="pg-output">
      <div class="output-header">
        <div class="output-status">
          <span v-if="statusCode !== null" class="status-tag" :class="statusClass">
            HTTP {{ statusCode }}
          </span>
          <span v-if="latencyMs !== null" class="latency-tag">{{ latencyMs }} ms</span>
          <span v-if="!statusCode && !errorText" class="idle-hint">点击「发送真实请求」查看实际返回</span>
        </div>

        <div v-if="rawResponse" class="view-toggle">
          <button
            type="button"
            class="view-btn"
            :class="{ active: viewMode === 'preview' }"
            @click="viewMode = 'preview'"
          >
            易读视图
          </button>
          <button
            type="button"
            class="view-btn"
            :class="{ active: viewMode === 'raw' }"
            @click="viewMode = 'raw'"
          >
            原始 JSON
          </button>
        </div>
      </div>

      <div v-if="errorText" class="output-error">
        <p>{{ errorText }}</p>
        <button
          v-if="endpointMode === 'local'"
          type="button"
          class="fallback-btn"
          @click="switchToLiveAndRun"
        >
          改用线上 Live Demo 重新发送
        </button>
      </div>

      <pre v-else-if="displayOutput" class="output-pre"><code>{{ displayOutput }}</code></pre>

      <pre v-else class="output-pre output-placeholder"><code>// 本次将发送的请求载荷预览：
{{ requestPreview }}</code></pre>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'

const LIVE_URL = 'https://vector-mcp-edge.mintimate.cn/mcp'

const tabs = [
  {
    id: 'call',
    method: 'POST',
    label: 'tools/call（执行工具）',
    summary: '模拟 AI 客户端执行指定工具并返回知识库片段或项目信息。'
  },
  {
    id: 'list',
    method: 'POST',
    label: 'tools/list（工具 Schema）',
    summary: '获取当前 MCP Server 暴露的全部工具名称、英文描述与 JSON Schema 参数定义。'
  },
  {
    id: 'init',
    method: 'POST',
    label: 'initialize（协议握手）',
    summary: '向 MCP Server 发起标准初始化握手，确认协议版本（2025-03-26）与 serverInfo。'
  },
  {
    id: 'discover',
    method: 'GET',
    label: '服务发现信息',
    summary: '发送 GET /mcp 获取服务端名称、版本号与可用工具列表，常用于快速连通性检查。'
  }
]

const queryPresets = [
  'CNB 知识库怎么配置向量化？',
  'EdgeOne Makers 托管 Agent 环境变量有哪些？',
  '如何通过 Git Tag 自动部署？',
  '自有后端怎么接入 CNB RAG？'
]

const endpointMode = ref('local')
const activeTab = ref('call')
const selectedTool = ref('query_knowledge_base')
const queryText = ref('CNB 知识库怎么配置向量化？')
const keywordText = ref('')
const topK = ref(3)

const loading = ref(false)
const copied = ref(false)
const statusCode = ref(null)
const latencyMs = ref(null)
const errorText = ref('')
const rawResponse = ref(null)
const viewMode = ref('preview')

const currentTabInfo = computed(() => tabs.find(t => t.id === activeTab.value) || tabs[0])

const targetUrl = computed(() => {
  if (endpointMode.value === 'live') return LIVE_URL
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/mcp`
  }
  return '/mcp'
})

const requestPayload = computed(() => {
  if (activeTab.value === 'discover') return null
  if (activeTab.value === 'init') {
    return {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'vector-mcp-edge-playground', version: '1.0.0' }
      }
    }
  }
  if (activeTab.value === 'list') {
    return { jsonrpc: '2.0', id: 2, method: 'tools/list' }
  }
  const args = {}
  if (selectedTool.value === 'query_knowledge_base') {
    args.query = queryText.value.trim()
    if (keywordText.value.trim()) args.keyword = keywordText.value.trim()
    const parsedTopK = Number(topK.value)
    if (Number.isFinite(parsedTopK)) {
      args.top_k = Math.max(1, Math.min(10, Math.floor(parsedTopK)))
    }
  }
  return {
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: selectedTool.value, arguments: args }
  }
})

const requestPreview = computed(() => {
  if (!requestPayload.value) return `GET ${targetUrl.value}`
  return JSON.stringify(requestPayload.value, null, 2)
})

const statusClass = computed(() => {
  if (statusCode.value >= 200 && statusCode.value < 300) return 'ok'
  return 'err'
})

const displayOutput = computed(() => {
  if (!rawResponse.value) return ''
  if (viewMode.value === 'raw') {
    return JSON.stringify(rawResponse.value, null, 2)
  }
  const contentText = rawResponse.value?.result?.content
    ?.filter(item => item?.type === 'text' && typeof item.text === 'string')
    .map(item => item.text)
    .join('\n\n')
  if (contentText) return contentText
  return JSON.stringify(rawResponse.value, null, 2)
})

function applyPreset(preset) {
  queryText.value = preset
  keywordText.value = ''
  void runRequest()
}

function buildCurlCommand() {
  const url = targetUrl.value
  if (!requestPayload.value) {
    return `curl -fsS "${url}"`
  }
  const jsonBody = JSON.stringify(requestPayload.value).replace(/'/g, "'\\''")
  return `curl -fsS -X POST "${url}" \\\n  -H 'Content-Type: application/json' \\\n  -d '${jsonBody}'`
}

async function copyCurl() {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(buildCurlCommand())
    copied.value = true
    setTimeout(() => { copied.value = false }, 1800)
  } catch {
    copied.value = false
  }
}

async function runRequest() {
  if (typeof window === 'undefined' || loading.value) return
  loading.value = true
  errorText.value = ''
  rawResponse.value = null
  statusCode.value = null
  latencyMs.value = null

  const start = performance.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15000)

  try {
    const init = requestPayload.value
      ? {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify(requestPayload.value),
          signal: controller.signal
        }
      : {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        }

    const res = await fetch(targetUrl.value, init)
    latencyMs.value = Math.round(performance.now() - start)
    statusCode.value = res.status

    const ct = res.headers.get('content-type') || ''
    if (!ct.includes('application/json')) {
      throw new Error(
        endpointMode.value === 'local'
          ? '当前端口未挂载 /mcp 云函数（返回了非 JSON 响应）。可切换至「线上 Live Demo」或用 npm run dev:makers 启动本地代理。'
          : `服务端返回了非 JSON 响应（HTTP ${res.status}）。`
      )
    }

    const data = await res.json()
    rawResponse.value = data
    if (!res.ok) {
      errorText.value = data?.error?.message || `请求失败（HTTP ${res.status}）。`
    }
  } catch (err) {
    latencyMs.value = Math.round(performance.now() - start)
    if (err?.name === 'AbortError') {
      errorText.value = '请求超时（>15 秒），请稍后重试。'
    } else {
      errorText.value = err?.message || '网络请求失败，请检查网络连接或端点地址。'
    }
  } finally {
    clearTimeout(timer)
    loading.value = false
  }
}

function switchToLiveAndRun() {
  endpointMode.value = 'live'
  void runRequest()
}

onMounted(() => {
  // 在纯 VitePress 静态开发端口（如 5173）打开时，默认指向线上 Live Demo 方便直接体验
  if (typeof window !== 'undefined' && window.location.port === '5173') {
    endpointMode.value = 'live'
  }
})
</script>

<style scoped>
.mcp-playground {
  margin: 20px 0 28px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 14px;
  background: var(--vp-c-bg-soft);
  overflow: hidden;
}

.pg-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--vp-c-divider);
}

.pg-badge {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  margin-bottom: 6px;
}

.pg-title {
  margin: 0 0 4px !important;
  padding: 0 !important;
  border: none !important;
  font-size: 18px !important;
}

.pg-desc {
  margin: 0 !important;
  font-size: 13px;
  color: var(--vp-c-text-2);
  max-width: 560px;
}

.endpoint-switch {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
}

.ep-btn {
  padding: 5px 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--vp-c-text-2);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.ep-btn.active {
  background: var(--vp-c-brand-1);
  color: #fff;
}

.pg-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 12px 20px;
  background: var(--vp-c-bg);
  border-bottom: 1px solid var(--vp-c-divider);
}

.pg-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  cursor: pointer;
}

.pg-tab.active {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.tab-method {
  font-family: var(--vp-font-family-mono);
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
}

.pg-controls {
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.control-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
  min-width: 180px;
}

.field-topk {
  flex: 0 0 130px;
  min-width: 110px;
}

.field-grow {
  flex: 2;
  min-width: 240px;
}

.field-keyword {
  flex: 1;
  min-width: 180px;
}

.field-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.field-input {
  padding: 8px 11px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 13.5px;
}

.field-input:focus {
  outline: none;
  border-color: var(--vp-c-brand-1);
}

.preset-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.preset-label {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

.preset-chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12px;
  cursor: pointer;
}

.preset-chip:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.tab-summary {
  margin: 0 !important;
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.action-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding-top: 4px;
}

.run-btn {
  padding: 8px 16px;
  border-radius: 9px;
  border: 1px solid var(--vp-c-brand-1);
  background: var(--vp-c-brand-1);
  color: #fff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.run-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.copy-btn {
  padding: 8px 13px;
  border-radius: 9px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 12.5px;
  cursor: pointer;
}

.copy-btn:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.target-url {
  margin-left: auto;
  font-family: var(--vp-font-family-mono);
  font-size: 11.5px;
  color: var(--vp-c-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.pg-output {
  border-top: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
}

.output-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
}

.output-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.status-tag {
  padding: 2px 8px;
  border-radius: 6px;
  font-weight: 700;
  font-family: var(--vp-font-family-mono);
}

.status-tag.ok {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.dark .status-tag.ok {
  color: #34d399;
}

.status-tag.err {
  background: rgba(239, 68, 68, 0.14);
  color: #dc2626;
}

.latency-tag,
.idle-hint {
  color: var(--vp-c-text-3);
}

.view-toggle {
  display: inline-flex;
  gap: 4px;
}

.view-btn {
  padding: 3px 9px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-2);
  font-size: 12px;
  cursor: pointer;
}

.view-btn.active {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
  font-weight: 600;
}

.output-error {
  padding: 16px 20px;
  color: var(--vp-c-danger-1);
  font-size: 13px;
}

.output-error p {
  margin: 0 0 10px !important;
}

.fallback-btn {
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.output-pre {
  margin: 0 !important;
  padding: 16px 20px !important;
  max-height: 420px;
  overflow: auto;
  font-size: 12.5px;
  line-height: 1.6;
  background: transparent !important;
  white-space: pre-wrap;
  word-break: break-word;
}

.output-placeholder {
  color: var(--vp-c-text-3);
}
</style>
