'use client'
import { SEG_TRACK, seg } from '@/components/ui'
import { AiLookPanel } from '@/components/AiLookPanel'
import { toAmPm } from '@/lib/time'
import { useEffect, useState, useCallback, useRef } from 'react'
import { readParam, writeParams, isYmd, isId } from '@/lib/url-state'
import { createClient } from '@/lib/supabase'
import { STATUS_STYLE, ACTION_STYLE, STAFF_COLORS } from '@/components/status'

interface Booking {
  id: string; client_name: string; client_phone: string; client_email: string | null
  service_name: string; master_id: string; date: string; time_slot: string
  start_time: string; price_cents: number; status: string
}
interface CalendarBlock {
  id: string; org_id: string; staff_id: string | null
  start_time: string; end_time: string; reason: string
}
interface Staff { id: string; name: string; role: string }
interface Props { orgId: string; orgTimezone: string; staff: Staff[]; orgWorkStart?: string; orgWorkEnd?: string; refreshKey?: number }
interface DragState { bookingId: string; originDate: string; originTime: string; originMasterId: string }
interface DropTarget { date: string; time: string; masterId: string }
interface RescheduleConfirm { booking: Booking; newDate: string; newTime: string; newMasterId: string }

const STATUS_LABEL: Record<string, string> = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' }
const STATUS_CONFIG: Record<string, { label: string; badge: string; cardBg: string; cardBorder: string; cardText: string }> = Object.fromEntries(
  Object.entries(STATUS_STYLE).map(([k, v]) => [k, { label: STATUS_LABEL[k], badge: v.chip, cardBg: v.cardBg, cardBorder: v.cardBorder, cardText: v.cardText }])
)
const STATUS_ACTIONS: Record<string, { action: string; label: string; style: string }[]> = {
  pending:   [{ action:'confirmed',label:'Confirm',style:ACTION_STYLE.confirmed},{ action:'cancelled',label:'Cancel',style:ACTION_STYLE.cancelled}],
  confirmed: [{ action:'completed',label:'Complete',style:ACTION_STYLE.completed},{ action:'no_show',label:'No-show',style:ACTION_STYLE.no_show},{ action:'cancelled',label:'Cancel',style:ACTION_STYLE.cancelled}],
  completed: [], cancelled: [], no_show: [],
}
function getStaffColor(i: number) { return STAFF_COLORS[i % STAFF_COLORS.length] }

function startOfWeek(date: Date): Date { const d=new Date(date); d.setDate(d.getDate()-d.getDay()); d.setHours(0,0,0,0); return d }
function addDays(date: Date, n: number): Date { const d=new Date(date); d.setDate(d.getDate()+n); return d }
function isSameDay(a: Date, b: Date) { return a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate() }
function toDateStr(d: Date) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
function formatDate(d: Date) { return d.toLocaleDateString('en-US',{day:'numeric',month:'short'}) }
function formatDateFull(d: Date) { return d.toLocaleDateString('en-US',{weekday:'long',day:'numeric',month:'long',year:'numeric'}) }

function buildHours(workStart?: string, workEnd?: string): number[] {
  const s = workStart ? parseInt(workStart.split(':')[0]) : 9
  const e = workEnd   ? parseInt(workEnd.split(':')[0])   : 19
  return Array.from({ length: Math.max(e - s + 1, 1) }, (_, i) => i + s)
}

function isHourBlocked(dateStr: string, hour: number, staffId: string | null, blocks: CalendarBlock[]): CalendarBlock | null {
  const slotStart = new Date(`${dateStr}T${String(hour).padStart(2,'0')}:00:00`).getTime()
  const slotEnd = slotStart + 60 * 60 * 1000
  return blocks.find(b => {
    const bs = new Date(b.start_time).getTime()
    const be = new Date(b.end_time).getTime()
    return bs < slotEnd && be > slotStart && (b.staff_id === null || b.staff_id === staffId)
  }) || null
}

function BlockOverlay({ block }: { block: CalendarBlock }) {
  return (
    <div className="absolute inset-0 bg-danger-soft border border-danger/30 rounded-control flex items-center justify-center pointer-events-none z-0">
      <div className="flex items-center gap-1 px-1">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="var(--nb-danger)" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
        <p className="text-danger text-[9px] font-medium truncate">{block.reason}</p>
      </div>
    </div>
  )
}

