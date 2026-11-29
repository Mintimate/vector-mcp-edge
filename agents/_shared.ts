export function sseEvent(data: Record<string, unknown>): string {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, { status });
}

export function createSSEResponse(
  generator: (signal: AbortSignal) => AsyncGenerator<string>,
  requestSignal?: AbortSignal,
): Response {
  const encoder = new TextEncoder();
  const cancellation = new AbortController();
  const signal = requestSignal
    ? AbortSignal.any([requestSignal, cancellation.signal])
    : cancellation.signal;
  const readableStream = new ReadableStream({
    async start(controller) {
      const send = (chunk: string) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(chunk));
      };
      const heartbeat = setInterval(() => send(sseEvent({ type: 'ping' })), 5_000);
      const onAbort = () => {
        clearInterval(heartbeat);
        if (!cancellation.signal.aborted) controller.close();
      };
      signal.addEventListener('abort', onAbort, { once: true });

      try {
        if (signal.aborted) {
          onAbort();
          return;
        }
        for await (const chunk of generator(signal)) {
          if (signal.aborted) break;
          send(chunk);
        }
      } catch (error) {
        if (!signal.aborted) {
          console.error('[agent/chat] Stream failed', error instanceof Error ? error.name : 'Unknown error');
          send(sseEvent({ type: 'error_message', content: 'Agent 暂时无法完成回答，请稍后重试。' }));
        }
      } finally {
        clearInterval(heartbeat);
        signal.removeEventListener('abort', onAbort);
        if (!signal.aborted) {
          send('data: [DONE]\n\n');
          controller.close();
        }
      }
    },
    cancel(reason) {
      cancellation.abort(reason);
    },
  });

  return new Response(readableStream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
