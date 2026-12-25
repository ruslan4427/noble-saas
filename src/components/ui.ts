// Shared class strings for design-system primitives (spec 002). Colours come from the theme
// in scope (data-theme="dark" | "light"), so the same string works on both themes.
export const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring'
const BTN = `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-control font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ${FOCUS}`
/** Primary: once per view. Add a size: BTN_MD / BTN_LG. */
export const BTN_PRIMARY = `${BTN} bg-accent text-on-accent hover:bg-accent-hover active:bg-accent-pressed`
export const BTN_SECONDARY = `${BTN} border border-border-control bg-surface text-ink hover:bg-surface-hover`
export const BTN_MD = 'h-11 px-4 text-sm'
export const BTN_LG = 'h-[52px] px-6 text-[15px]'
export const NAV_LINK = `rounded-control px-3 py-3 min-h-[44px] flex items-center text-sm font-medium text-ink-muted hover:text-ink transition-colors ${FOCUS}`
export const H2 = 'text-[28px] leading-[34px] font-semibold tracking-[-0.02em] text-ink'
export const CARD = 'rounded-card border border-border bg-surface'
