'use client'
export type Lang = 'en' | 'es'

// EN/ES switch (design system: nb-lang). `tone` scopes the theme tokens to the switch itself,
// so it reads on pages that have not moved to the new theme yet.
export default function LangToggle({
  lang,
  onChange,
  fixed = false,
  tone = 'dark',
}: {
  lang: Lang
  onChange: (l: Lang) => void
  fixed?: boolean
  tone?: 'dark' | 'light'
}) {
  return (
    <div
      data-theme={tone}
      role="group"
      aria-label="Language"
      className={`${fixed ? 'fixed top-4 right-4 z-[9999]' : ''} inline-flex items-center gap-0.5 rounded-full border border-border bg-transparent p-0.5`}
    >
      {(['en', 'es'] as Lang[]).map(l => (
        <button
          key={l}
          type="button"
          onClick={() => onChange(l)}
          aria-pressed={lang === l}
          className={`h-7 min-w-9 rounded-full px-2.5 text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${
            lang === l ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink'
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  )
}
