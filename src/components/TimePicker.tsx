'use client'
import { useLayoutEffect, useRef } from 'react'

// Row height = band height. Each column is 3 rows tall with a spacer row above and below, so the
// row at scrollTop = index * ITEM_H sits exactly in the middle row, where the band is.
export const ITEM_H = 40
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1))
const MINS  = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'))
const AMPM  = ['AM', 'PM']

function DrumColumn({
  items, value, onChange, width = 'w-10',
}: { items: string[]; value: string; onChange: (v: string) => void; width?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const settling = useRef(false)

  useLayoutEffect(() => {
    const idx = items.indexOf(value)
    if (ref.current && idx >= 0) {
      ref.current.scrollTop = idx * ITEM_H
    }
  }, [value, items])

  function onScroll() {
    if (settling.current) return
    settling.current = true
    setTimeout(() => {
      settling.current = false
      if (!ref.current) return
      const idx = Math.round(ref.current.scrollTop / ITEM_H)
      const clamped = Math.max(0, Math.min(idx, items.length - 1))
      ref.current.scrollTop = clamped * ITEM_H
      onChange(items[clamped])
    }, 120)
  }

  return (
    <div
      ref={ref}
      onScroll={onScroll}
      data-wheel
      className={`${width} relative z-10 overflow-y-scroll [&::-webkit-scrollbar]:hidden`}
      style={{ height: ITEM_H * 3, scrollSnapType: 'y mandatory', scrollbarWidth: 'none' }}
    >
      <div style={{ height: ITEM_H, flexShrink: 0 }} />
      {items.map(item => (
        <div
          key={item}
          style={{ height: ITEM_H, scrollSnapAlign: 'center' }}
          data-selected={item === value || undefined}
          className={`flex items-center justify-center text-[15px] leading-none font-semibold tabular-nums select-none transition-colors ${
            item === value ? 'text-ink' : 'text-ink-muted'
          }`}
        >
          {item}
        </div>
      ))}
      <div style={{ height: ITEM_H, flexShrink: 0 }} />
    </div>
  )
}

export default function TimePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [hStr, mStr] = value.split(':')
  const h24 = parseInt(hStr) || 0
  const rawM = parseInt(mStr) || 0
  const nearestM = MINS.reduce((a, b) =>
    Math.abs(parseInt(b) - rawM) < Math.abs(parseInt(a) - rawM) ? b : a)
  const isPM = h24 >= 12
  const h12 = String(h24 === 0 ? 12 : h24 > 12 ? h24 - 12 : h24)

  function emit(newH12: string, newM: string, newAmPm: string) {
    const h = parseInt(newH12)
    const h24out = newAmPm === 'PM' ? (h === 12 ? 12 : h + 12) : (h === 12 ? 0 : h)
    onChange(`${String(h24out).padStart(2, '0')}:${newM}`)
  }

  return (
    <div className="relative flex items-center gap-1 bg-surface border border-border rounded-card px-3 py-1 overflow-hidden">
      {/* Selection band: behind the columns (they are z-10), centred on the middle row whatever the
          padding. Neutral fill and a thin border (design system), no accent fill over the digits. */}
      <div
        data-band
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 rounded-slot border border-border bg-surface-muted"
        style={{ height: ITEM_H }}
      />
      <DrumColumn items={HOURS} value={h12} width="w-8"
        onChange={v => emit(v, nearestM, isPM ? 'PM' : 'AM')} />
      <span className="relative z-10 text-ink-muted font-semibold text-[15px]">:</span>
      <DrumColumn items={MINS} value={nearestM} width="w-10"
        onChange={v => emit(h12, v, isPM ? 'PM' : 'AM')} />
      <DrumColumn items={AMPM} value={isPM ? 'PM' : 'AM'} width="w-10"
        onChange={v => emit(h12, nearestM, v)} />
    </div>
  )
}
