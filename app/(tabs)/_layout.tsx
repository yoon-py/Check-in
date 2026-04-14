import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router';
import { useAuth } from '@/lib/auth-context';

export default function TabLayout() {
  const { sessionToken, isLoading } = useAuth();

  if (!isLoading && !sessionToken) {
    return <Redirect href="/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { display: 'none' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
    </Tabs>
  );
}
