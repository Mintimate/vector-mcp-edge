<template>
  <div class="ai-chat-container">
    <button
      ref="launcher"
      type="button"
      class="ai-chat-button"
      :class="{ active: isOpen }"
      aria-label="打开文档助手"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
      aria-controls="docs-chat"
      @click="isOpen ? closeChat() : openChat()"
    >
      <PixelMascotIcon class="mascot-icon" :size="20" />
      <span>问 AI</span>
    </button>

    <Teleport v-if="isMounted" to="body">
      <Transition name="chat-fade">
        <div
          v-if="isOpen && (isExpanded || isMobile)"
          class="ai-chat-backdrop"
          aria-hidden="true"
          @click="handleBackdropClick"
        ></div>
      </Transition>

      <Transition :name="isExpanded ? 'chat-modal' : 'chat-drawer'">
        <section
          v-if="isOpen"
          id="docs-chat"
          ref="panelRef"
          class="ai-chat-panel"
          :class="{ 'is-expanded': isExpanded, 'is-resizing': isResizing }"
          :style="panelStyle"
          role="dialog"
          :aria-modal="isModal"
          aria-labelledby="docs-chat-title"
          @keydown.esc.stop="handleEscape"
        >
          <!-- 抽屉左边缘拖拽调整宽度手柄 -->
          <div
            v-if="!isExpanded"
            class="resize-handle"
            role="separator"
            aria-orientation="vertical"
            aria-label="拖动调整对话窗口宽度，双击恢复默认宽度"
            title="拖动调整宽度，双击恢复默认"
            @pointerdown="startResize"
            @pointermove="moveResize"
            @pointerup="stopResize"
            @pointercancel="stopResize"
            @lostpointercapture="stopResize"
            @dblclick="resetDrawerWidth"
          >
            <span class="resize-pill" aria-hidden="true"></span>
          </div>

          <header class="ai-chat-header">
            <div class="header-brand">
              <div class="brand-badge" aria-hidden="true">
                <PixelMascotIcon :size="28" />
              </div>
              <div class="header-titles">
                <h2 id="docs-chat-title">文档助手</h2>
                <p>EdgeOne Makers · CNB 知识库</p>
              </div>
            </div>

            <div class="chat-actions">
              <button
                type="button"
                class="icon-btn"
                title="新对话"
                aria-label="开启新对话"
                :disabled="!messages.length && !inputMessage.trim()"
                @click="startNewConversation"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </button>

              <button
                type="button"
                class="icon-btn expand-btn"
                :title="isExpanded ? '切换为右侧抽屉' : '居中宽屏展开'"
                :aria-label="isExpanded ? '切换为右侧抽屉' : '居中宽屏展开'"
                :aria-pressed="isExpanded"
                @click="toggleExpand"
              >
                <svg v-if="!isExpanded" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
                <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="4 14 10 14 10 20" />
                  <polyline points="20 10 14 10 14 4" />
                  <line x1="14" y1="10" x2="21" y2="3" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
              </button>

              <button
                type="button"
                class="icon-btn close-btn"
                title="关闭 (Esc)"
                aria-label="关闭文档助手"
                @click="closeChat"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          <div class="ai-chat-body">
            <div
              ref="messagesContainer"
              class="ai-chat-messages"
              @scroll.passive="handleScroll"
              @click="handleMessageClick"
            >
              <div v-if="!messages.length" class="chat-welcome">
                <div class="welcome-orb" aria-hidden="true">
                  <PixelMascotIcon :size="44" />
                </div>
                <h3 class="welcome-title">有什么可以帮你？</h3>
                <p class="welcome-desc">{{ welcomeMessage }}</p>
                <div class="chat-suggestions" aria-label="示例问题">
                  <button
                    v-for="prompt in prompts"
                    :key="prompt"
                    type="button"
                    class="suggestion-card"
                    @click="sendMessage(prompt)"
                  >
                    <span class="suggestion-text">{{ prompt }}</span>
                    <svg class="suggestion-arrow" aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                  </button>
                </div>
              </div>

              <article
                v-for="(message, index) in messages"
                :key="index"
                :class="['chat-message', message.role]"
              >
                <div v-if="message.role === 'user'" class="user-bubble">{{ message.text }}</div>

                <template v-else>
                  <div class="assistant-header">
                    <span class="assistant-avatar" aria-hidden="true">
                      <PixelMascotIcon :size="18" />
                    </span>
                    <span class="message-author">文档助手</span>
                  </div>

                  <div v-if="message.steps.length" class="chat-trace" :class="{ 'is-open': message.traceOpen }">
                    <button
                      type="button"
                      class="trace-toggle"
                      :aria-expanded="message.traceOpen"
                      @click="toggleTrace(message)"
                    >
                      <span class="trace-indicator" aria-hidden="true">
                        <span v-if="message.status === 'streaming'" class="activity-dot"></span>
                        <svg
                          v-else-if="hasTraceError(message)"
                          class="trace-icon-warn"
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2.2"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <circle cx="12" cy="12" r="9" />
                          <line x1="12" y1="8" x2="12" y2="12" />
                          <line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                        <svg
                          v-else
                          class="trace-icon-ok"
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="2.4"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                      <span class="trace-summary">{{ traceLabel(message) }}</span>
                      <svg class="trace-chevron" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>

                    <div v-show="message.traceOpen" class="trace-panel">
                      <ul class="trace-timeline">
                        <li v-for="(step, stepIndex) in message.steps" :key="stepIndex" class="trace-step">
                          <span class="step-dot" :class="step.status || 'done'" aria-hidden="true"></span>
                          <div class="step-body">
                            <div class="step-head">
                              <span class="step-label">{{ step.label }}</span>
                              <span v-if="step.detail" class="step-detail" :class="step.status">{{ step.detail }}</span>
                            </div>

                            <div v-if="step.query" class="step-query">
                              <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                <circle cx="11" cy="11" r="7" />
                                <line x1="20" y1="20" x2="16.65" y2="16.65" />
                              </svg>
                              <span class="step-query-text">{{ step.query }}</span>
                            </div>

                            <div v-if="step.sources?.length" class="step-sources" aria-label="命中文档">
                              <template v-for="(source, sourceIndex) in step.sources" :key="source.href || source.path || sourceIndex">
                                <a
                                  v-if="source.href"
                                  class="step-source-chip"
                                  :href="source.href"
                                  :data-spa-link="source.isSpa ? 'true' : undefined"
                                  :data-external-link="source.isSpa ? undefined : 'true'"
                                  :target="source.isSpa ? undefined : '_blank'"
                                  :rel="source.isSpa ? undefined : 'noopener noreferrer'"
                                  :title="source.path || source.href"
                                >
                                  <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                    <polyline points="14 2 14 8 20 8" />
                                  </svg>
                                  <span>{{ source.title }}</span>
                                </a>
                                <span v-else class="step-source-chip is-static" :title="source.path || source.title">
                                  <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                    <polyline points="14 2 14 8 20 8" />
                                  </svg>
                                  <span>{{ source.title }}</span>
                                </span>
                              </template>
                            </div>
                          </div>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div v-else-if="message.status === 'streaming'" class="connecting-indicator" role="status">
                    <span class="typing-dots" aria-hidden="true">
                      <span></span><span></span><span></span>
                    </span>
                    <span>正在连接 Agent…</span>
                  </div>

                  <div
                    v-if="message.text"
                    v-mermaid="message.status !== 'streaming'"
                    class="message-text vp-raw"
                    v-html="convertToHtml(message.text)"
                  ></div>

                  <p v-if="message.status === 'stopped'" class="message-status" role="status">
                    已停止生成
                  </p>

                  <div
                    v-if="formatMessageMetrics(message)"
                    class="message-metrics"
                    :title="formatMessageMetrics(message).tooltip"
                  >
                    <span v-if="formatMessageMetrics(message).speed" class="metric-item metric-speed">
                      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                      {{ formatMessageMetrics(message).speed }}
                    </span>
                    <span v-if="formatMessageMetrics(message).tokens" class="metric-item">
                      {{ formatMessageMetrics(message).tokens }}
                    </span>
                    <span v-if="formatMessageMetrics(message).duration" class="metric-item">
                      {{ formatMessageMetrics(message).duration }}
                    </span>
                  </div>

                  <div v-if="message.error" class="message-error" role="status">
                    <p>{{ message.error }}</p>
                    <button
                      type="button"
                      class="retry-btn"
                      :disabled="isLoading || isStopping"
                      @click="sendMessage(message.prompt)"
                    >
                      重试
                    </button>
                  </div>
                </template>
              </article>
            </div>

            <Transition name="chat-fade">
              <button
                v-if="showScrollBottom"
                type="button"
                class="scroll-bottom-btn"
                title="回到底部"
                aria-label="滚动到最新消息"
                @click="scrollToBottom(true)"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <polyline points="19 12 12 19 5 12" />
                </svg>
              </button>
            </Transition>
          </div>

          <form class="ai-chat-footer" @submit.prevent="sendMessage(inputMessage)">
            <div class="composer-card">
              <textarea
                ref="textareaRef"
                v-model="inputMessage"
                aria-label="输入问题"
                placeholder="问问 CNB 知识库或 Makers Agent…"
                maxlength="12000"
                rows="1"
                @input="resizeTextarea"
                @keydown="handleComposerKey"
              ></textarea>

              <div class="composer-toolbar">
                <span class="composer-hint">Enter 发送 · Shift + Enter 换行</span>

                <div class="composer-right">
                  <div
                    v-if="sessionMetrics"
                    class="composer-metrics"
                    :title="sessionMetrics.tooltip"
                  >
                    <span v-if="sessionMetrics.speed" class="composer-metric-speed">
                      <svg aria-hidden="true" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                      {{ sessionMetrics.speed }}
                    </span>
                    <span v-if="sessionMetrics.totalTokens" class="composer-metric-tokens">
                      {{ sessionMetrics.totalTokens }}
                    </span>
                    <span v-else-if="sessionMetrics.duration" class="composer-metric-tokens">
                      {{ sessionMetrics.duration }}
                    </span>
                  </div>

                  <button
                    v-if="isLoading || isStopping"
                    type="button"
                    class="action-submit stop-submit"
                    :disabled="isStopping"
                    :title="isStopping ? '停止中…' : '停止生成'"
                    aria-label="停止生成"
                    @click="stopAgent"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <rect x="5" y="5" width="14" height="14" rx="3" />
                    </svg>
                  </button>

                  <button
                    v-else
                    type="submit"
                    class="action-submit"
                    :disabled="!inputMessage.trim()"
                    title="发送"
                    aria-label="发送问题"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <line x1="12" y1="19" x2="12" y2="5" />
                      <polyline points="5 12 12 5 19 12" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </form>
        </section>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { useRouter } from 'vitepress'
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import PixelMascotIcon from './PixelMascotIcon.vue'
import { useAgent } from './composables/useAgent'
import { useChat } from './composables/useChat'
import { resolveInternalHref, useMarkdown } from './composables/useMarkdown'

