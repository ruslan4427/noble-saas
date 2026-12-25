# Spec 002 · Old hex → design-system token map

Stage 1 adds the tokens and changes no component colours. Stages 2–6 replace the hard-coded
hex values below with token utilities, one surface per PR. Counts are uses in `src/**/*.tsx|ts`
on 2026-12-25 (before stage 1).

Utilities come from `@theme` in `src/app/globals.css`: `bg-<token>`, `text-<token>`,
`border-<token>`. Example: `bg-[#f5f0e8]` → `bg-bg`, `text-[#9c8b7a]` → `text-ink-muted`.

| Old hex | Uses | Old role | Light surfaces (dashboard, auth, salon) | Dark surfaces (landing, pricing) |
|---|---:|---|---|---|
| `#c9a84c` | 301 | gold: CTA, selected, highlight | CTA `bg-accent text-on-accent`; text/icon `text-accent-ink`; selected `border-accent-ink bg-accent-soft` | `bg-accent text-on-accent` (lime), `text-accent-ink` |
| `#e8d08a` | 39 | gold hover | `bg-accent-hover` / `text-accent-ink-hover` | `bg-accent-hover` |
| `#1a1208` | 71 | dark brown: text, header, buttons | text `text-ink`; header/footer band `bg-surface-inverse` | `bg-surface` |
| `#0f0a00` | 33 | landing background | — | `bg-bg` |
| `#f5f0e8` | 17 | cream page background | `bg-bg` | text on dark `text-ink` |
| `#e8dfc9` | 28 | warm border | `border-border` | `border-border` |
| `#6b5744` | 21 | secondary text | `text-ink-secondary` | `text-ink-secondary` |
| `#9c8b7a` | 45 | muted text | `text-ink-muted` | `text-ink-muted` |
| `#8b7a65`, `#b5a898` | 9 | muted text variants | `text-ink-muted` | `text-ink-muted` |
| `#c8bfb0`, `#d4c9b8` | 11 | input / chip borders | `border-border-control` | `border-border-control` |
| `#b8b0a4`, `#8a8078` | 2 | booked slot | `bg-surface-muted text-ink-muted` + line-through | same |
| `#f0e8dc`, `#f0ebe0`, `#e0d8cc`, `#faf7f2`, `#fdfaf5` | 9 | warm fills, hover | `bg-surface-hover` / `bg-surface-muted` | `bg-surface-raised` |
| `#3d2b1a`, `#2d1f0d` | 3 | dark brown hover | `bg-accent-hover` (graphite) | `bg-surface-raised` |
| `#dc2626`, `#f87171`, `#fb7185` | 5 | errors | `text-danger`, `bg-danger-soft`, `bg-danger-fill` | `text-danger` |
| `#16a34a`, `#22c55e`, `#34d399` | 3 | success | `text-success`, `bg-success-soft` | `text-success` |
| `#fb923c` | 1 | warning | `text-warning`, `bg-warning-soft` | `text-warning` |
| `#60a5fa`, `#3d8dff` | 2 | info | `text-info`, `bg-info-soft` | `text-info` |
| `#a78bfa`, `#6b7280` | 2 | chart / misc | `staff-1…6` for masters; `text-ink-muted` | same |
| `#ffffff` | 1 | white | `bg-surface` | — |

Out of scope (other products hosted in this repo, keep their own colours):
`/lexora/*` (`#006ffd`, `#8a94a6`, `#0b1220`, `#3ddc84`) and `/fieldmark` (`#3ddc84`).

The old `--color-noble-*` aliases stay in `@theme` until stage 6 removes the last use.
The `.slot-booked` rule in `globals.css` keeps its warm colours until stage 4 (booking flow).
