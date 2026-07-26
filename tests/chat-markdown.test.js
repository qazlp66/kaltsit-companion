import test from 'node:test'
import assert from 'node:assert/strict'
import { renderMarkdown } from '../src/chat/markdown.js'

test('markdown renderer escapes raw HTML and renders common rich content', () => {
  const html = renderMarkdown('# 标题\n\n- 一\n- 二\n\n```js\nconst x = 1 < 2\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n[站点](https://example.com) <script>x</script>')
  assert.match(html, /<h1>标题<\/h1>/)
  assert.match(html, /<ul>[\s\S]*<li>一<\/li>/)
  assert.match(html, /<pre><code class="language-js">const x = 1 &lt; 2<\/code><\/pre>/)
  assert.match(html, /<table>/)
  assert.match(html, /href="https:\/\/example\.com"/)
  assert.doesNotMatch(html, /<script>/)
  assert.match(html, /&lt;script&gt;/)
})

test('markdown renderer rejects unsafe link schemes', () => {
  const html = renderMarkdown('[bad](javascript:alert(1)) [file](file:///secret)')
  assert.doesNotMatch(html, /href="javascript:/)
  assert.doesNotMatch(html, /href="file:/)
})
