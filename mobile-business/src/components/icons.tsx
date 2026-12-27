// Tab bar icons: Lucide outlines (ISC licence), the same set the web dashboard uses. 24 × 24, 2 pt stroke.
import type { ColorValue } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

type P = { color: ColorValue; size?: number }
const base = (size: number, color: ColorValue) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const })

export function OverviewIcon({ color, size = 24 }: P) {
  return (
    <Svg {...base(size, color)}>
      <Rect x={3} y={3} width={7} height={9} rx={1} /><Rect x={14} y={3} width={7} height={5} rx={1} />
      <Rect x={14} y={12} width={7} height={9} rx={1} /><Rect x={3} y={16} width={7} height={5} rx={1} />
    </Svg>
  )
}

export function CalendarIcon({ color, size = 24 }: P) {
  return (
    <Svg {...base(size, color)}>
      <Path d="M8 2v4" /><Path d="M16 2v4" /><Rect x={3} y={4} width={18} height={18} rx={2} /><Path d="M3 10h18" />
    </Svg>
  )
}

export function StaffIcon({ color, size = 24 }: P) {
  return (
    <Svg {...base(size, color)}>
      <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><Circle cx={9} cy={7} r={4} />
      <Path d="M22 21v-2a4 4 0 0 0-3-3.87" /><Path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </Svg>
  )
}

export function ServicesIcon({ color, size = 24 }: P) {
  return (
    <Svg {...base(size, color)}>
      <Circle cx={6} cy={6} r={3} /><Path d="M8.12 8.12 12 12" /><Path d="M20 4 8.12 15.88" />
      <Circle cx={6} cy={18} r={3} /><Path d="M14.8 14.8 20 20" />
    </Svg>
  )
}

export function SettingsIcon({ color, size = 24 }: P) {
  return (
    <Svg {...base(size, color)}>
      <Path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <Circle cx={12} cy={12} r={3} />
    </Svg>
  )
}

export function CloseIcon({ color, size = 24 }: P) {
  return (
    <Svg {...base(size, color)}>
      <Path d="M18 6 6 18" />
      <Path d="m6 6 12 12" />
    </Svg>
  )
}
