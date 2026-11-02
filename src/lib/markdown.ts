/**
 * 教练消息的 Markdown 渲染：markdown-it 渲染 → DOMPurify 净化。
 * 关闭原始 HTML（html:false），避免助手内容注入标签；输出统一经净化后再插入 v-html。
 */
import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'

const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
})

/** 渲染助手消息为安全 HTML（含净化） */
export function renderMarkdown(text: string): string {
  return DOMPurify.sanitize(md.render(text))
}
