import { describe, expect, it } from 'vitest'
import { createXmlReader, decodeEntities } from './xml.js'

function read(chunks: string[], wanted?: Set<string>) {
  const events: string[] = []
  const reader = createXmlReader(
    {
      open: (name, attrs, self) => events.push(`<${name}${self ? '/' : ''} ${JSON.stringify(attrs)}`),
      close: (name) => events.push(`</${name}`),
    },
    wanted,
  )
  for (const c of chunks) reader.push(c)
  reader.end()
  return events
}

const doc = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE Root [
<!ELEMENT Root (Item*)>
<!ATTLIST Item name CDATA #REQUIRED>
]>
<!-- a comment with <tags> inside -->
<Root>
 <Item name="Tom &amp; Jerry&#8217;s" note='a > b'/>
 <Item name="x"><Child v="1"/></Item>
</Root>`

describe('streaming XML reader', () => {
  it('reads elements and attributes, skipping the declaration, DOCTYPE subset and comments', () => {
    expect(read([doc])).toEqual([
      '<Root {}',
      `<Item/ {"name":"Tom & Jerry’s","note":"a > b"}`,
      '</Item',
      '<Item {"name":"x"}',
      '<Child/ {"v":"1"}',
      '</Child',
      '</Item',
      '</Root',
    ])
  })
  it('gives the same result however the text is split into chunks', () => {
    const whole = read([doc])
    for (const size of [1, 3, 7, 64]) {
      const chunks = doc.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? []
      expect(read(chunks)).toEqual(whole)
    }
  })
  it('only parses attributes of wanted elements', () => {
    expect(read([doc], new Set(['Child']))).toContain('<Child/ {"v":"1"}')
    expect(read([doc], new Set(['Child']))).toContain('<Item {}')
  })
  it('rejects a file that stops mid-tag', () => {
    expect(() => read(['<Root><Item name="x'])).toThrow(/middle of an XML tag/)
  })
  it('decodes the five XML entities and character references', () => {
    expect(decodeEntities('&lt;a&gt; &quot;b&quot; &apos;c&apos; &#65;&#x42;')).toBe(`<a> "b" 'c' AB`)
  })
})