function RescheduleModal({ confirm, staffList, onConfirm, onCancel, saving }: {
  confirm: RescheduleConfirm; staffList: Staff[]; onConfirm:()=>void; onCancel:()=>void; saving:boolean
}) {
  const ns=staffList.find(s=>s.id===confirm.newMasterId); const os=staffList.find(s=>s.id===confirm.booking.master_id)
  useEffect(()=>{ const fn=(e:KeyboardEvent)=>{if(e.key==='Escape')onCancel()}; window.addEventListener('keydown',fn); return()=>window.removeEventListener('keydown',fn) },[onCancel])
  const ch={date:confirm.newDate!==confirm.booking.date,time:confirm.newTime!==confirm.booking.time_slot,master:confirm.newMasterId!==confirm.booking.master_id}
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-scrim" onClick={onCancel}/>
      <div className="relative bg-surface-raised rounded-dialog w-full max-w-sm p-6 shadow-dialog">
        <h2 className="font-bold text-ink text-lg mb-1">Reschedule booking?</h2>
        <p className="text-ink-secondary text-sm mb-4">{confirm.booking.client_name} — {confirm.booking.service_name}</p>
        <div className="bg-surface rounded-card p-4 space-y-3 mb-5 text-sm">
          <div className="flex items-start gap-3"><span className="text-ink-muted w-12 flex-none text-xs pt-0.5">Date</span><div className="flex items-center gap-2 flex-wrap"><span className={ch.date?'line-through text-ink-muted':'text-ink'}>{new Date(confirm.booking.date+'T00:00:00').toLocaleDateString('en-US',{day:'numeric',month:'short'})}</span>{ch.date&&<><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--nb-accent-ink)" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg><span className="text-accent-ink font-semibold">{new Date(confirm.newDate+'T00:00:00').toLocaleDateString('en-US',{day:'numeric',month:'short'})}</span></>}</div></div>
          <div className="flex items-start gap-3"><span className="text-ink-muted w-12 flex-none text-xs pt-0.5">Time</span><div className="flex items-center gap-2"><span className={ch.time?'line-through text-ink-muted':'text-ink'}>{toAmPm(confirm.booking.time_slot)}</span>{ch.time&&<><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--nb-accent-ink)" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg><span className="text-accent-ink font-semibold">{toAmPm(confirm.newTime)}</span></>}</div></div>
          {ch.master&&<div className="flex items-start gap-3"><span className="text-ink-muted w-12 flex-none text-xs pt-0.5">Master</span><div className="flex items-center gap-2"><span className="line-through text-ink-muted">{os?.name}</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--nb-accent-ink)" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg><span className="text-accent-ink font-semibold">{ns?.name}</span></div></div>}
        </div>
        <p className="text-ink-muted text-xs mb-4">Client will be notified of the change.</p>
        <div className="flex gap-2">
          <button onClick={onConfirm} disabled={saving} className="flex-1 bg-accent text-on-accent font-bold py-2.5 rounded-card hover:bg-accent-hover transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed text-sm">{saving?<span className="flex items-center justify-center gap-2"><svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/></svg>Saving...</span>:'Confirm'}</button>
          <button onClick={onCancel} disabled={saving} className="flex-1 border border-border-control text-ink-secondary py-2.5 rounded-card hover:border-ink-muted hover:text-ink transition text-sm">Cancel</button>
        </div>
      </div>
    </div>
  )
}

