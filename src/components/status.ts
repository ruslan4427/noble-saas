// Booking status and staff colours from the design system (spec 002, StatusChip card).
// Status always reads as a word plus a dot, never colour alone; cancelled is struck through.
export const STATUS_STYLE: Record<string, { chip: string; dot: string; cardBg: string; cardBorder: string; cardText: string }> = {
  pending:   { chip: 'bg-warning-soft text-warning border-transparent', dot: 'bg-warning', cardBg: 'bg-warning-soft', cardBorder: 'border-warning', cardText: 'text-warning' },
  confirmed: { chip: 'bg-success-soft text-success border-transparent', dot: 'bg-success', cardBg: '',                cardBorder: '',               cardText: '' },
  completed: { chip: 'bg-info-soft text-info border-transparent',       dot: 'bg-info',    cardBg: 'bg-info-soft',    cardBorder: 'border-info',    cardText: 'text-info' },
  cancelled: { chip: 'bg-surface-muted text-ink-muted border-transparent line-through', dot: 'bg-ink-muted', cardBg: 'bg-surface-muted', cardBorder: 'border-border-control', cardText: 'text-ink-muted line-through' },
  no_show:   { chip: 'bg-danger-soft text-danger border-transparent',   dot: 'bg-danger',  cardBg: 'bg-danger-soft',  cardBorder: 'border-danger',  cardText: 'text-danger' },
}

// Outlined action buttons that move a booking to a status.
export const ACTION_STYLE: Record<string, string> = {
  confirmed: 'bg-surface text-success border-border-control hover:bg-success-soft',
  completed: 'bg-surface text-info border-border-control hover:bg-info-soft',
  no_show:   'bg-surface text-danger border-border-control hover:bg-danger-soft',
  cancelled: 'bg-surface text-danger border-border-control hover:bg-danger-soft',
}

// Master colours are marks only (bars, dots, outlines), always beside the master's name.
// Class names are written out so Tailwind can see them.
export const STAFF_COLORS = [
  { bg: 'bg-staff-1/15', border: 'border-staff-1', text: 'text-ink', dot: 'var(--nb-staff-1)' },
  { bg: 'bg-staff-2/15', border: 'border-staff-2', text: 'text-ink', dot: 'var(--nb-staff-2)' },
  { bg: 'bg-staff-3/15', border: 'border-staff-3', text: 'text-ink', dot: 'var(--nb-staff-3)' },
  { bg: 'bg-staff-4/15', border: 'border-staff-4', text: 'text-ink', dot: 'var(--nb-staff-4)' },
  { bg: 'bg-staff-5/15', border: 'border-staff-5', text: 'text-ink', dot: 'var(--nb-staff-5)' },
  { bg: 'bg-staff-6/15', border: 'border-staff-6', text: 'text-ink', dot: 'var(--nb-staff-6)' },
]