defineProps({
  welcomeMessage: {
    type: String,
    default: '试着问一个部署或检索问题。助手会查询项目文档，并在回答中附上相关链接。'
  }
})

const prompts = [
  'CNB 知识库怎么配置？',
  '如何部署 Makers Agent？',
  '外部客户端怎么接入 MCP？'
]

const router = useRouter()
const isMounted = ref(false)
const isMobile = ref(false)
const panelRef = ref(null)
const inputMessage = ref('')
const isLoading = ref(false)

const { streamMessage, stopAgent, resetConversation, isStopping } = useAgent()
const {
  isOpen,
  isExpanded,
  isResizing,
  drawerWidth,
  showScrollBottom,
  messages,
  messagesContainer,
  textareaRef,
  launcher,
  handleScroll,
  scrollToBottom,
  updateScroll,
  resizeTextarea,
  openChat,
  closeChat,
  toggleExpand,
  startResize,
  moveResize,
  stopResize,
  resetDrawerWidth
} = useChat()
const { convertToHtml, vMermaid } = useMarkdown(updateScroll)

const panelStyle = computed(() => (
  isExpanded.value ? undefined : { '--drawer-width': `${drawerWidth.value}px` }
))
const isModal = computed(() => isOpen.value && (isExpanded.value || isMobile.value))

