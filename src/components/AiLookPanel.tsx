'use client'
// Spec 003 · the client's attached AI look inside a booking (owner only). Renders nothing when
// the booking has no look or the feature is off.
import { useEffect, useState } from 'react'
import { FOCUS } from '@/components/ui'
import { ownerFetch } from '@/components/aiLooksApi'

type Lang = 'en' | 'es'
const T = {
  en: { title: "Client's look", note: '"Wants" is an AI preview; "Now" is the client\'s own photo.', open: 'Open', del: 'Delete images', confirm: 'Delete these images? The client can share a new look only with a new booking.', card: 'Cut card', close: 'Close', deleted: 'Images deleted',
    now: 'Now', wants: 'Wants', side: 'Wants · side', sideNote: 'Side view is approximate (drawn by AI from one front photo).', full: 'Open full size', from: 'From',
    paths: { reference: 'a reference photo', words: 'a description', examples: 'example cards' } as Record<string, string>, keep: (d: string) => `Deleted automatically on ${d}.` },
  es: { title: 'Look del cliente', note: '"Quiere" es una vista previa con IA; "Ahora" es la foto del cliente.', open: 'Abrir', del: 'Borrar imágenes', confirm: '¿Borrar estas imágenes? El cliente solo podrá compartir otro look con una nueva reserva.', card: 'Ficha del corte', close: 'Cerrar', deleted: 'Imágenes borradas',
    now: 'Ahora', wants: 'Quiere', side: 'Quiere · lado', sideNote: 'La vista lateral es aproximada (la IA la dibuja a partir de una foto de frente).', full: 'Abrir en tamaño completo', from: 'Desde',
    paths: { reference: 'una foto de referencia', words: 'una descripción', examples: 'tarjetas de ejemplo' } as Record<string, string>, keep: (d: string) => `Se borra automáticamente el ${d}.` },
}

interface Look { url: string; original_url?: string | null; side_url?: string | null; cut_card_text: string; path?: string; delete_after?: string }

export function AiLookPanel({ bookingId, lang = 'en' }: { bookingId: string; lang?: Lang }) {
  const t = T[lang] ?? T.en
  const [look, setLook] = useState<Look | null>(null)
  const [open, setOpen] = useState(false)
  const [deleted, setDeleted] = useState(false)
  const [view, setView] = useState<'front' | 'side'>('front')
  useEffect(() => {
    let alive = true
    ownerFetch(`/api/ai-looks/look/${bookingId}`).then(async (r) => { if (alive && r.ok) setLook(await r.json()) }).catch(() => {})
    return () => { alive = false }
  }, [bookingId])

  async function remove() {
    if (!window.confirm(t.confirm)) return
    const r = await ownerFetch(`/api/ai-looks/look/${bookingId}`, { method: 'DELETE' })
    if (r.ok) { setLook(null); setOpen(false); setDeleted(true) }
  }

  if (deleted) return <p className="text-xs text-ink-muted">{t.deleted}</p>
  if (!look) return null
  return (
    <div className="flex items-center gap-3 rounded-card border border-border bg-surface p-2">
      <button type="button" onClick={() => setOpen(true)} className={`flex-none overflow-hidden rounded-control ${FOCUS}`} aria-label={`${t.title}: ${t.open}`}>
        <span className="flex">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {look.original_url && <img src={look.original_url} alt="" className="h-16 w-12 object-cover" />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={look.url} alt="" className="h-16 w-12 object-cover" />
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{t.title}</p>
        <p className="truncate text-xs text-ink-muted">{look.cut_card_text.split('\n')[1] ?? ''}</p>
      </div>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t.title}>
          <div className="absolute inset-0 bg-scrim" onClick={() => setOpen(false)} />
          <div className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-dialog bg-surface-raised p-5 shadow-dialog sm:max-w-md sm:rounded-dialog">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-ink">{t.title}</h2>
              <button type="button" onClick={() => setOpen(false)} className={`min-h-[44px] min-w-[44px] text-ink-muted hover:text-ink ${FOCUS}`} aria-label={t.close}>✕</button>
            </div>
            {look.side_url && (
              <div role="tablist" className="mb-3 inline-flex rounded-full border border-border p-0.5 text-sm">
                {(['front', 'side'] as const).map((v) => (
                  <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                    className={`min-h-[36px] rounded-full px-4 font-medium ${FOCUS} ${view === v ? 'bg-ink text-surface' : 'text-ink-secondary'}`}>{v === 'front' ? `${t.now} / ${t.wants}` : t.side}</button>
                ))}
              </div>
            )}
            {view === 'side' && look.side_url ? (
              <Shot src={look.side_url} label={t.side} full={t.full} note={t.sideNote} />
            ) : (
              <div className={`grid gap-2 ${look.original_url ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {look.original_url && <Shot src={look.original_url} label={t.now} full={t.full} />}
                <Shot src={look.url} label={t.wants} full={t.full} />
              </div>
            )}
            <p className="mt-2 text-xs text-ink-muted">{t.note}{look.path && t.paths[look.path] ? ` ${t.from}: ${t.paths[look.path]}.` : ''}</p>
            <h3 className="mt-4 text-sm font-semibold text-ink">{t.card}</h3>
            <pre className="mt-1 whitespace-pre-wrap rounded-card border border-border bg-surface-muted p-3 font-sans text-sm text-ink-secondary">{look.cut_card_text}</pre>
            {look.delete_after && <p className="mt-3 text-xs text-ink-muted">{t.keep(new Date(`${look.delete_after}T12:00:00Z`).toLocaleDateString(lang === 'es' ? 'es-US' : 'en-US'))}</p>}
            <button type="button" onClick={remove} className={`mt-2 min-h-[44px] text-sm font-semibold text-danger hover:underline ${FOCUS}`}>{t.del}</button>
          </div>
        </div>
      )}
    </div>
  )
}

function Shot({ src, label, full, note }: { src: string; label: string; full: string; note?: string }) {
  return (
    <figure>
      <figcaption className="mb-1 text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">{label}</figcaption>
      <a href={src} target="_blank" rel="noopener noreferrer" aria-label={`${label}: ${full}`} className={`block overflow-hidden rounded-card ${FOCUS}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={label} className="aspect-[3/4] w-full object-cover" />
      </a>
      {note && <p className="mt-1 text-xs text-ink-muted">{note}</p>}
    </figure>
  )
}
