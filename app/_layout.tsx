import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from 'react-native';
import { colors } from '../src/theme';

export default function Layout() {
  return <><StatusBar style="dark" /><Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.forest, tabBarInactiveTintColor: colors.muted, tabBarStyle: { height: 82, paddingTop: 10, borderTopColor: colors.line, backgroundColor: colors.white }, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>⌂</Text> }} />
    <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>◌</Text> }} />
    <Tabs.Screen name="actions" options={{ title: 'Actions', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>✓</Text> }} />
    <Tabs.Screen name="profile" options={{ title: 'My Vaani', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>◡</Text> }} />
  </Tabs></>;
}