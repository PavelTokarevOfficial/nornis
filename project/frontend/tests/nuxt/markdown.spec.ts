import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '~~/shared/lib'

describe('markdown rendering', () => {
  it('renders headings, emphasis, lists, code, tables and links', () => {
    const html = renderMarkdown(
      [
        '# Заголовок',
        '',
        '**Жирный** и *курсив*, `код`.',
        '',
        '- один',
        '- два',
        '',
        '```ts',
        'const value = 1',
        '```',
        '',
        '| A | B |',
        '| - | - |',
        '| 1 | 2 |',
        '',
        '[сайт](https://example.com)'
      ].join('\n')
    )

    expect(html).toContain('<h1>Заголовок</h1>')
    expect(html).toContain('<strong>Жирный</strong>')
    expect(html).toContain('<em>курсив</em>')
    expect(html).toContain('<code>код</code>')
    expect(html).toContain('<li>один</li>')
    expect(html).toContain('<pre><code class="language-ts">const value = 1')
    expect(html).toContain('<table>')
    expect(html).toContain('<td>1</td>')
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer nofollow">сайт</a>'
    )
  })

  it('escapes raw HTML and rejects unsafe link protocols', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n[bad](javascript:alert(1))')

    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).not.toMatch(/href=["']javascript:/i)
    expect(html).not.toContain('<a ')
  })
})
