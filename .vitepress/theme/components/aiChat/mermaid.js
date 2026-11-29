import mermaid from 'mermaid'

const chatConfig = {
  startOnLoad: false,
  securityLevel: 'strict',
  suppressErrorRendering: true,
  // Keep diagram directives from changing the chat renderer's settings.
  secure: Object.keys(mermaid.mermaidAPI.defaultConfig)
}

let pendingRender = Promise.resolve()

export function renderMermaid(id, source, config = chatConfig) {
  // Mermaid's site configuration is shared by documentation and chat diagrams.
  const render = pendingRender.then(async () => {
    mermaid.initialize(config)
    const { svg } = await mermaid.render(id, source)
    return svg
  })
  pendingRender = render.catch(() => {})
  return render
}