function BookingModal({ booking, staffList, staffColorMap, onClose, onStatusChange }: {
  booking: Booking; staffList: Staff[]; staffColorMap: Map<string,typeof STAFF_COLORS[0]>
  onClose:()=>void; onStatusChange:(id:string,status:string)=>Promise<void>
}) {
  const sm=staffList.find(s=>s.id===booking.master_id); const color=staffColorMap.get(booking.master_id)||STAFF_COLORS[0]
  const statusCfg=STATUS_CONFIG[booking.status]??STATUS_CONFIG.confirmed; const actions=STATUS_ACTIONS[booking.status]??[]
  const [updating,setUpdating]=useState<string|null>(null)
  useEffect(()=>{ const fn=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose()}; window.addEventListener('keydown',fn); return()=>window.removeEventListener('keydown',fn) },[onClose])
  async function handleAction(ns:string){setUpdating(ns);await onStatusChange(booking.id,ns);setUpdating(null);onClose()}
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-scrim" onClick={onClose}/>
      <div className="relative bg-surface-raised rounded-t-dialog sm:rounded-dialog w-full sm:max-w-md p-6 shadow-dialog">
        <div className="absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 bg-border-control rounded-full sm:hidden"/>
        <div className="flex items-start justify-between mb-5 mt-2 sm:mt-0">
          <div><h2 className="font-bold text-ink text-lg">{booking.client_name}</h2><a href={`tel:${booking.client_phone}`} className="text-ink-secondary text-sm hover:text-ink transition">{booking.client_phone}</a></div>
          <button onClick={onClose} className="text-ink-muted hover:text-ink transition p-1 min-h-[44px] min-w-[44px] flex items-center justify-center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>
        <div className="space-y-2.5 mb-5">
          <div className="flex items-center gap-3"><div className={`w-8 h-8 rounded-control flex items-center justify-center flex-none ${color.bg} border ${color.border}`}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={color.text}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></div><div><p className="text-ink-muted text-xs">Master</p><p className={`text-sm font-medium ${color.text}`}>{sm?.name??'—'}</p></div></div>
          <div className="flex items-center gap-3"><div className="w-8 h-8 rounded-control flex items-center justify-center flex-none bg-surface border border-border"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-ink-secondary"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></div><div><p className="text-ink-muted text-xs">Date & time</p><p className="text-ink text-sm font-medium">{new Date(booking.date+'T00:00:00').toLocaleDateString('en-US',{weekday:'short',day:'numeric',month:'short'})} at {toAmPm(booking.time_slot)}</p></div></div>
          <div className="flex items-center gap-3"><div className="w-8 h-8 rounded-control flex items-center justify-center flex-none bg-surface border border-border"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-ink-secondary"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></div><div><p className="text-ink-muted text-xs">Price</p><p className="text-accent-ink text-sm font-bold">${(booking.price_cents/100).toFixed(0)}</p></div></div>
          <div className="flex items-center gap-3"><div className="w-8 h-8 rounded-control flex items-center justify-center flex-none bg-surface border border-border"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-ink-secondary"><path d="M14.5 10c-.83 0-1.5-.67-1.5-1.5v-5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5v5c0 .83-.67 1.5-1.5 1.5z"/><path d="M20.5 10H19V8.5c0-.83.67-1.5 1.5-1.5s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z"/><path d="M9.5 14c.83 0 1.5.67 1.5 1.5v5c0 .83-.67 1.5-1.5 1.5S8 21.33 8 20.5v-5c0-.83.67-1.5 1.5-1.5z"/><path d="M3.5 14H5v1.5c0 .83-.67 1.5-1.5 1.5S2 16.33 2 15.5 2.67 14 3.5 14z"/><path d="M14 14.5c0-.83.67-1.5 1.5-1.5h5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-5c-.83 0-1.5-.67-1.5-1.5z"/><path d="M15.5 19H14v1.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5-.67-1.5-1.5-1.5z"/><path d="M10 9.5C10 8.67 9.33 8 8.5 8h-5C2.67 8 2 8.67 2 9.5S2.67 11 3.5 11h5c.83 0 1.5-.67 1.5-1.5z"/><path d="M8.5 5H10V3.5C10 2.67 9.33 2 8.5 2S7 2.67 7 3.5 7.67 5 8.5 5z"/></svg></div><div><p className="text-ink-muted text-xs">Service</p><p className="text-ink text-sm font-medium">{booking.service_name}</p></div></div>
        </div>
        <div className="mb-4"><AiLookPanel bookingId={booking.id} /></div>
        <div className="flex items-center justify-between mb-4"><span className={`text-xs font-semibold px-3 py-1.5 rounded-full border capitalize ${statusCfg.badge}`}>{statusCfg.label}</span>{booking.client_email&&<a href={`mailto:${booking.client_email}`} className="text-ink-muted hover:text-ink text-xs transition truncate max-w-[180px]">{booking.client_email}</a>}</div>
        {actions.length>0&&<div className="flex gap-2 flex-wrap border-t border-border pt-4">{actions.map(({action,label,style})=><button key={action} onClick={()=>handleAction(action)} disabled={!!updating} className={`flex-1 text-sm font-semibold py-2 rounded-card border transition disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed ${style}`}>{updating===action?<span className="flex items-center justify-center gap-1.5"><svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/></svg>{label}...</span>:label}</button>)}</div>}
      </div>
    </div>
  )
}

