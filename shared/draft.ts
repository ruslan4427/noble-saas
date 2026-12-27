// Edit screens in the business app work like the web dashboard's forms: every change stays in a local draft and
// only "Save" writes it. A draft knows whether it differs from what is saved, and nothing else writes.

/** Same value? Plain data only (strings, numbers, booleans, null, arrays and objects of those). */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a as object), kb = Object.keys(b as object)
  if (ka.length !== kb.length) return false
  return ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/** The fields of `draft` that differ from `saved`. */
export function changedKeys<T extends object>(saved: T, draft: T): (keyof T)[] {
  return (Object.keys(draft) as (keyof T)[]).filter((k) => !same(saved[k], draft[k]))
}

export interface Draft<T extends object> {
  readonly saved: T
  readonly value: T
  readonly dirty: boolean
  set(patch: Partial<T>): Draft<T>
  /** Back to what is saved. */
  discard(): Draft<T>
  /** Writes through `write` (the only place that writes) and returns the draft with the value as saved. */
  commit(write: (value: T) => Promise<void>): Promise<Draft<T>>
}

export function draft<T extends object>(saved: T, value: T = saved): Draft<T> {
  return {
    saved, value,
    dirty: changedKeys(saved, value).length > 0,
    set: (patch) => draft(saved, { ...value, ...patch }),
    discard: () => draft(saved),
    commit: async (write) => { await write(value); return draft(value) },
  }
}
