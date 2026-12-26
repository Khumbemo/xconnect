import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack, type StackNavigationOptions } from 'expo-router/js-stack';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useWindowDimensions, View } from 'react-native';

import { Banner } from '@/components/Banner';
import { TopBar } from '@/components/Frame';
import { Opening } from '@/components/Opening';
import { LookProvider, useLook } from '@/lib/look';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ fade: false });

export default function RootLayout() {
  const [fontsReady] = useFonts({ Figtree_400Regular, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold });
  return (
    <SessionProvider>
      <LookProvider>
        <Screens fontsReady={fontsReady} />
      </LookProvider>
    </SessionProvider>
  );
}

function Screens({ fontsReady }: { fontsReady: boolean }) {
  const session = useSession();
  const { color, t } = useLook();
  const { width, height } = useWindowDimensions();
  const ready = fontsReady && session !== undefined;
  if (!ready) return null;

  // Every screen goes back with a swipe from its left edge. The ones that are only
  // read go back with a swipe from anywhere. Forms don't, so that nobody loses
  // what they typed, and neither do screens with something to drag sideways.
  const read = (title: string): StackNavigationOptions => ({ title, gestureResponseDistance: width });

  return (
    <Opening>
      <StatusBar style={color.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          gestureEnabled: true,
          cardStyle: { flex: 1, backgroundColor: color.surface },
        }}
        // Only screens with a title get a bar. The others fill the whole screen.
        screenLayout={({ children, options }) => (
          <View style={{ flex: 1, backgroundColor: color.surface }}>
            {options.title !== undefined && (
              <TopBar
                back
                title={
                  typeof options.headerTitle === 'function' ? options.headerTitle({ children: '' }) : options.title
                }
                right={options.headerRight?.({ canGoBack: true })}
              />
            )}
            <View style={{ flex: 1 }}>{children}</View>
          </View>
        )}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="alerts" options={read(t('Notifications'))} />
          <Stack.Screen name="settings" options={{ title: t('Settings') }} />
          <Stack.Screen name="admin" options={{ title: t('Admin') }} />
          <Stack.Screen name="edit-profile" options={{ title: t('Edit profile') }} />
          <Stack.Screen name="new-post" options={{ title: t('New post') }} />
          <Stack.Screen name="new-group" options={{ title: t('New group') }} />
          <Stack.Screen name="calendar" options={read(t('Hidden calendar'))} />
          <Stack.Screen name="new-celebration" options={{ title: t('Add a celebration') }} />
          <Stack.Screen name="plan/[id]" options={read(t('Plan'))} />
          <Stack.Screen name="edit-plan" options={{ title: '' }} />
          <Stack.Screen name="pick-place" options={{ title: t('Pick the place') }} />
          <Stack.Screen name="ask-pickup" options={{ title: t('Pick me up') }} />
          <Stack.Screen name="directions" />
          <Stack.Screen name="share-location" options={{ title: t('Share my location') }} />
          <Stack.Screen name="post/[id]" options={read(t('Post'))} />
          <Stack.Screen name="person/[id]" options={read('')} />
          <Stack.Screen name="chat/[id]" options={read('')} />
          <Stack.Screen
            name="story/[author]"
            options={{ animation: 'slide_from_bottom', gestureResponseDistance: height, gestureVelocityImpact: 1 }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
      </Stack>
      {session && <Banner />}
    </Opening>
  );
}