function BookingCard({ booking, staffColor, onDragStart, onBookingClick, isDragging }: {
  booking:Booking; staffColor:typeof STAFF_COLORS[0]
  onDragStart:(b:Booking)=>void; onBookingClick:(b:Booking)=>void; isDragging:boolean
}) {
  const isCancelled = booking.status === 'cancelled'
  const statusCfg=STATUS_CONFIG[booking.status]; const useStatus=booking.status!=='confirmed'&&booking.status!=='pending'
  const bg=useStatus?statusCfg.cardBg:staffColor.bg; const border=useStatus?statusCfg.cardBorder:staffColor.border; const text=useStatus?statusCfg.cardText:staffColor.text
  return (
    <div
      draggable={!isCancelled}
      onDragStart={isCancelled?undefined:e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('bookingId',booking.id);onDragStart(booking)}}
      onClick={()=>onBookingClick(booking)} role="button" tabIndex={0}
      className={`relative z-10 w-full text-left rounded-control px-1.5 py-1 mb-0.5 border-l-2 transition select-none ${bg} ${border} ${isCancelled?'opacity-40 cursor-default line-through':isDragging?'opacity-40 scale-95 cursor-grab':'cursor-grab active:cursor-grabbing hover:brightness-125'}`}>
      <p className={`text-xs font-semibold truncate ${text}`}>{booking.client_name}</p>
      <div className="flex items-center gap-1">
        <p className="text-ink-muted text-[10px] truncate flex-1">{booking.service_name}</p>
        {useStatus&&<span className={`text-[9px] font-bold px-1 py-0.5 rounded-control ${statusCfg.badge}`}>{booking.status==='no_show'?'NS':statusCfg.label.slice(0,4).toUpperCase()}</span>}
      </div>
    </div>
  )
}

function DropCell({ date, time, masterId, children, onDrop, isOver, isToday, block }: {
  date:string; time:string; masterId:string; children:React.ReactNode
  onDrop:(t:DropTarget)=>void; isOver:boolean; isToday:boolean; block:CalendarBlock|null
}) {
  const [hover,setHover]=useState(false)
  return (
    <div className={`border-t border-border px-0.5 pt-0.5 relative min-h-[56px] transition-colors ${isToday?'bg-surface-hover':''} ${hover&&isOver&&!block?'bg-accent-soft':''}`}
      onDragOver={e=>{if(block)return;e.preventDefault();e.dataTransfer.dropEffect='move';setHover(true)}}
      onDragLeave={()=>setHover(false)}
      onDrop={e=>{if(block)return;e.preventDefault();setHover(false);onDrop({date,time,masterId})}}>
      {block && <BlockOverlay block={block} />}
      {hover&&isOver&&!block&&<div className="absolute inset-0 border-2 border-dashed border-border-control rounded-control pointer-events-none"/>}
      {children}
    </div>
  )
}

