import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker'
import { useState } from 'react'
import { Platform, Pressable, Text, View } from 'react-native'
import { amPm } from '@/lib/format'
import { color, font, radius, space } from '@/lib/theme'

/** "HH:MM" ↔ a Date on 1 Jan 2000 (only hours and minutes matter; local time, no time zone maths). */
const toDate = (hm: string) => { const [h, m] = hm.split(':').map(Number); return new Date(2000, 0, 1, h || 0, m || 0) }
const toHm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`

/**
 * A labelled time ("Start 9:00 AM"). Tap opens the phone's own time picker: the wheel under the field on iOS,
 * the clock dialog on Android. 5-minute steps, so a saved 7:05 PM shows as it is.
 */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (hm: string) => void }) {
  const [open, setOpen] = useState(false)
  const text = amPm(value)

  function press() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({ value: toDate(value), mode: 'time', is24Hour: false, onChange: (e: DateTimePickerEvent, d?: Date) => { if (e.type === 'set' && d) onChange(toHm(d)) } })
    } else setOpen(!open)
  }

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
        <Text style={[font.body, { color: color.inkSecondary, flex: 1 }]}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${text}`} accessibilityHint="Opens the time picker" onPress={press}
          style={({ pressed }) => [{ minHeight: 44, minWidth: 120, paddingHorizontal: space(3), borderRadius: radius.control, borderWidth: 1, borderColor: open ? color.ink : color.borderControl, backgroundColor: open ? color.surfaceMuted : color.surface, alignItems: 'center', justifyContent: 'center' }, pressed && { backgroundColor: color.surfaceMuted }]}>
          <Text style={[font.body, font.num, { color: color.ink, fontWeight: '600' }]}>{text}</Text>
        </Pressable>
      </View>
      {open && Platform.OS === 'ios' && (
        <View>
          <DateTimePicker value={toDate(value)} mode="time" display="spinner" minuteInterval={5} themeVariant="light"
            onChange={(_e: DateTimePickerEvent, d?: Date) => { if (d) onChange(toHm(d)) }} />
          <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[font.body, { color: color.ink, fontWeight: '600' }]}>Done</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}