watch(isModal, (modal, _, onCleanup) => {
  if (!modal) return
  const app = document.getElementById('app')
  const previousInert = app?.inert
  const style = document.documentElement.style
  const previousOverflow = style.overflow
  if (app) app.inert = true
  style.overflow = 'hidden'
  onCleanup(() => {
    if (app) app.inert = previousInert
    style.overflow = previousOverflow
  })
})

function hasTraceError(message) {
  return message.status === 'stopped' || message.status === 'error' ||
    message.steps.some(step => step.status === 'error' || step.status === 'interrupted')
}

function truncateText(text, maxLength = 24) {
  if (typeof text !== 'string') return ''
  const normalized = text.trim().replace(/\s+/g, ' ')
  return normalized.length > maxLength ? `${normalized.slice(0, maxLength)}…` : normalized
}

function countUniqueSources(message) {
  const seen = new Set()
  for (const step of message.steps) {
    if (!Array.isArray(step.sources)) continue
    for (const source of step.sources) {
      seen.add(source.href || source.path || source.title)
    }
  }
  return seen.size
}

function traceLabel(message) {
  if (message.status === 'streaming') {
    if (message.text) return '正在生成回答…'
    const active = message.steps.findLast(step => step.status === 'active')
    if (active?.query) return `${active.label}：“${truncateText(active.query, 22)}”…`
    return active ? `${active.label}…` : '正在思考与整理…'
  }
  if (message.status === 'stopped') return '已停止处理'
  if (message.status === 'error') return '处理失败'
  const toolSteps = message.steps.filter(step => step.type === 'tool' && step.detail)
  const uniqueDocs = countUniqueSources(message)
  if (toolSteps.length > 1 && uniqueDocs > 0) {
    return `已检索 ${toolSteps.length} 次 · 参考 ${uniqueDocs} 篇文档`
  }
  const lastTool = toolSteps.at(-1)
  if (lastTool) {
    return uniqueDocs > 0
      ? `${lastTool.label} · ${lastTool.detail}（${uniqueDocs} 篇文档）`
      : `${lastTool.label} · ${lastTool.detail}`
  }
  return '已完成分析'
}