function WeekView({ weekStart, bookings, blocks, staffColorMap, staff, onBookingClick, dragState, onDragStart, onDrop, hours }: {
  weekStart:Date; bookings:Booking[]; blocks:CalendarBlock[]
  staffColorMap:Map<string,typeof STAFF_COLORS[0]>; staff:Staff[]
  onBookingClick:(b:Booking)=>void; dragState:DragState|null
  onDragStart:(b:Booking)=>void; onDrop:(t:DropTarget)=>void; hours:number[]
}) {
  const days=Array.from({length:7},(_,i)=>addDays(weekStart,i)); const today=new Date()
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-border mb-1">
          <div/>
          {days.map(d=>{const it=isSameDay(d,today);return(
            <div key={d.toISOString()} className="text-center pb-2 px-1">
              <p className="text-ink-muted text-xs uppercase tracking-wide">{d.toLocaleDateString('en-US',{weekday:'short'})}</p>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center mx-auto mt-1 text-sm font-bold ${it?'bg-accent text-on-accent':'text-ink-secondary'}`}>{d.getDate()}</div>
            </div>
          )})}
        </div>
        <div>
          {hours.map(hour=>{
            const label = toAmPm(`${String(hour).padStart(2,'0')}:00`)
            return (
              <div key={hour} className="grid grid-cols-[56px_repeat(7,1fr)]">
                <div className="text-ink-muted text-[10px] pr-2 pt-0.5 text-right select-none leading-tight">{label}</div>
                {days.map(d=>{
                  const dateStr=toDateStr(d); const timeStr=`${String(hour).padStart(2,'0')}:00`
                  const cell=bookings.filter(b=>b.date===dateStr&&parseInt(b.time_slot.split(':')[0])===hour)
                  const blk=isHourBlocked(dateStr, hour, dragState?.originMasterId||null, blocks)
                  return(
                    <DropCell key={d.toISOString()} date={dateStr} time={timeStr} masterId={dragState?.originMasterId||(staff[0]?.id??'')} onDrop={onDrop} isOver={!!dragState} isToday={isSameDay(d,today)} block={blk}>
                      {cell.map(b=><BookingCard key={b.id} booking={b} staffColor={staffColorMap.get(b.master_id)||STAFF_COLORS[0]} onDragStart={onDragStart} onBookingClick={onBookingClick} isDragging={dragState?.bookingId===b.id}/>)}
                    </DropCell>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function DayView({ date, bookings, blocks, staffColorMap, staff, onBookingClick, dragState, onDragStart, onDrop, hours }: {
  date:Date; bookings:Booking[]; blocks:CalendarBlock[]
  staffColorMap:Map<string,typeof STAFF_COLORS[0]>; staff:Staff[]
  onBookingClick:(b:Booking)=>void; dragState:DragState|null
  onDragStart:(b:Booking)=>void; onDrop:(t:DropTarget)=>void; hours:number[]
}) {
  const dateStr=toDateStr(date); const dayBookings=bookings.filter(b=>b.date===dateStr)
  return (
    <div>
      <div className="mb-3 text-ink-secondary text-sm font-medium">{formatDateFull(date)}</div>
      {hours.map(hour=>{
        const timeStr=`${String(hour).padStart(2,'0')}:00`
        const slotBookings=dayBookings.filter(b=>parseInt(b.time_slot.split(':')[0])===hour)
        const blk=isHourBlocked(dateStr, hour, null, blocks)
        return(
          <DropCell key={hour} date={dateStr} time={timeStr} masterId={dragState?.originMasterId||(staff[0]?.id??'')} onDrop={onDrop} isOver={!!dragState} isToday={false} block={blk}>
            <div className="flex gap-3 min-h-[52px]">
              <div className="w-14 text-ink-muted text-[10px] pt-1 text-right flex-none select-none leading-tight">{toAmPm(timeStr)}</div>
              <div className="flex-1 py-0.5 space-y-1">
                {slotBookings.map(b=>{
                  const sc=staffColorMap.get(b.master_id)||STAFF_COLORS[0]; const s=STATUS_CONFIG[b.status]; const us=b.status!=='confirmed'&&b.status!=='pending'
                  const bg=us?s?.cardBg:sc.bg; const border=us?s?.cardBorder:sc.border; const text=us?s?.cardText:sc.text
                  const isCancelled = b.status === 'cancelled'
                  return(
                    <div key={b.id}
                      draggable={!isCancelled}
                      onDragStart={isCancelled?undefined:e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('bookingId',b.id);onDragStart(b)}}
                      onClick={()=>onBookingClick(b)} role="button" tabIndex={0}
                      className={`relative z-10 w-full text-left rounded-control px-3 py-2 border-l-2 select-none transition ${bg} ${border} ${isCancelled?'opacity-40 cursor-default':dragState?.bookingId===b.id?'opacity-40 scale-95 cursor-grab':'cursor-grab active:cursor-grabbing hover:brightness-125'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0"><p className={`text-sm font-semibold truncate ${text}`}>{b.client_name}</p><p className="text-ink-secondary text-xs">{b.service_name} · {toAmPm(b.time_slot)}</p></div>
                        <div className="flex items-center gap-1.5 flex-none">{us&&s&&<span className={`text-xs font-semibold px-2 py-0.5 rounded-full border capitalize ${s.badge}`}>{s.label}</span>}<span className="text-ink-muted text-xs">${(b.price_cents/100).toFixed(0)}</span></div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </DropCell>
        )
      })}
      {dayBookings.length===0&&<div className="text-center py-12 text-ink-muted text-sm">No bookings</div>}
    </div>
  )
}

