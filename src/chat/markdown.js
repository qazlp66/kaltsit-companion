const escapeHtml = value => String(value || '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
const inline = value => escapeHtml(value)
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer noopener">$1</a>')
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\*([^*]+)\*/g, '<em>$1</em>')

export function renderMarkdown(markdown = '') {
  const lines = String(markdown || '').replace(/\r/g, '').split('\n')
  const output = []
  for (let index = 0; index < lines.length;) {
    const line = lines[index]
    const fence = /^```([\w-]*)$/.exec(line)
    if (fence) {
      const code = []
      index += 1
      while (index < lines.length && !/^```/.test(lines[index])) code.push(lines[index++])
      if (index < lines.length) index += 1
      output.push(`<pre><code class="language-${escapeHtml(fence[1] || 'text')}">${escapeHtml(code.join('\n'))}</code></pre>`)
      continue
    }
    if (/^\|.+\|$/.test(line) && /^\|(?:\s*:?-+:?\s*\|)+$/.test(lines[index + 1] || '')) {
      const cells = row => row.slice(1, -1).split('|').map(cell => inline(cell.trim()))
      const head = cells(line); index += 2; const rows = []
      while (index < lines.length && /^\|.+\|$/.test(lines[index])) rows.push(cells(lines[index++]))
      output.push(`<table><thead><tr>${head.map(cell => `<th>${cell}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`)
      continue
    }
    if (/^-\s+/.test(line)) {
      const items = []
      while (index < lines.length && /^-\s+/.test(lines[index])) items.push(`<li>${inline(lines[index++].replace(/^-\s+/, ''))}</li>`)
      output.push(`<ul>${items.join('')}</ul>`)
      continue
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line)
    if (heading) { output.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`); index += 1; continue }
    if (!line.trim()) { index += 1; continue }
    output.push(`<p>${inline(line)}</p>`); index += 1
  }
  return output.join('\n')
}
