'use client'
import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase'

interface Staff { id: string; name: string; role: string }
interface DaySchedule {
  day_of_week: number; is_day_off: boolean
  work_start: string; work_end: string
  break_start: string; break_end: string
}
interface VacationBlock {
  id: string; staff_id: string; date_from: string; date_to: string; note: string
}
interface Props { orgId: string; staff: Staff[] }

const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DEFAULT_SCHEDULE: DaySchedule[] = DAYS_FULL.map((_, i) => ({
  day_of_week: i, is_day_off: false,
  work_start: '09:00', work_end: '18:00', break_start: '13:00', break_end: '14:00',
}))

const TIME_OPTIONS: string[] = []
for (let h = 6; h <= 22; h++) {
  TIME_OPTIONS.push(`${String(h).padStart(2, '0')}:00`)
  TIME_OPTIONS.push(`${String(h).padStart(2, '0')}:30`)
}

function inputCls() {
  return 'bg-surface border border-border rounded-control px-2 py-1 text-ink text-xs hover:border-ink-secondary focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring transition'
}

// BUG-08 FIX: validate that a schedule row has logically consistent times
function validateScheduleRow(day: DaySchedule): string | null {
  if (day.is_day_off) return null
  const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  if (toMin(day.work_end) <= toMin(day.work_start)) return `${DAYS_FULL[day.day_of_week]}: work end must be after work start`
  if (day.break_start && day.break_end) {
    if (toMin(day.break_end) <= toMin(day.break_start)) return `${DAYS_FULL[day.day_of_week]}: break end must be after break start`
    if (toMin(day.break_start) < toMin(day.work_start)) return `${DAYS_FULL[day.day_of_week]}: break must be within work hours`
    if (toMin(day.break_end) > toMin(day.work_end)) return `${DAYS_FULL[day.day_of_week]}: break must be within work hours`
  }
  return null
}