function toggleTrace(message) {
  message.traceOpen = !message.traceOpen
  message.traceToggled = true
}

const numberFormatter = new Intl.NumberFormat('en-US')

function formatCount(value) {
  return numberFormatter.format(Math.round(value))
}

function formatSpeedValue(tokPerSec) {
  if (!Number.isFinite(tokPerSec) || tokPerSec <= 0) return ''
  return tokPerSec >= 100 ? `${Math.round(tokPerSec)} tok/s` : `${tokPerSec.toFixed(1)} tok/s`
}

function formatDurationValue(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  return seconds < 10 ? `${seconds.toFixed(1)}s` : `${Math.round(seconds)}s`
}

function computeMessageStats(message) {
  const m = message.metrics
  if (!m || message.status === 'streaming') return null
  if (!m.totalTokens && !message.text) return null

  const endTime = m.finishedAt ?? m.lastTokenAt
  const durationSec = endTime && m.startedAt ? Math.max((endTime - m.startedAt) / 1000, 0.05) : 0
  const ttftSec = m.firstTokenAt && m.startedAt ? Math.max((m.firstTokenAt - m.startedAt) / 1000, 0) : null

  let speedNum = 0
  if (m.outputTokens > 0) {
    const streamWindowMs = m.chunks >= 2 && m.lastTokenAt && m.firstTokenAt ? (m.lastTokenAt - m.firstTokenAt) : 0
    if (streamWindowMs >= 120) {
      speedNum = m.outputTokens / (streamWindowMs / 1000)
    } else if (durationSec >= 0.1) {
      speedNum = m.outputTokens / durationSec
    }
  }

  return {
    speedNum,
    durationSec,
    ttftSec,
    inputTokens: m.inputTokens || 0,
    outputTokens: m.outputTokens || 0,
    totalTokens: m.totalTokens || 0
  }
}

