import { Tabs, useRouter } from 'expo-router'
import { ScrollView, Text } from 'react-native'
import { useSalon } from '@/lib/salon-context'
import { tabPressGuard } from '@/lib/unsaved'
import { color, font, space } from '@/lib/theme'
import { Button, Card } from '@/lib/ui'
import { CalendarIcon, OverviewIcon, ServicesIcon, SettingsIcon, StaffIcon } from '@/components/icons'

// The tab bar mirrors the web dashboard's tabs: Overview · Calendar · Staff · Services · Settings.
export default function TabsLayout() {
  const { salon } = useSalon()
  if (salon === null) return <NoSalon />
  return (
    <Tabs screenListeners={({ navigation, route }) => ({ tabPress: (e) => tabPressGuard(route.name, e, () => navigation.navigate(route.name)) })} screenOptions={{
      headerTintColor: color.ink, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false,
      sceneStyle: { backgroundColor: color.bg },
      tabBarActiveTintColor: color.ink, tabBarInactiveTintColor: color.inkMuted,
      tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.border },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Overview', headerTitle: salon?.name ?? 'Overview', tabBarIcon: ({ color: c }) => <OverviewIcon color={c} /> }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar', tabBarIcon: ({ color: c }) => <CalendarIcon color={c} /> }} />
      <Tabs.Screen name="staff" options={{ title: 'Staff', tabBarIcon: ({ color: c }) => <StaffIcon color={c} /> }} />
      <Tabs.Screen name="services" options={{ title: 'Services', tabBarIcon: ({ color: c }) => <ServicesIcon color={c} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color: c }) => <SettingsIcon color={c} /> }} />
    </Tabs>
  )
}

// Signed in, but no salon yet: create one here, or pick up the one made on the web.
function NoSalon() {
  const router = useRouter()
  const { reload } = useSalon()
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space(4), gap: space(4), backgroundColor: color.bg }}>
      <Card style={{ gap: space(3) }}>
        <Text style={[font.h2, { color: color.ink }]}>Set up your salon</Text>
        <Text style={[font.body, { color: color.inkSecondary }]}>Name, link and hours take two minutes. Then add your services and barbers.</Text>
        <Button title="Create your salon" onPress={() => router.push('/setup')} />
        <Button title="I created it on the web" tone="quiet" onPress={() => reload()} />
        <Button title="Account" tone="quiet" onPress={() => router.push('/account')} />
      </Card>
    </ScrollView>
  )
}
