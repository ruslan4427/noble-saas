'use client'
// iPhone: after "back" (bfcache restore, history pop) or after typing in a field, Safari can leave the page
// zoomed in or shifted sideways, so it drifts left/right even though nothing is wider than the screen.
// This puts it back: horizontal scroll to 0, and an auto-zoom left over from a text field is undone.
// Pinch zoom stays allowed: maximum-scale is set only for one frame and then restored.
import { useEffect } from 'react'

const FIELD = 'input, textarea, select, [contenteditable="true"]'

export function resetX() {
  if (window.scrollX !== 0 || (window.visualViewport?.offsetLeft ?? 0) !== 0) window.scrollTo(0, window.scrollY)
}

function unzoom() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (!meta || (window.visualViewport?.scale ?? 1) <= 1.01) return
  const original = meta.content
  meta.content = `${original.replace(/,\s*maximum-scale=[^,]*/g, '')}, maximum-scale=1`
  requestAnimationFrame(() => { meta.content = original; resetX() })
}

export function ViewportGuard() {
  useEffect(() => {
    let scaleBeforeFocus = 1
    const onShow = () => { unzoom(); resetX() }
    const onPop = () => requestAnimationFrame(resetX)
    const onFocusIn = (e: FocusEvent) => { if ((e.target as Element | null)?.matches?.(FIELD)) scaleBeforeFocus = window.visualViewport?.scale ?? 1 }
    const onFocusOut = (e: FocusEvent) => {
      if (!(e.target as Element | null)?.matches?.(FIELD)) return
      // Moving to the next field keeps the keyboard; only act when focus leaves the fields.
      setTimeout(() => {
        if (document.activeElement?.matches?.(FIELD)) return
        if (scaleBeforeFocus <= 1.01) unzoom() // zoom came from the field, not from the user's pinch
        resetX()
      }, 50)
    }
    window.addEventListener('pageshow', onShow)
    window.addEventListener('popstate', onPop)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    resetX()
    return () => {
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('popstate', onPop)
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])
  return null
}
