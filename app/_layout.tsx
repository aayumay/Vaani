import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppTabBar } from '../src/components/AppTabBar';

export default function Layout() {
  return (
    <>
      <StatusBar style="dark" />
      <Tabs
        screenOptions={{
          headerShown: false,
          // Hide the default bar entirely — AppTabBar replaces it.
          tabBarStyle: { display: 'none' },
        }}
        tabBar={(props) => <AppTabBar />}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="chat" />
        <Tabs.Screen name="history" />
        <Tabs.Screen name="profile" />
        {/* The voice and discover/actions screens remain routable
            (via router.push) but are not primary tabs. */}
        <Tabs.Screen name="voice" options={{ href: null }} />
        <Tabs.Screen name="discover" options={{ href: null }} />
        <Tabs.Screen name="actions" options={{ href: null }} />
        <Tabs.Screen name="documents" options={{ href: null }} />
      </Tabs>
    </>
  );
}