function formatMessageMetrics(message) {
  const stats = computeMessageStats(message)
  if (!stats) return null

  const speed = formatSpeedValue(stats.speedNum)
  const duration = formatDurationValue(stats.durationSec)
  const hasTokens = stats.totalTokens > 0
  const tokens = hasTokens
    ? `${formatCount(stats.totalTokens)} tokens (↑${formatCount(stats.inputTokens)} ↓${formatCount(stats.outputTokens)})`
    : ''

  if (!speed && !tokens && !duration) return null

  const tooltipParts = []
  if (speed) tooltipParts.push(`输出速度 ${speed}`)
  if (hasTokens) {
    tooltipParts.push(`输入 ${formatCount(stats.inputTokens)} / 输出 ${formatCount(stats.outputTokens)} / 合计 ${formatCount(stats.totalTokens)} tokens`)
  }
  if (stats.ttftSec != null) tooltipParts.push(`首字 ${formatDurationValue(stats.ttftSec)}`)
  if (duration) tooltipParts.push(`总耗时 ${duration}`)

  return {
    speed,
    tokens,
    duration,
    tooltip: tooltipParts.join(' · ')
  }
}

const sessionMetrics = computed(() => {
  let totalTokens = 0
  let inputTokens = 0
  let outputTokens = 0
  let latestSpeed = 0
  let latestDuration = 0
  let turns = 0

  for (const msg of messages.value) {
    if (msg.role !== 'assistant') continue
    const stats = computeMessageStats(msg)
    if (!stats) continue
    turns += 1
    totalTokens += stats.totalTokens
    inputTokens += stats.inputTokens
    outputTokens += stats.outputTokens
    if (stats.speedNum > 0) latestSpeed = stats.speedNum
    if (stats.durationSec > 0) latestDuration = stats.durationSec
  }

  if (!turns) return null

  const speed = formatSpeedValue(latestSpeed)
  const duration = formatDurationValue(latestDuration)
  const totalText = totalTokens > 0
    ? (turns > 1 ? `累计 ${formatCount(totalTokens)} tok` : `${formatCount(totalTokens)} tok`)
    : ''

  if (!speed && !totalText && !duration) return null

  const tooltipParts = [`本会话 ${turns} 轮回答`]
  if (speed) tooltipParts.push(`最近速度 ${speed}`)
  if (totalTokens > 0) {
    tooltipParts.push(`累计输入 ${formatCount(inputTokens)} / 输出 ${formatCount(outputTokens)} / 总计 ${formatCount(totalTokens)} tokens`)
  } else if (duration) {
    tooltipParts.push(`最近耗时 ${duration}`)
  }

  return {
    speed,
    totalTokens: totalText,
    duration,
    tooltip: tooltipParts.join(' · ')
  }
})

function toolLabel(name) {
  return name === 'query_knowledge_base' ? '检索 CNB 知识库' : '调用 Agent 工具'
}