export default function StaffSchedule({ orgId, staff }: Props) {
  const [selectedStaffId, setSelectedStaffId] = useState<string>(staff[0]?.id || '')
  const [schedule, setSchedule] = useState<DaySchedule[]>(DEFAULT_SCHEDULE)
  const [vacations, setVacations] = useState<VacationBlock[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState(false)
  const [saveError, setSaveError] = useState('')  // BUG-08 FIX

  const [vacFrom, setVacFrom] = useState('')
  const [vacTo, setVacTo] = useState('')
  const [vacNote, setVacNote] = useState('')
  const [vacSaving, setVacSaving] = useState(false)
  const [vacError, setVacError] = useState('')  // BUG-10 FIX

  const supabase = createClient()

  const load = useCallback(async (staffId: string) => {
    if (!staffId) return
    setLoading(true)
    const [{ data: sched }, { data: vac }] = await Promise.all([
      supabase.from('staff_schedule').select('*').eq('staff_id', staffId).order('day_of_week'),
      supabase.from('vacation_blocks').select('*').eq('staff_id', staffId).order('date_from'),
    ])
    if (sched && sched.length === 7) {
      setSchedule(sched.map((r: {
        day_of_week: number; is_day_off: boolean
        work_start: string | null; work_end: string | null
        break_start: string | null; break_end: string | null
      }) => ({
        day_of_week: r.day_of_week, is_day_off: r.is_day_off,
        work_start: r.work_start?.slice(0, 5) || '09:00',
        work_end: r.work_end?.slice(0, 5) || '18:00',
        break_start: r.break_start?.slice(0, 5) || '13:00',
        break_end: r.break_end?.slice(0, 5) || '14:00',
      })))
    } else {
      setSchedule(DEFAULT_SCHEDULE)
    }
    setVacations((vac || []) as VacationBlock[])
    setLoading(false)
  }, [])

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => { if (selectedStaffId) load(selectedStaffId) }, [selectedStaffId, load])
  /* eslint-enable react-hooks/set-state-in-effect */

  function updateDay(dow: number, field: keyof DaySchedule, value: string | boolean) {
    setSaveError('')
    setSchedule(prev => prev.map(d => d.day_of_week === dow ? { ...d, [field]: value } : d))
  }

  async function handleSave() {
    if (!selectedStaffId) return
    // BUG-08 FIX: validate all working days before saving
    for (const day of schedule) {
      const err = validateScheduleRow(day)
      if (err) { setSaveError(err); return }
    }
    setSaveError('')
    setSaving(true)
    const rows = schedule.map(d => ({
      staff_id: selectedStaffId, org_id: orgId, day_of_week: d.day_of_week, is_day_off: d.is_day_off,
      work_start: d.is_day_off ? null : d.work_start,
      work_end: d.is_day_off ? null : d.work_end,
      break_start: d.is_day_off ? null : (d.break_start || null),
      break_end: d.is_day_off ? null : (d.break_end || null),
      updated_at: new Date().toISOString(),
    }))
    await supabase.from('staff_schedule').upsert(rows, { onConflict: 'staff_id,day_of_week' })
    setSaving(false); setSavedMsg(true)
    setTimeout(() => setSavedMsg(false), 2000)
  }

  async function handleAddVacation() {
    if (!vacFrom || !vacTo || !selectedStaffId) return
    setVacError('')
    // BUG-10 FIX: validate date range
    if (vacTo < vacFrom) { setVacError('End date must be on or after start date'); return }
    setVacSaving(true)
    await supabase.from('vacation_blocks').insert({
      staff_id: selectedStaffId, org_id: orgId, date_from: vacFrom, date_to: vacTo,
      note: vacNote.trim() || null,
    })
    setVacFrom(''); setVacTo(''); setVacNote('')
    const { data } = await supabase.from('vacation_blocks').select('*').eq('staff_id', selectedStaffId).order('date_from')
    setVacations((data || []) as VacationBlock[])
    setVacSaving(false)
  }

  async function handleDeleteVacation(id: string) {
    await supabase.from('vacation_blocks').delete().eq('id', id)
    setVacations(prev => prev.filter(v => v.id !== id))
  }

  const selectedStaffObj = staff.find(s => s.id === selectedStaffId)

  if (staff.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-card p-8 text-center text-ink-muted">
        Add staff members first to manage their schedules.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {staff.map(s => (
          <button key={s.id} onClick={() => { setSelectedStaffId(s.id); setSaveError('') }}
            className={`px-4 py-2 rounded-control text-sm font-medium transition ${selectedStaffId === s.id ? 'bg-accent text-on-accent' : 'bg-surface border border-border text-ink-secondary hover:text-ink'}`}>
            {s.name}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <svg className="animate-spin w-5 h-5 text-accent-ink" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/>
          </svg>
        </div>
      ) : (
        <>
          <div className="bg-surface border border-border rounded-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <h3 className="font-semibold text-sm">Weekly schedule — {selectedStaffObj?.name}</h3>
              <div className="flex items-center gap-2">
                {savedMsg && <span className="text-success text-xs">✓ Saved</span>}
                <button onClick={handleSave} disabled={saving}
                  className="bg-accent text-on-accent text-xs font-bold px-3 py-1.5 rounded-control hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed">
                  {saving ? 'Saving...' : 'Save schedule'}
                </button>
              </div>
            </div>

            {/* BUG-08 FIX: show validation error */}
            {saveError && (
              <div className="mx-4 mt-3 text-danger text-xs bg-danger-soft border border-danger/30 rounded-control px-3 py-2">
                ⚠ {saveError}
              </div>
            )}

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left px-4 py-2 text-ink-muted text-xs font-medium w-28">Day</th>
                    <th className="text-left px-4 py-2 text-ink-muted text-xs font-medium">Status</th>
                    <th className="text-left px-4 py-2 text-ink-muted text-xs font-medium">Work start</th>
                    <th className="text-left px-4 py-2 text-ink-muted text-xs font-medium">Work end</th>
                    <th className="text-left px-4 py-2 text-ink-muted text-xs font-medium">Break start</th>
                    <th className="text-left px-4 py-2 text-ink-muted text-xs font-medium">Break end</th>
                  </tr>
                </thead>
                <tbody>
                  {schedule.map(day => (
                    <tr key={day.day_of_week} className={`border-b border-border ${day.is_day_off ? 'opacity-40' : ''}`}>
                      <td className="px-4 py-2.5 font-medium text-ink-secondary">{DAYS_FULL[day.day_of_week]}</td>
                      <td className="px-4 py-2.5">
                        <button onClick={() => updateDay(day.day_of_week, 'is_day_off', !day.is_day_off)}
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full border transition ${day.is_day_off
                            ? 'bg-danger-soft border-danger/30 text-danger hover:bg-danger-soft'
                            : 'bg-success-soft border-success/30 text-success hover:bg-success-soft'}`}>
                          {day.is_day_off ? 'Day off' : 'Working'}
                        </button>
                      </td>
                      {(['work_start', 'work_end', 'break_start', 'break_end'] as const).map(field => (
                        <td key={field} className="px-4 py-2.5">
                          <select value={day[field] as string} onChange={e => updateDay(day.day_of_week, field, e.target.value)}
                            disabled={day.is_day_off}
                            className={inputCls() + ' disabled:opacity-30 disabled:cursor-not-allowed'}>
                            <option value="">—</option>
                            {TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-border">
              {schedule.map(day => (
                <div key={day.day_of_week} className={`px-4 py-3 ${day.is_day_off ? 'opacity-40' : ''}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-ink text-sm">{DAYS_FULL[day.day_of_week]}</span>
                    <button onClick={() => updateDay(day.day_of_week, 'is_day_off', !day.is_day_off)}
                      className={`text-xs font-semibold px-2.5 py-1 rounded-full border transition ${day.is_day_off
                        ? 'bg-danger-soft border-danger/30 text-danger'
                        : 'bg-success-soft border-success/30 text-success'}`}>
                      {day.is_day_off ? 'Day off' : 'Working'}
                    </button>
                  </div>
                  {!day.is_day_off && (
                    <div className="grid grid-cols-2 gap-2">
                      {([['work_start', 'Start'], ['work_end', 'End'], ['break_start', 'Break start'], ['break_end', 'Break end']] as const).map(([field, label]) => (
                        <div key={field}>
                          <p className="text-ink-muted text-[10px] mb-1">{label}</p>
                          <select value={day[field] as string} onChange={e => updateDay(day.day_of_week, field, e.target.value)}
                            className={inputCls() + ' w-full'}>
                            <option value="">—</option>
                            {TIME_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              <div className="px-4 py-3">
                <button onClick={handleSave} disabled={saving}
                  className="w-full bg-accent text-on-accent text-sm font-bold py-2.5 rounded-control hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed">
                  {saving ? 'Saving...' : 'Save schedule'}
                </button>
              </div>
            </div>
          </div>

          {/* Vacation blocks */}
          <div className="bg-surface border border-border rounded-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border">
              <h3 className="font-semibold text-sm">Vacation & time off — {selectedStaffObj?.name}</h3>
              <p className="text-ink-muted text-xs mt-0.5">Block specific date ranges. Clients cannot book during these periods.</p>
            </div>

            <div className="px-4 py-4 border-b border-border space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="text-ink-muted text-xs mb-1 block">From</label>
                  <input type="date" value={vacFrom} onChange={e => { setVacFrom(e.target.value); setVacError('') }}
                    min={new Date().toISOString().split('T')[0]}
                    className={inputCls() + ' w-full'} />
                </div>
                <div>
                  <label className="text-ink-muted text-xs mb-1 block">To</label>
                  {/* BUG-10 FIX: min keeps UI safe but server also validates */}
                  <input type="date" value={vacTo} onChange={e => { setVacTo(e.target.value); setVacError('') }}
                    min={vacFrom || new Date().toISOString().split('T')[0]}
                    className={inputCls() + ' w-full'} />
                </div>
                <div>
                  <label className="text-ink-muted text-xs mb-1 block">Note (optional)</label>
                  <input type="text" value={vacNote} onChange={e => setVacNote(e.target.value)}
                    placeholder="e.g. Vacation"
                    className={inputCls() + ' w-full'} />
                </div>
                <button onClick={handleAddVacation} disabled={!vacFrom || !vacTo || vacSaving}
                  className="bg-accent text-on-accent text-xs font-bold px-4 py-2 rounded-control hover:bg-accent-hover transition disabled:opacity-40 h-[30px] self-end">
                  {vacSaving ? 'Adding...' : '+ Add block'}
                </button>
              </div>
              {/* BUG-10 FIX: show date validation error */}
              {vacError && (
                <p className="text-danger text-xs bg-danger-soft border border-danger/30 rounded-control px-3 py-2">
                  ⚠ {vacError}
                </p>
              )}
            </div>

            {vacations.length === 0 ? (
              <div className="px-4 py-6 text-center text-ink-muted text-sm">No vacation blocks yet.</div>
            ) : (
              <div className="divide-y divide-border">
                {vacations.map(v => (
                  <div key={v.id} className="flex items-center justify-between px-4 py-3 gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-warning flex-none" />
                      <div>
                        <p className="text-ink text-sm font-medium">
                          {v.date_from === v.date_to
                            ? new Date(v.date_from + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'long' })
                            : `${new Date(v.date_from + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'short' })} — ${new Date(v.date_to + 'T00:00:00').toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                        </p>
                        {v.note && <p className="text-ink-muted text-xs">{v.note}</p>}
                      </div>
                    </div>
                    <button onClick={() => handleDeleteVacation(v.id)}
                      className="text-ink-muted hover:text-danger transition p-1">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
