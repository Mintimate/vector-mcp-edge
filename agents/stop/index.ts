import { jsonResponse } from '../_shared';

export async function onRequestPost(context: any) {
  const conversationId = context.request?.body?.conversation_id;
  if (typeof conversationId !== 'string' || !/^[\w.-]{6,36}$/.test(conversationId)) {
    return jsonResponse({ error: "A valid 'conversation_id' is required" }, 400);
  }
  if (conversationId !== context.conversation_id) {
    return jsonResponse({ error: 'Conversation ID must match the request header' }, 400);
  }

  const result = await context.utils.abortActiveRun(conversationId);
  return jsonResponse({
    status: result?.aborted ? 'aborting' : 'idle',
    conversation_id: conversationId,
    ...result,
  });
}
