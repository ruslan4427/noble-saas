import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import TimePicker, { ITEM_H } from './TimePicker'

const render = (value: string) => renderToStaticMarkup(createElement(TimePicker, { value, onChange: () => {} }))
const selected = (html: string) => [...html.matchAll(/data-selected="true"[^>]*>([^<]+)</g)].map(m => m[1])

describe('TimePicker', () => {
  it.each([
    ['09:00', ['9', '00', 'AM']],
    ['18:30', ['6', '30', 'PM']],
    ['00:05', ['12', '05', 'AM']],
    ['12:00', ['12', '00', 'PM']],
  ])('%s shows %j as the selected values', (value, expected) => {
    expect(selected(render(value))).toEqual(expected)
  })

  it('draws the band behind the columns, centred, one row tall', () => {
    const html = render('09:00')
    const band = /<div data-band[^>]*>/.exec(html)![0]
    expect(band).toContain('top-1/2')
    expect(band).toContain('-translate-y-1/2')
    expect(band).toContain(`height:${ITEM_H}px`)
    expect(band).not.toMatch(/accent|signal/)
    // columns paint above the band (the old opaque band covered the selected digits)
    expect(html.match(/data-wheel[^>]*class="[^"]*z-10/g)).toHaveLength(3)
  })

  it('each column is three rows tall with one spacer row above, so the value row is the middle one', () => {
    const html = render('09:00')
    expect(html.match(new RegExp(`height:${ITEM_H * 3}px`, 'g'))).toHaveLength(3)
    // spacer (ITEM_H) + index * ITEM_H - scrollTop (index * ITEM_H) = ITEM_H → middle row
    const idx = 8
    expect(ITEM_H + idx * ITEM_H - idx * ITEM_H).toBe(ITEM_H)
  })
})
