// The web's "Manage booking" page (src/app/b/[token]/ManageClient.tsx) drawn in React Native: the booking card,
// Reschedule / Cancel booking, the cancel confirm card, the new-time picker with its confirm box, and the
// "changes are closed" card. The screens give the data and the two actions (token API or the client API).
import { useMemo, useState, type ReactNode } from 'react'
import { Linking, Text, View } from 'react-native'
import { BackButton, DangerButton, DateStrip, OVERLINE, PrimaryButton, TimeGrid } from '@core/booking-flow'
import { closedLines, manageOverline, serviceLine, type ManageView } from '@shared/manage-view'
import { amPm, displayPhone, longDate, nextDays, telHref, todayIn } from '@/lib/format'
import { color, radius } from '@/lib/theme'

type Mode = 'view' | 'confirm-cancel' | 'pick' | 'confirm-move'

const card = { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.card }

export function ManageBooking({ view, busy, onCancel, onMove, banner, footer, onReveal }: {
  view: ManageView
  busy: boolean
  /** Resolve true when it worked (the screen shows the banner and the fresh booking). */
  onCancel: () => Promise<boolean>
  /** Resolve 'taken' when the slot went meanwhile: the picker stays open on that day. */
  onMove: (date: string, time: string) => Promise<boolean | 'taken'>
  banner?: ReactNode
  footer?: ReactNode
  /** The confirm box opens under the time grid, below the fold on a phone: the screen scrolls to it. */
  onReveal?: () => void
}) {
  const [mode, setMode] = useState<Mode>('view')
  const [day, setDay] = useState<string>(view.date)
  const [time, setTime] = useState<string | null>(null)
  const [round, setRound] = useState(0) // reloads the times after a taken slot
  const today = todayIn(view.tz || 'America/New_York')
  const days = useMemo(() => nextDays(14, today), [today])
  const cancelled = view.status === 'cancelled'
  const phone = view.salon.phone
  const closed = closedLines(view)

  async function move() {
    if (!time) return
    const r = await onMove(day, time)
    if (r === true) { setMode('view'); setTime(null) }
    else if (r === 'taken') { setTime(null); setMode('pick'); setRound((n) => n + 1) }
  }

  return (
    <View>
      {banner}
      <View style={[card, { padding: 20 }]} accessibilityLabel={`${manageOverline(view)}: ${longDate(view.date)}, ${amPm(view.time)}`}>
        <Text style={OVERLINE}>{manageOverline(view)}</Text>
        <Text style={{ marginTop: 4, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.22, color: color.ink, ...(cancelled ? { textDecorationLine: 'line-through' as const, textDecorationColor: color.inkMuted } : {}) }}>
          {longDate(view.date)}, {amPm(view.time)}
        </Text>
        {!!view.client_first_name && view.active && <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 4 }}>Hi {view.client_first_name}, here is your appointment.</Text>}
        <View style={{ marginTop: 20 }}>
          <Row k="Service" v={serviceLine(view)} first />
          {!!view.barber && <Row k="Barber" v={view.barber} />}
          <Row k="Duration" v={`${view.duration_min} min`} />
          {!!view.salon.address && <Row k="Where" v={view.salon.address} />}
        </View>
      </View>

      {view.active && view.can_change && mode === 'view' && (
        <View style={{ marginTop: 16, gap: 12 }}>
          <PrimaryButton title="Reschedule" onPress={() => setMode('pick')} />
          <BackButton title="Cancel booking" onPress={() => setMode('confirm-cancel')} />
        </View>
      )}

      {view.active && !view.can_change && (
        <View style={[card, { marginTop: 16, padding: 20 }]}>
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', color: color.ink }}>{closed.title}</Text>
          {!!closed.sub && <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 4 }}>{closed.sub}</Text>}
          <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 4 }}>{closed.contact}</Text>
          {!!phone && <View style={{ marginTop: 16 }}><BackButton title={`Call ${displayPhone(phone)}`} onPress={() => void Linking.openURL(telHref(phone))} /></View>}
        </View>
      )}

      {mode === 'confirm-cancel' && (
        <View style={[card, { marginTop: 16, padding: 20 }]} accessibilityRole="alert">
          <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '600', color: color.ink }}>Cancel this booking?</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 4 }}>The time will be offered to other clients. This can’t be undone.</Text>
          <View style={{ marginTop: 16, gap: 12 }}>
            <DangerButton title={busy ? 'Cancelling…' : 'Yes, cancel'} busy={busy} onPress={async () => { if (await onCancel()) setMode('view') }} />
            <BackButton title="Keep booking" onPress={() => setMode('view')} />
          </View>
        </View>
      )}

      {(mode === 'pick' || mode === 'confirm-move') && (
        <View style={[card, { marginTop: 16, paddingVertical: 20, overflow: 'hidden' }]}>
          <View style={{ paddingHorizontal: 20 }}>
            <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '600', color: color.ink }}>Pick a new time</Text>
            <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 4 }}>Same service{view.barber ? ` with ${view.barber}` : ''}.</Text>
          </View>
          {/* DateStrip runs 16 pt past its box on each side: this box gives it the card's width */}
          <View style={{ marginTop: 16, paddingHorizontal: 16 }}>
            <DateStrip days={days} value={day} today={today} onChange={(d) => { setDay(d); setTime(null); setMode('pick') }} />
          </View>
          <View style={{ paddingHorizontal: 20 }}>
            <TimeGrid key={round} orgId={view.org_id} staffId={view.master_id} date={day} duration={view.duration_min} value={time}
              onChange={(t) => { setTime(t); setMode('confirm-move'); setTimeout(() => onReveal?.(), 50) }} />
            {mode === 'confirm-move' && time && (
              <View style={{ marginTop: 16, borderRadius: radius.control, backgroundColor: color.surfaceMuted, padding: 16 }} accessibilityRole="alert">
                <Text style={{ fontSize: 14, lineHeight: 20, color: color.ink }}>
                  <Text style={{ color: color.inkMuted }}>Move to </Text><Text style={{ fontWeight: '700' }}>{longDate(day)}, {amPm(time)}</Text>?
                </Text>
                <View style={{ marginTop: 12, gap: 12 }}>
                  <PrimaryButton title={busy ? 'Saving…' : 'Confirm new time'} busy={busy} onPress={() => void move()} />
                  <BackButton title="Back" onPress={() => setMode('pick')} />
                </View>
              </View>
            )}
            {mode === 'pick' && <View style={{ marginTop: 20 }}><BackButton title="Keep current time" onPress={() => setMode('view')} /></View>}
          </View>
        </View>
      )}

      {footer}
    </View>
  )
}

/** The web's dl row: 96 pt label column, divider between rows. */
function Row({ k, v, first }: { k: string; v: string; first?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 16, paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: color.border }}>
      <Text style={{ width: 96, fontSize: 14, lineHeight: 20, color: color.inkMuted }}>{k}</Text>
      <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '500', color: color.ink }}>{v}</Text>
    </View>
  )
}

/** The web's banner above the card: done (success-soft) or an error (danger-soft). */
export function ManageBanner({ tone, text }: { tone: 'ok' | 'err'; text: string }) {
  return (
    <View accessibilityRole={tone === 'err' ? 'alert' : 'text'} accessibilityLiveRegion="polite"
      style={{ marginBottom: 16, borderRadius: radius.control, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: tone === 'ok' ? color.successSoft : color.dangerSoft }}>
      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', color: color.ink }}>{text}</Text>
    </View>
  )
}

/** The web's quiet card for a link that does not work (expired, too many attempts). */
export function ManageNotice({ title, text }: { title: string; text: string }) {
  return (
    <View style={[card, { padding: 24 }]}>
      <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: color.ink }}>{title}</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, color: color.inkMuted, marginTop: 4 }}>{text}</Text>
    </View>
  )
}