function resolveTraceSourceLink(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null
  const internalPath = resolveInternalHref(rawUrl)
  if (internalPath) return { href: internalPath, isSpa: true }
  const trimmed = rawUrl.trim()
  if (/^https?:\/\//i.test(trimmed)) return { href: trimmed, isSpa: false }
  return null
}

function normalizeTraceSources(rawSources) {
  if (!Array.isArray(rawSources)) return []
  const seen = new Set()
  const sources = []
  for (const item of rawSources) {
    if (!item || typeof item !== 'object') continue
    const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : ''
    const path = typeof item.path === 'string' && item.path.trim() ? item.path.trim() : ''
    const link = resolveTraceSourceLink(item.url)
    const displayTitle = title || path
    if (!displayTitle) continue
    const key = (link?.href || path || displayTitle).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    sources.push({
      title: displayTitle,
      path,
      href: link?.href || '',
      isSpa: Boolean(link?.isSpa)
    })
  }
  return sources
}

function finishActiveThinking(message) {
  for (const step of message.steps) {
    if (step.type === 'thinking' && step.status === 'active') {
      step.status = 'done'
    }
  }
}

function applyEvent(message, event) {
  switch (event.type) {
    case 'thinking':
      finishActiveThinking(message)
      message.steps.push({ type: 'thinking', label: event.content || '正在分析问题', status: 'active' })
      if (!message.traceToggled) message.traceOpen = true
      break
    case 'tool_call': {
      finishActiveThinking(message)
      const query = typeof event.query === 'string' ? event.query.trim() : ''
      message.steps.push({
        type: 'tool',
        callId: typeof event.call_id === 'string' ? event.call_id : undefined,
        name: event.name,
        label: toolLabel(event.name),
        query,
        sources: [],
        status: 'active'
      })
      if (!message.traceToggled) message.traceOpen = true
      break
    }
    case 'tool_result': {
      finishActiveThinking(message)
      const step = (typeof event.call_id === 'string' && event.call_id
        ? message.steps.findLast(item => item.callId === event.call_id)
        : undefined) ?? message.steps.findLast(item => item.name === event.name && item.status === 'active')
      const query = typeof event.query === 'string' ? event.query.trim() : ''
      const sources = normalizeTraceSources(event.sources)
      const result = {
        type: 'tool',
        status: event.status || 'ok',
        detail: event.content,
        ...(query ? { query } : {}),
        ...(sources.length ? { sources } : {})
      }
      if (step) Object.assign(step, result)
      else message.steps.push({ name: event.name, label: toolLabel(event.name), ...result })
      break
    }
    case 'ai_response':
      if (typeof event.content === 'string') {
        finishActiveThinking(message)
        if (!message.text && !message.traceToggled) message.traceOpen = false
        if (event.content) {
          const now = performance.now()
          if (message.metrics.firstTokenAt == null) message.metrics.firstTokenAt = now
          message.metrics.lastTokenAt = now
          message.metrics.chunks += 1
        }
        message.text += event.content
      }
      break
    case 'usage': {
      const input = Number(event.input_tokens ?? event.inputTokens) || 0
      const output = Number(event.output_tokens ?? event.outputTokens) || 0
      const total = Number(event.total_tokens ?? event.totalTokens) || (input + output)
      if (total > 0 || input > 0 || output > 0) {
        message.metrics.inputTokens = input
        message.metrics.outputTokens = output
        message.metrics.totalTokens = total || (input + output)
      }
      break
    }
    default:
      return
  }
  updateScroll()
}

async function sendMessage(prompt) {
  const text = prompt.trim()
  if (!text || isLoading.value || isStopping.value) return
  if (inputMessage.value.trim() === text) {
    inputMessage.value = ''
    nextTick(() => resizeTextarea())
  }

  isLoading.value = true
  messages.value.push(
    { role: 'user', text },
    {
      role: 'assistant',
      prompt: text,
      text: '',
      steps: [],
      status: 'streaming',
      traceOpen: false,
      traceToggled: false,
      metrics: {
        startedAt: performance.now(),
        firstTokenAt: null,
        lastTokenAt: null,
        finishedAt: null,
        chunks: 0,
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0
      }
    }
  )
  const message = messages.value.at(-1)
  updateScroll(true)
  nextTick(() => textareaRef.value?.focus({ preventScroll: true }))

  try {
    await streamMessage(text, event => applyEvent(message, event))
    if (!message.text.trim()) throw new Error('Agent 没有生成回答，请重试。')
    message.status = 'done'
    if (!message.traceToggled) message.traceOpen = false
  } catch (error) {
    if (error.name === 'AbortError') {
      message.status = 'stopped'
    } else {
      message.status = 'error'
      message.error = message.text ? `已保留收到的部分回答。${error.message}` : error.message
    }
  } finally {
    message.metrics.finishedAt = performance.now()
    for (const step of message.steps) {
      if (step.status === 'active') {
        if (message.status === 'done') {
          step.status = 'done'
        } else {
          step.status = 'interrupted'
          step.detail = '已中断'
        }
      }
    }
    isLoading.value = false
    updateScroll()
  }
}

function handleComposerKey(event) {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  void sendMessage(inputMessage.value)
}

function handleEscape(event) {
  if (event.isComposing || event.keyCode === 229) return
  closeChat()
}

function handleBackdropClick() {
  if (isMobile.value) {
    closeChat()
  } else if (isExpanded.value) {
    isExpanded.value = false
  }
}

function handleMessageClick(event) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return
  }
  const target = event.target
  if (!(target instanceof Element)) return
  const anchor = target.closest('a[data-spa-link="true"]')
  if (!anchor) return

  const internalPath = anchor.getAttribute('href')
  if (!internalPath) return

  event.preventDefault()
  if (isExpanded.value) {
    isExpanded.value = false
  }
  if (isMobile.value) {
    closeChat()
  }
  void router.go(internalPath)
}

