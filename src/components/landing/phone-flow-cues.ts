// The landing phone's script: each cue is a full snapshot of the mock screen, shown for `hold` ms.
// One loop ≈ 12.5 s: service → barber → day → time → continue → booked (held ~4 s).
export type Target = 'haircut' | 'jordan' | 'sat' | 'slot' | 'continue'
export interface Cue {
  screen: 'service' | 'staff' | 'time' | 'done'
  /** where the finger is (hidden when null) */
  tap: Target | null
  /** finger is pressing the target */
  press: boolean
  date: boolean
  time: boolean
  hold: number
}

const c = (screen: Cue['screen'], tap: Target | null, press: boolean, date: boolean, time: boolean, hold: number): Cue =>
  ({ screen, tap, press, date, time, hold })

export const CUES: Cue[] = [
  c('service', null, false, false, false, 1000),
  c('service', 'haircut', false, false, false, 900),
  c('service', 'haircut', true, false, false, 300),
  c('staff', 'jordan', false, false, false, 1300),
  c('staff', 'jordan', true, false, false, 300),
  c('time', 'sat', false, false, false, 1300),
  c('time', 'sat', true, false, false, 300),
  c('time', 'slot', false, true, false, 1100),
  c('time', 'slot', true, true, false, 300),
  c('time', 'continue', false, true, true, 1100),
  c('time', 'continue', true, true, true, 300),
  c('done', null, false, true, true, 4300),
]

/** Server and reduced-motion frame: the finished booking. */
export const DONE_CUE: Cue = CUES[CUES.length - 1]

export const LOOP_MS = CUES.reduce((s, x) => s + x.hold, 0)