export default function BookingCalendar({ orgId, orgTimezone, staff, orgWorkStart, orgWorkEnd, refreshKey = 0 }: Props) {
  const [view, setView] = useState<'week'|'day'>('week')
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [bookings, setBookings] = useState<Booking[]>([])
  const [blocks, setBlocks] = useState<CalendarBlock[]>([])
  const [loading, setLoading] = useState(true)
  const [filterStaff, setFilterStaff] = useState('all')
  const [selectedBooking, setSelectedBooking] = useState<Booking|null>(null)
  const [dragState, setDragState] = useState<DragState|null>(null)
  const [rescheduleConfirm, setRescheduleConfirm] = useState<RescheduleConfirm|null>(null)
  const [saving, setSaving] = useState(false)
  const [showCancelled, setShowCancelled] = useState(false)
  const supabase = createClient()

  const hours = buildHours(orgWorkStart, orgWorkEnd)
  const staffColorMap = new Map(staff.map((s,i) => [s.id, getStaffColor(i)]))
  const weekStart = startOfWeek(currentDate)
  const rangeStart = view==='week' ? weekStart : new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate())
  const rangeEnd = view==='week' ? addDays(weekStart,7) : addDays(rangeStart,1)

  const fetchBookings = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    const start = rangeStart.toISOString().split('T')[0]
    const end = rangeEnd.toISOString().split('T')[0]
    let q = supabase.from('bookings').select('*').eq('org_id',orgId).gte('date',start).lt('date',end).order('date').order('time_slot')
    if (filterStaff !== 'all') q = q.eq('master_id', filterStaff)
    const [{ data: bData }, { data: blkData }] = await Promise.all([
      q,
      supabase.from('calendar_blocks').select('*').eq('org_id', orgId)
        .gte('end_time', rangeStart.toISOString())
        .lte('start_time', rangeEnd.toISOString()),
    ])
    setBookings(bData || [])
    setBlocks(blkData || [])
    setLoading(false)
  }, [orgId, filterStaff, rangeStart.toISOString(), rangeEnd.toISOString()])

  useEffect(() => { fetchBookings() }, [fetchBookings])

  // State in the URL: ?view=day&date=YYYY-MM-DD&barber=<id>&booking=<id>. Read once, then mirrored.
  const urlReady = useRef(false)
  useEffect(() => {
    const v = readParam('view'), d = readParam('date'), b = readParam('barber'), bk = readParam('booking')
    /* eslint-disable react-hooks/set-state-in-effect */
    if (v === 'day' || v === 'week') setView(v)
    if (isYmd(d)) { const [y, m, dd] = d.split('-').map(Number); setCurrentDate(new Date(y, m - 1, dd)) }
    if (isId(b) && staff.some(s => s.id === b)) setFilterStaff(b)
    /* eslint-enable react-hooks/set-state-in-effect */
    // An open booking from a link: load it directly (RLS: only this owner's bookings), else drop it.
    if (isId(bk)) {
      void supabase.from('bookings').select('*').eq('id', bk).eq('org_id', orgId).maybeSingle().then(({ data }) => {
        if (!data) { writeParams({ booking: null }); return }
        setSelectedBooking(data as Booking)
        if (!isYmd(d)) { const [y, m, dd] = String(data.date).split('-').map(Number); setCurrentDate(new Date(y, m - 1, dd)) }
      })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!urlReady.current) { urlReady.current = true; return } // first pass: let the restore above land
    const ymd = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`
    const isTodayDate = currentDate.toDateString() === new Date().toDateString()
    writeParams({ view: view === 'week' ? null : view, date: isTodayDate ? null : ymd, barber: filterStaff === 'all' ? null : filterStaff, booking: selectedBooking?.id ?? null })
  }, [view, currentDate, filterStaff, selectedBooking])
  // Live dashboard: reload quietly when bookings change elsewhere (keeps the open view and selection).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (refreshKey) void fetchBookings(true) }, [refreshKey]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleStatusChange(bookingId: string, newStatus: string) {
    setBookings(prev => prev.map(b => b.id===bookingId ? {...b, status:newStatus} : b))
    setSelectedBooking(prev => prev?.id===bookingId ? {...prev, status:newStatus} : prev)
    const { error } = await supabase.from('bookings').update({ status:newStatus }).eq('id',bookingId)
    if (error) { console.error('Status update failed:', error); fetchBookings() }
  }

  function handleDragStart(b: Booking) {
    setDragState({ bookingId:b.id, originDate:b.date, originTime:b.time_slot, originMasterId:b.master_id })
  }

  function handleDrop(target: DropTarget) {
    if (!dragState) return
    const b = bookings.find(x => x.id===dragState.bookingId)
    if (!b) { setDragState(null); return }
    if (target.date===b.date && target.time===b.time_slot) { setDragState(null); return }
    setRescheduleConfirm({ booking:b, newDate:target.date, newTime:target.time, newMasterId:target.masterId })
    setDragState(null)
  }

  async function handleConfirmReschedule() {
    if (!rescheduleConfirm) return
    setSaving(true)
    const { booking:b, newDate, newTime, newMasterId } = rescheduleConfirm
    const [h,m] = newTime.split(':').map(Number)
    const newStart = new Date(`${newDate}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00`)
    const newReminderAt = new Date(newStart.getTime() - 2*60*60*1000)
    setBookings(prev => prev.map(x => x.id===b.id ? {...x, date:newDate, time_slot:newTime, master_id:newMasterId, start_time:newStart.toISOString()} : x))
    try {
      const { error } = await supabase.from('bookings').update({ date:newDate, time_slot:newTime, master_id:newMasterId, start_time:newStart.toISOString(), reminder_at:newReminderAt.toISOString(), reminder_sent:false }).eq('id',b.id)
      if (error) throw error
      const sm = staff.find(s => s.id===newMasterId)
      fetch('/api/email/reschedule',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({booking_id:b.id,org_id:orgId,client_name:b.client_name,client_phone:b.client_phone,client_email:b.client_email,master_name:sm?.name??'',service_name:b.service_name,old_date:b.date,old_time:b.time_slot,new_date:newDate,new_time:newTime})}).catch(()=>{})
      fetch('/api/sms/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'reschedule',booking_id:b.id,old_date:b.date,old_time:b.time_slot})}).catch(()=>{})
    } catch(err) { console.error('Reschedule failed:', err); fetchBookings() }
    setSaving(false); setRescheduleConfirm(null)
  }

  const displayedBookings = showCancelled ? bookings : bookings.filter(b => b.status !== 'cancelled')
  const cancelledCount = bookings.filter(b => b.status === 'cancelled').length

  const headerLabel = view==='week' ? `${formatDate(weekStart)} — ${formatDate(addDays(weekStart,6))}` : formatDate(currentDate)
  const isToday = view==='day' && isSameDay(currentDate, new Date())
  const isCurrentWeek = view==='week' && isSameDay(weekStart, startOfWeek(new Date()))

  return (
    <div className="space-y-4" onDragEnd={() => setDragState(null)}>
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button onClick={() => setCurrentDate(new Date())} disabled={isToday||isCurrentWeek}
            className="h-9 text-[13px] font-medium px-3 rounded-slot border border-border-control bg-surface text-ink hover:bg-surface-hover transition-colors disabled:bg-surface-muted disabled:text-ink-muted disabled:border-border disabled:cursor-default">Today</button>
          <div className="flex h-9 items-center border border-border-control rounded-slot overflow-hidden bg-surface">
            <button onClick={() => setCurrentDate(d => addDays(d, view==='week'?-7:-1))} className="px-3 py-1.5 text-ink-secondary hover:text-ink hover:bg-surface-hover transition min-h-[32px]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
            </button>
            <span className="px-2 sm:px-3 py-1.5 text-ink text-sm font-medium border-x border-border whitespace-nowrap">{headerLabel}</span>
            <button onClick={() => setCurrentDate(d => addDays(d, view==='week'?7:1))} className="px-3 py-1.5 text-ink-secondary hover:text-ink hover:bg-surface-hover transition min-h-[32px]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {staff.length > 1 && (
            <select value={filterStaff} onChange={e => setFilterStaff(e.target.value)}
              className="h-9 bg-surface border border-border-control rounded-control px-3 text-sm text-ink hover:border-ink-secondary transition-colors">
              <option value="all">All staff</option>
              {staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <div className={SEG_TRACK}>
            {(['week','day'] as const).map(v => (
              <button key={v} onClick={() => setView(v)} aria-pressed={view===v}
                className={seg(view===v)}>
                {v==='week'?'Week':'Day'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {staff.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {staff.map((s,i) => {
            const color = getStaffColor(i)
            return (
              <button key={s.id} onClick={() => setFilterStaff(filterStaff===s.id?'all':s.id)}
                className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition ${filterStaff===s.id||filterStaff==='all'?`${color.bg} ${color.border} ${color.text}`:'border-border text-ink-muted'}`}>
                <span className="w-2 h-2 rounded-full" style={{background:color.dot}}/>{s.name}
              </button>
            )
          })}
          <div className="w-px bg-surface mx-1"/>
          {(['pending','completed','cancelled','no_show'] as const).map(s => (
            <span key={s} className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${STATUS_CONFIG[s].badge}`}>{STATUS_CONFIG[s].label}</span>
          ))}
          {blocks.length > 0 && (
            <span className="flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border bg-danger-soft border-danger/30 text-danger">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
              Blocked
            </span>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        {bookings.length > 0 && <p className="text-ink-muted text-xs">Drag to reschedule · Click to view & update status</p>}
        {cancelledCount > 0 && (
          <button onClick={() => setShowCancelled(v => !v)}
            className={`ml-auto flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border transition ${showCancelled ? 'bg-danger-soft border-danger text-danger' : 'border-border text-ink-muted hover:text-ink-secondary'}`}>
            <span className={`w-2 h-2 rounded-full ${showCancelled ? 'bg-danger' : 'bg-border-control'}`} />
            {showCancelled ? `Hide cancelled (${cancelledCount})` : `Show cancelled (${cancelledCount})`}
          </button>
        )}
      </div>

      <div className="bg-surface border border-border rounded-card p-4 relative min-h-[400px]">
        {loading && <div className="absolute inset-0 flex items-center justify-center bg-surface/60 rounded-card z-10"><svg className="animate-spin w-5 h-5 text-accent-ink" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeDasharray="30 70"/></svg></div>}
        {view==='week' && <WeekView weekStart={weekStart} bookings={displayedBookings} blocks={blocks} staffColorMap={staffColorMap} staff={staff} onBookingClick={setSelectedBooking} dragState={dragState} onDragStart={handleDragStart} onDrop={handleDrop} hours={hours}/>}
        {view==='day' && <DayView date={currentDate} bookings={displayedBookings} blocks={blocks} staffColorMap={staffColorMap} staff={staff} onBookingClick={setSelectedBooking} dragState={dragState} onDragStart={handleDragStart} onDrop={handleDrop} hours={hours}/>}
      </div>

      {orgTimezone && <p className="text-ink-muted text-xs text-right">Timezone: {orgTimezone}</p>}
      {selectedBooking && !rescheduleConfirm && <BookingModal booking={selectedBooking} staffList={staff} staffColorMap={staffColorMap} onClose={() => setSelectedBooking(null)} onStatusChange={handleStatusChange}/>}
      {rescheduleConfirm && <RescheduleModal confirm={rescheduleConfirm} staffList={staff} onConfirm={handleConfirmReschedule} onCancel={() => { setRescheduleConfirm(null); setDragState(null) }} saving={saving}/>}
    </div>
  )
}