function startNewConversation() {
  if (isLoading.value) void stopAgent()
  resetConversation()
  messages.value = []
  inputMessage.value = ''
  nextTick(() => {
    resizeTextarea()
    textareaRef.value?.focus()
  })
}

let mobileQuery
function syncMobile(event) {
  isMobile.value = event.matches
  if (isMobile.value) {
    stopResize()
    isExpanded.value = false
  }
}

function onGlobalKeydown(event) {
  if (!isOpen.value || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
  if (event.key === 'Escape') {
    closeChat()
    return
  }
  if (event.key !== 'Tab' || !isModal.value || !panelRef.value) return

  const controls = Array.from(panelRef.value.querySelectorAll('button, textarea, a[href]'))
    .filter(element => element.tabIndex >= 0 && !element.disabled && element.getClientRects().length)
  const first = controls[0]
  const last = controls.at(-1)
  const active = document.activeElement
  if (first && (!controls.includes(active) || active === (event.shiftKey ? first : last))) {
    event.preventDefault()
    const next = event.shiftKey ? last : first
    next.focus()
  }
}

function onExternalAsk(event) {
  const detail = event?.detail ?? {}
  const prompt = typeof detail.prompt === 'string' ? detail.prompt.trim() : ''
  const autoSend = Boolean(detail.autoSend)
  openChat()
  if (!prompt) return
  if (autoSend && !isLoading.value && !isStopping.value) {
    void sendMessage(prompt)
  } else {
    inputMessage.value = prompt
    nextTick(() => {
      resizeTextarea()
      textareaRef.value?.focus({ preventScroll: true })
    })
  }
}

onMounted(() => {
  isMounted.value = true
  mobileQuery = window.matchMedia('(max-width: 639px)')
  isMobile.value = mobileQuery.matches
  mobileQuery.addEventListener('change', syncMobile)
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('vector-mcp-edge:ask-ai', onExternalAsk)
})

onUnmounted(() => {
  mobileQuery?.removeEventListener('change', syncMobile)
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('vector-mcp-edge:ask-ai', onExternalAsk)
  void stopAgent()
})
</script>

<style scoped src="./aiChat.styles.css"></style>
