import { ref } from 'vue'

const CONVERSATION_HEADER = 'makers-conversation-id'

export function useAgent() {
  let conversationId
  let activeRequest
  const isStopping = ref(false)

  const streamMessage = async (message, onEvent) => {
    conversationId ??= crypto.randomUUID()
    const controller = new AbortController()
    activeRequest = { controller, conversationId }

    try {
      const response = await fetch('/chat', {
        method: 'POST',
        headers: {
          Accept: 'text/event-stream',
          'Content-Type': 'application/json',
          [CONVERSATION_HEADER]: conversationId
        },
        body: JSON.stringify({ message }),
        signal: controller.signal
      })
      await readAgentStream(response, controller.signal, onEvent)
    } finally {
      if (activeRequest?.controller === controller) activeRequest = undefined
    }
  }

  const stopAgent = async () => {
    const request = activeRequest
    if (!request || isStopping.value) return
    isStopping.value = true
    request.controller.abort()

    try {
      const response = await fetch('/stop', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [CONVERSATION_HEADER]: request.conversationId
        },
        body: JSON.stringify({ conversation_id: request.conversationId }),
        signal: AbortSignal.timeout(5_000)
      })
      await response.body?.cancel()
    } catch {
      // Cancelling the browser stream also signals the running Agent.
    } finally {
      isStopping.value = false
    }
  }

  const resetConversation = () => {
    conversationId = undefined
  }

  return { streamMessage, stopAgent, resetConversation, isStopping }
}

export async function readAgentStream(response, signal, onEvent) {
  const mediaType = response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase()
  if (!response.ok || mediaType !== 'text/event-stream' || !response.body) {
    void response.body?.cancel().catch(() => {})
    if (response.status === 413) throw new Error('问题太长，请缩短后重试。')
    if (response.status === 429) throw new Error('Agent 当前繁忙，请稍后重试。')
    if (response.ok) throw new Error('Agent 未返回有效的回答流。请确认站点从 Makers 代理访问。')
    throw new Error(`Agent 暂时无法响应（HTTP ${response.status}）。`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener('abort', cancel, { once: true })
  let buffer = ''
  let previousCR = false
  let data = []

  try {
    signal.throwIfAborted()
    while (true) {
      const { done, value } = await reader.read().catch(() => {
        signal.throwIfAborted()
        throw new Error('回答连接已中断，请重试。')
      })
      signal.throwIfAborted()
      let chunk = done ? decoder.decode() : decoder.decode(value, { stream: true })
      if (chunk) {
        if (previousCR && chunk.startsWith('\n')) chunk = chunk.slice(1)
        previousCR = chunk.endsWith('\r')
        buffer += chunk
      }

      const lines = buffer.split(/\r\n|\r|\n/)
      buffer = lines.pop()
      for (const line of lines) {
        if (line === 'data') data.push('')
        if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
        if (line !== '' || data.length === 0) continue
        const frame = data.join('\n')
        data = []
        if (!frame) continue
        if (frame === '[DONE]') return
        let event
        try {
          event = JSON.parse(frame)
          if (typeof event?.type !== 'string') throw new Error()
        } catch {
          throw new Error('Agent 返回了无法读取的回答数据，请重试。')
        }
        if (event.type === 'error_message') throw new Error(event.content || 'Agent 未能完成回答，请重试。')
        onEvent(event)
      }
      if (done) throw new Error('回答连接已中断，请重试。')
    }
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
    reader.releaseLock()
  }
}
