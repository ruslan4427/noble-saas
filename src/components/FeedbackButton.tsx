'use client'
import { Check, MessageSquare, X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

const schema = z.object({
  category: z.string().min(1, 'Choose a category'),
  message:  z.string().min(5, 'At least 5 characters'),
  rating:   z.number().min(1).max(5),
})
type FormData = z.infer<typeof schema>

const CATEGORIES = ['Bug report', 'Feature request', 'UI/UX feedback', 'Performance', 'Other']

export default function FeedbackButton() {
  const [open, setOpen]         = useState(false)
  const [success, setSuccess]   = useState(false)
  const [hoverStar, setHoverStar] = useState(0)

  const { register, handleSubmit, setValue, watch, reset, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { rating: 0 },
  })

  const rating = watch('rating')

  async function onSubmit(data: FormData) {
    const res = await fetch('/api/feedback', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(data),
    })
    if (!res.ok) {
      const { error } = await res.json()
      alert(error ?? 'Something went wrong')
      return
    }
    setSuccess(true)
    reset()
    setTimeout(() => { setOpen(false); setSuccess(false) }, 2500)
  }

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Feedback"
        // Floating layer: round IconButton (44px) on phones so it covers as little as possible,
        // labelled pill from sm up; bottom-right corner, overlay shadow.
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 flex h-11 w-11 sm:w-auto items-center justify-center gap-2 rounded-full border border-border-control bg-surface text-ink-secondary shadow-overlay transition-colors hover:bg-surface-hover hover:text-ink sm:px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        <MessageSquare size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="hidden sm:inline">Feedback</span>
      </button>

      {/* Modal backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-end p-4 sm:p-6 bg-scrim"
          onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}
        >
          <div className="w-full max-w-sm bg-surface-raised border border-border rounded-dialog shadow-dialog p-6">

            {/* Header */}
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-ink font-semibold text-base">Send feedback</h2>
              <button onClick={() => setOpen(false)} aria-label="Close" className="-m-2 grid h-11 w-11 place-items-center rounded-control text-ink-secondary transition-colors hover:bg-surface-hover hover:text-ink"><X size={18} strokeWidth={1.75} aria-hidden="true" /></button>
            </div>

            {success ? (
              <div className="text-center py-8">
                <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-success-soft text-success"><Check size={24} strokeWidth={2} aria-hidden="true" /></div>
                <p className="text-ink font-medium">Thank you!</p>
                <p className="text-ink-secondary text-sm mt-1">Your feedback was saved.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">

                {/* Category */}
                <div>
                  <label className="block text-ink text-sm font-medium mb-1.5">Category</label>
                  <select
                    {...register('category')}
                    className="w-full h-11 bg-surface border border-border-control rounded-control px-3 text-ink text-[15px] hover:border-ink-secondary transition-colors"
                  >
                    <option value="" className="bg-surface">Select…</option>
                    {CATEGORIES.map(c => (
                      <option key={c} value={c} className="bg-surface">{c}</option>
                    ))}
                  </select>
                  {errors.category && <p className="text-danger text-xs mt-1">{errors.category.message}</p>}
                </div>

                {/* Message */}
                <div>
                  <label className="block text-ink text-sm font-medium mb-1.5">Message</label>
                  <textarea
                    {...register('message')}
                    rows={4}
                    placeholder="Describe your feedback…"
                    className="w-full bg-surface border border-border-control rounded-control px-3 py-2.5 text-ink text-[15px] placeholder:text-ink-muted hover:border-ink-secondary transition-colors resize-none"
                  />
                  {errors.message && <p className="text-danger text-xs mt-1">{errors.message.message}</p>}
                </div>

                {/* Rating */}
                <div>
                  <label className="block text-ink text-sm font-medium mb-1.5">Rating</label>
                  <div className="flex gap-1">
                    {[1,2,3,4,5].map(star => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setValue('rating', star, { shouldValidate: true })}
                        onMouseEnter={() => setHoverStar(star)}
                        onMouseLeave={() => setHoverStar(0)}
                        className="grid h-11 w-11 place-items-center rounded-control text-2xl transition-transform hover:scale-110"
                      >
                        <span className={(hoverStar || rating) >= star ? 'text-accent-ink' : 'text-ink-muted'}>★</span>
                      </button>
                    ))}
                  </div>
                  {errors.rating && <p className="text-danger text-xs mt-1">Please select a rating</p>}
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 bg-accent text-on-accent font-semibold rounded-control hover:bg-accent-hover transition-colors text-sm disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed active:scale-[0.98]"
                >
                  {isSubmitting ? 'Sending…' : 'Send feedback'}
                </button>

              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
