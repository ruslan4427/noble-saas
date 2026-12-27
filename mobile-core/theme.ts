// Noble design system (web tokens in src/app/globals.css). Light theme for the app: graphite primary,
// cool neutrals, lime only as a signal mark; olive for accent text on light (lime is not readable there).
export const color = {
  bg: '#f4f5f6',
  surface: '#ffffff',
  surfaceMuted: '#eceef0',
  border: '#e3e5e8',
  borderControl: '#c9cdd2',
  ink: '#16181b',
  inkSecondary: '#4b5058',
  inkMuted: '#5f656e',
  onInk: '#ffffff',
  inkSoft: '#e8e9eb', // --nb-salon-accent-soft: done steps, quiet selected fills
  surfaceHover: '#f9fafa', // --nb-surface-hover
  signal: '#c8f04a',
  signalSoft: '#eef7d2',
  olive: '#4b6200',
  danger: '#b42318',
  dangerSoft: '#fde8e6',
  // Status colours as on the web (src/components/status.ts): word + colour, never lime as a fill on light.
  success: '#1f6b5c',
  successSoft: '#e4f1ec',
  warning: '#8a5a00',
  warningSoft: '#fbf0d9',
  info: '#2f5a78',
  infoSoft: '#e5edf4',
} as const

/** Barber marks (dots, bars), the web's --nb-staff-1…6, always next to the barber's name. */
export const STAFF_COLORS = ['#a8862f', '#2f7f73', '#b5532f', '#7d4a78', '#4a6a8f', '#6b7a2f'] as const

/** Web radii (globals.css): check 6, slot 8, control 10, card 12. */
export const radius = { check: 6, slot: 8, control: 10, card: 12, pill: 999 } as const
export const space = (n: number) => n * 4
/** Touch targets: 48 pt minimum (Noble rule; Apple asks 44). */
export const TOUCH = 48
export const font = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '600' as const, letterSpacing: -0.4 },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 22 },
  small: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const, letterSpacing: 0.4 },
  num: { fontVariant: ['tabular-nums' as const] },
}
