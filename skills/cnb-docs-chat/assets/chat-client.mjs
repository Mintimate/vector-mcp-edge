// Copy into the frontend and adapt endpoint and authentication to the host.
export async function askDocs({ endpoint, message, conversationId, signal, onEvent = () => {} }) {
  const headers = {
    Accept: 'application/json, text/event-stream',
    'Content-Type': 'application/json'
  };
  if (conversationId) headers['makers-conversation-id'] = conversationId;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ message }),
    signal
  });

  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    throw new Error(`问答请求失败（HTTP ${response.status}）。`);
  }
  const mediaType = response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType === 'application/json') {
    const result = await response.json();
    const answer = requireAnswer(result?.answer);
    const sources = Array.isArray(result.sources)
      ? result.sources.filter(safeSource)
      : [];
    return { answer, sources };
  }
  if (mediaType !== 'text/event-stream' || !response.body) {
    void response.body?.cancel().catch(() => {});
    throw new Error('服务返回了无法识别的回答格式。');
  }

  const answer = await readAnswerStream(response.body, signal, onEvent);
  return { answer, sources: [] };
}

function safeSource(source) {
  if (typeof source?.url !== 'string' || typeof source.title !== 'string') return false;
  try {
    const url = new URL(source.url);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function requireAnswer(answer) {
  if (typeof answer !== 'string' || !answer.trim()) {
    throw new Error('服务未返回有效回答。');
  }
  return answer;
}

async function readAnswerStream(body, signal, onEvent) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', cancel, { once: true });

  let answer = '';
  let buffer = '';
  let previousCR = false;
  let dataLines = [];

  try {
    signal?.throwIfAborted();
    while (true) {
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      let chunk = done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (chunk) {
        if (previousCR && chunk.startsWith('\n')) chunk = chunk.slice(1);
        previousCR = chunk.endsWith('\r');
        buffer += chunk;
      }
      const lines = buffer.split(/\r\n|\r|\n/);
      buffer = lines.pop();

      for (const line of lines) {
        if (line === 'data') dataLines.push('');
        if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /, ''));
        if (line !== '' || !dataLines.length) continue;
        const frame = dataLines.join('\n');
        dataLines = [];
        if (!frame) continue;
        if (frame === '[DONE]') return requireAnswer(answer);

        let event;
        try {
          event = JSON.parse(frame);
          if (typeof event?.type !== 'string') throw new Error();
        } catch {
          throw new Error('服务返回了无法识别的流式事件。');
        }
        if (event.type === 'error_message') {
          throw new Error('服务未能完成回答，请稍后重试。');
        }
        if (event?.type === 'ai_response' && typeof event.content === 'string') {
          answer += event.content;
        }
        onEvent(event);
      }
      if (done) throw new Error('回答连接已中断。');
    }
  } finally {
    signal?.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}
