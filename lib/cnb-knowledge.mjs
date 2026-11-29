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
