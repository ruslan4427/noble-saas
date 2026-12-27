// Unsaved edits: leaving a screen with changes that were not saved asks first ("Discard changes?"), like a
// browser's "Leave page?" on the web dashboard. Covers back, swipe back and switching tabs.
import { usePreventRemove } from 'expo-router'
import { useEffect, useRef } from 'react'
import { Alert } from 'react-native'

type Guard = { tab?: string; discard: () => void }
let active: Guard | null = null

export function confirmDiscard(onDiscard: () => void) {
  Alert.alert('Discard changes?', 'Your changes have not been saved.', [
    { text: 'Keep editing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onDiscard },
  ])
}

/** Runs `go` now, or after "Discard" when there are unsaved edits. */
export function leaveThen(go: () => void) {
  if (!active) return go()
  const g = active
  confirmDiscard(() => { g.discard(); active = null; go() })
}

/** The tab bar asks before switching away from a tab with unsaved edits (see (tabs)/_layout). */
export function tabPressGuard(target: string, e: { preventDefault: () => void }, go: () => void) {
  if (!active || active.tab === target) return
  e.preventDefault()
  leaveThen(go)
}

/**
 * Call on an edit screen. `tab` is the tab's route name when the screen is a tab; stack screens (pushed or modal)
 * are guarded on back and swipe back.
 */
export function useUnsavedGuard(dirty: boolean, discard: () => void, tab?: string) {
  const ref = useRef(discard)
  ref.current = discard

  useEffect(() => {
    if (!dirty) return
    const g: Guard = { tab, discard: () => ref.current() }
    active = g
    return () => { if (active === g) active = null }
  }, [dirty, tab])

  // back, swipe back and closing a modal (tabs are never removed, so this stays off for them)
  usePreventRemove(dirty && !tab, ({ repeat }) => confirmDiscard(() => { ref.current(); active = null; repeat() }))
}
