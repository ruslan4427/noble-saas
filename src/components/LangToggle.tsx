'use client'
export type Lang = 'en' | 'es'

// EN/ES switch (design system: nb-lang). `tone` scopes the theme tokens to the switch itself,
// so it reads on pages that have not moved to the new theme yet.
export default function LangToggle({
  lang,
  onChange,
  fixed = false,
  tone = 'dark',
  animated = false,
}: {
  lang: Lang
  onChange: (l: Lang) => void
  fixed?: boolean
  tone?: 'dark' | 'light'
  /** Marketing pages: the selected pill slides between EN and ES (transform only). */
  animated?: boolean
}) {
  return (
    <div
      data-theme={tone}
      role="group"
      aria-label="Language"
      className={`${fixed ? 'fixed top-4 right-4 z-[9999]' : ''} ${animated ? 'relative' : ''} inline-flex items-center gap-0.5 rounded-full border border-border bg-transparent p-0.5`}
    >
      {animated && (
        <span aria-hidden="true"
          className={`absolute left-0.5 top-0.5 h-7 w-9 rounded-full bg-accent transition-transform duration-300 ease-[cubic-bezier(0.45,0,0.55,1)] ${lang === 'es' ? 'translate-x-[38px]' : 'translate-x-0'}`} />
      )}
      {(['en', 'es'] as Lang[]).map(l => (
        <button
          key={l}
          type="button"
          onClick={() => onChange(l)}
          aria-pressed={lang === l}
          className={`h-7 rounded-full text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
            animated ? `relative w-9 ${lang === l ? 'text-on-accent' : 'text-ink-muted hover:text-ink'}`
              : `min-w-9 px-2.5 ${lang === l ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'}`
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
