import { nextTick, onMounted, onUnmounted, ref } from 'vue'

const WIDTH_STORAGE_KEY = 'ai-chat-drawer-width'
const DEFAULT_DRAWER_WIDTH = 540
const MIN_DRAWER_WIDTH = 400
const MAX_DRAWER_WIDTH = 860

function clampWidth(value) {
  return Math.round(Math.min(Math.max(value, MIN_DRAWER_WIDTH), MAX_DRAWER_WIDTH))
}

export function useChat() {
  const isOpen = ref(false)
  const isExpanded = ref(false)
  const isResizing = ref(false)
  const drawerWidth = ref(DEFAULT_DRAWER_WIDTH)
  const showScrollBottom = ref(false)

  const messages = ref([])
  const messagesContainer = ref(null)
  const textareaRef = ref(null)
  const launcher = ref(null)
  let followAnswer = true

  const scrollToBottom = (smooth = false) => {
    const container = messagesContainer.value
    if (!container) return
    if (smooth && typeof container.scrollTo === 'function') {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
    } else {
      container.scrollTop = container.scrollHeight
    }
    followAnswer = true
    showScrollBottom.value = false
  }

  const handleScroll = (event) => {
    const { scrollTop, clientHeight, scrollHeight } = event.currentTarget
    const distanceToBottom = scrollHeight - scrollTop - clientHeight
    followAnswer = distanceToBottom < 64
    showScrollBottom.value = distanceToBottom > 110
  }

  const updateScroll = (force = false) => {
    if (force) followAnswer = true
    if (followAnswer) {
      nextTick(() => {
        if (followAnswer) scrollToBottom(false)
      })
    }
  }

  const resizeTextarea = () => {
    const el = textareaRef.value
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = Math.min(el.scrollHeight, 156)
    el.style.height = `${Math.max(nextHeight, 24)}px`
  }

  const openChat = () => {
    isOpen.value = true
    updateScroll(true)
    nextTick(() => {
      resizeTextarea()
      textareaRef.value?.focus()
    })
  }

  const closeChat = () => {
    stopResize()
    isOpen.value = false
    nextTick(() => launcher.value?.focus())
  }

  const toggleExpand = () => {
    stopResize()
    isExpanded.value = !isExpanded.value
    nextTick(() => textareaRef.value?.focus())
  }

  // 左边缘拖拽调整抽屉宽度
  let resizeDrag

  const moveResize = (event) => {
    if (!resizeDrag || event.pointerId !== resizeDrag.pointerId) return
    const viewportLimit = Math.max(MIN_DRAWER_WIDTH, window.innerWidth - 24)
    const width = resizeDrag.width + resizeDrag.x - event.clientX
    drawerWidth.value = clampWidth(Math.min(width, viewportLimit))
  }

  const stopResize = (event) => {
    if (!resizeDrag || (event?.pointerId !== undefined && event.pointerId !== resizeDrag.pointerId)) return
    const { handle, pointerId, bodyStyle, cursor, userSelect } = resizeDrag
    resizeDrag = undefined
    isResizing.value = false
    bodyStyle.cursor = cursor
    bodyStyle.userSelect = userSelect
    window.removeEventListener('blur', stopResize)
    window.removeEventListener('resize', stopResize)
    try {
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
    } catch {
      // The browser may have already released the pointer.
    }
    try {
      localStorage.setItem(WIDTH_STORAGE_KEY, String(drawerWidth.value))
    } catch {
      // ignore storage errors
    }
  }

  const startResize = (event) => {
    if (resizeDrag || isExpanded.value || event.button !== 0) return
    const handle = event.currentTarget
    const width = handle.parentElement?.getBoundingClientRect().width
    if (!width) return
    try {
      handle.setPointerCapture(event.pointerId)
    } catch {
      return
    }
    event.preventDefault()
    const bodyStyle = document.body.style
    resizeDrag = {
      handle,
      pointerId: event.pointerId,
      x: event.clientX,
      width,
      bodyStyle,
      cursor: bodyStyle.cursor,
      userSelect: bodyStyle.userSelect
    }
    isResizing.value = true
    bodyStyle.cursor = 'col-resize'
    bodyStyle.userSelect = 'none'
    window.addEventListener('blur', stopResize)
    window.addEventListener('resize', stopResize)
  }

  const resetDrawerWidth = () => {
    drawerWidth.value = clampWidth(DEFAULT_DRAWER_WIDTH)
    try {
      localStorage.setItem(WIDTH_STORAGE_KEY, String(drawerWidth.value))
    } catch {
      // ignore storage errors
    }
  }

  onMounted(() => {
    try {
      const saved = Number(localStorage.getItem(WIDTH_STORAGE_KEY))
      if (Number.isFinite(saved) && saved >= MIN_DRAWER_WIDTH) {
        drawerWidth.value = clampWidth(saved)
      }
    } catch {
      // ignore storage errors
    }
  })

  onUnmounted(() => stopResize())

  return {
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
  }
}
