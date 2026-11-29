import DefaultTheme from 'vitepress/theme'
import Mermaid from './components/Mermaid.vue'
import SlideEmbed from './components/SlideEmbed.vue'
import WebChatDemo from './components/WebChatDemo.vue'
import McpPlayground from './components/McpPlayground.vue'
import './custom.css'
import Layout from './Layout.vue'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    // 注册自定义 Mermaid 组件，覆盖插件默认的（暗色模式下不切换主题）
    app.component('Mermaid', Mermaid)
    // 注册 SlideEmbed 组件，用于嵌入 Slidev PPT
    app.component('SlideEmbed', SlideEmbed)
    // 注册上手体验页的交互式 Demo 组件
    app.component('WebChatDemo', WebChatDemo)
    app.component('McpPlayground', McpPlayground)
  }
}
