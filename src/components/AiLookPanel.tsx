'use client'
// Spec 003 · the client's attached AI look inside a booking (owner only). Renders nothing when
// the booking has no look or the feature is off.
import { useEffect, useState } from 'react'
import { FOCUS } from '@/components/ui'
import { ownerFetch } from '@/components/aiLooksApi'

type Lang = 'en' | 'es'
const T = {
  en: { title: "Client's look", note: 'AI preview, not a photo of the client\'s current hair.', open: 'Open', del: 'Delete image', confirm: 'Delete this image? The client can attach a new one only with a new booking.', card: 'Cut card', close: 'Close', deleted: 'Image deleted' },
  es: { title: 'Look del cliente', note: 'Vista previa con IA, no es una foto del cabello actual.', open: 'Abrir', del: 'Borrar imagen', confirm: '¿Borrar esta imagen? El cliente solo podrá adjuntar otra con una nueva reserva.', card: 'Ficha del corte', close: 'Cerrar', deleted: 'Imagen borrada' },
}

interface Look { url: string; cut_card_text: string }

export function AiLookPanel({ bookingId, lang = 'en' }: { bookingId: string; lang?: Lang }) {
  const t = T[lang] ?? T.en
  const [look, setLook] = useState<Look | null>(null)
  const [open, setOpen] = useState(false)
  const [deleted, setDeleted] = useState(false)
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={look.url} alt="" className="h-16 w-16 object-cover" />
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={look.url} alt={t.title} className="w-full rounded-card object-cover" />
            <p className="mt-2 text-xs text-ink-muted">{t.note}</p>
            <h3 className="mt-4 text-sm font-semibold text-ink">{t.card}</h3>
            <pre className="mt-1 whitespace-pre-wrap rounded-card border border-border bg-surface-muted p-3 font-sans text-sm text-ink-secondary">{look.cut_card_text}</pre>
            <button type="button" onClick={remove} className={`mt-4 min-h-[44px] text-sm font-semibold text-danger hover:underline ${FOCUS}`}>{t.del}</button>
          </div>
        </div>
      )}
    </div>
  )
}
