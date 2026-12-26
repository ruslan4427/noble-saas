import { afterEach, describe, expect, it, vi } from 'vitest'
import { GeminiProvider } from './gemini'

const card = { name: 'Low taper', top_in: 2, min_top_in: 1, sides: { type: 'taper' }, back: 'tapered', finish: 'matte', confidence: 0.9 }

function mockFetch() {
  const f = vi.fn(async () => new Response(JSON.stringify({ output_text: JSON.stringify(card) }), { status: 200 }))
  vi.stubGlobal('fetch', f)
  return f
}
const sentText = (f: ReturnType<typeof mockFetch>) => JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).input[0].text as string

afterEach(() => vi.unstubAllGlobals())

describe('GeminiProvider.interpret', () => {
  it('tells the interpreter the client\'s hair now when given', async () => {
    const f = mockFetch()
    await new GeminiProvider('test').interpret({ text: 'a bit shorter at the back', references: [], hair: { texture: 'coily', density: 'thick', current_top_in: 1 } })
    expect(sentText(f)).toContain("Client's hair now: coily, thick, about 1 inches on top.\nClient wish: \"a bit shorter at the back\"")
  })

  it('asks for JSON that matches the cut card schema (guards #0–#8 or skin)', async () => {
    const f = mockFetch()
    await new GeminiProvider('test').interpret({ text: 'classic', references: [] })
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.model).toBe('gemini-3.1-flash-lite')
    expect(body.response_format.schema.properties.sides.properties.to.enum).toContain('skin')
    expect(body.response_format.schema.required).toContain('confidence')
  })

  it('works without hair (old clients)', async () => {
    const f = mockFetch()
    const out = await new GeminiProvider('test').interpret({ text: 'classic', references: [] })
    expect(sentText(f)).not.toContain("hair now")
    expect(out.name).toBe('Low taper')
  })
})

describe('GeminiProvider hair guard calls', () => {
  it('analyzeHair sends the photo with the hair-only schema and validates the reply', async () => {
    const reply = { usable: true, zones: { top: 'none', crown: 'none', temples: 'thin', sides: 'normal', back: 'not_visible' }, hairline: 'bald', top_len_in: 0, sides_len_in: 0.3, texture: 'straight', beard: { present: false, length_in: 0 } }
    const f = vi.fn(async () => new Response(JSON.stringify({ output_text: JSON.stringify(reply) }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const a = await new GeminiProvider('test').analyzeHair(Buffer.from('jpg'))
    expect(a.zones.top).toBe('none')
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(body.model).toBe('gemini-3.1-flash-lite')
    expect(body.input).toHaveLength(2)
    expect(body.response_format.schema.required).toContain('zones')
  })
  it('a reply outside the schema is bad output, not a pass', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ output_text: '{"usable":true}' }), { status: 200 })))
    await expect(new GeminiProvider('test').analyzeHair(Buffer.from('jpg'))).rejects.toMatchObject({ code: 'bad_output' })
  })
  it('compareHair sends both images; 402 (credits used up) is a billing error', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ output_text: JSON.stringify({ added_hair: true, zones: ['top'], hairline_lowered: false, beard_added: false }) }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    expect((await new GeminiProvider('test').compareHair(Buffer.from('a'), Buffer.from('b'))).added_hair).toBe(true)
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).input).toHaveLength(3)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 402 })))
    await expect(new GeminiProvider('test').analyzeHair(Buffer.from('jpg'))).rejects.toMatchObject({ code: 'billing' })
  })
})
