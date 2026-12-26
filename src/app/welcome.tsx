import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguagePicker } from '@/components/LanguagePicker';
import { nameUnder, useOpening } from '@/components/Opening';
import { Button, Field, Txt } from '@/components/ui';
import { XMark } from '@/components/XMark';
import { useLook } from '@/lib/look';
import { attempt, say } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';
import { white } from '@/lib/theme';
import { t } from '@/lib/words';

const LOGO = 84;

/** An email address, or a phone number. Ten digits are taken as an Indian number. */
function readLogin(text: string) {
  if (text.includes('@')) return { email: text.trim() };
  const digits = text.replace(/[\s().-]/g, '').replace(/^00/, '+');
  if (/^\+\d{8,15}$/.test(digits)) return { phone: digits };
  const [, local] = digits.match(/^(?:91|0)?(\d{10})$/) ?? [];
  if (!local) throw new Error(t('Enter an email address or a phone number.'));
  return { phone: `+91${local}` };
}

export default function Welcome() {
  const { color } = useLook();
  const { top, bottom } = useSafeAreaInsets();
  const { leave, landing, done } = useOpening();
  const [joining, setJoining] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');

  const signIn = () => must(supabase.auth.signInWithPassword({ ...readLogin(login), password }));

  const join = async () => {
    const handle = username.trim().toLowerCase();
    if (!name.trim()) throw new Error(t('Enter your name.'));
    if (!/^[a-z0-9_]{3,20}$/.test(handle)) {
      throw new Error(t('Usernames are 3 to 20 letters, numbers or underscores.'));
    }
    if (password.length < 8) throw new Error(t('Use a password of at least 8 characters.'));
    if (!(await must(supabase.rpc('joining_open')))) {
      throw new Error(t('New people can’t join right now. Ask the friend who runs XConnect.'));
    }
    if (!(await must(supabase.rpc('username_free', { name: handle })))) {
      throw new Error(t('@{name} is taken. Try another username.', { name: handle }));
    }
    const { session } = await must(
      supabase.auth.signUp({
        ...readLogin(login),
        password,
        options: { data: { username: handle, full_name: name.trim() } },
      }),
    );
    if (!session) {
      say(t('Check your email'), t('Open the link we sent you, then come back and sign in.'));
      setJoining(false);
    }
  };

  // At the start of the app the form comes up from below while the logo takes its place.
  const { height } = useWindowDimensions();
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - leave.value) * height }] }));
  const shown = useAnimatedStyle(() => ({ opacity: Math.max(0, leave.value * 12 - 11) }));

  return (
    <View style={{ flex: 1, backgroundColor: color.bar }}>
      <StatusBar style={color.dark ? 'light' : 'dark'} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          bounces={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: top + 8 }}
          keyboardShouldPersistTaps="handled">
          <Animated.View style={shown}>
            <LanguagePicker inline />
          </Animated.View>
          <View style={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <View ref={landing} style={{ width: LOGO, height: LOGO, opacity: done ? 1 : 0 }}>
              <XMark size={LOGO} tones={color.logo} />
            </View>
            <Txt accessibilityRole="header" allowFontScaling={false} style={[nameUnder(LOGO), !done && { opacity: 0 }]}>
              XConnect
            </Txt>
            <Animated.View style={shown}>
              <Txt style={{ textAlign: 'center', maxWidth: 260, paddingTop: 6 }}>
                {t('Share your day. Find your friends. Go pick them up.')}
              </Txt>
            </Animated.View>
          </View>
          <Animated.View
            style={[
              {
                gap: 12,
                padding: 24,
                paddingBottom: Math.max(bottom, 12) + 12,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                backgroundColor: color.surface,
              },
              rise,
            ]}>
            {joining && (
              <>
                <Field label={t('Your name')} value={name} onChangeText={setName} maxLength={60} autoComplete="name" />
                <Field
                  label={t('Username')}
                  value={username}
                  onChangeText={setUsername}
                  maxLength={20}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username-new"
                />
              </>
            )}
            <Field
              label={t('Email or phone number')}
              value={login}
              onChangeText={setLogin}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="username"
            />
            <Field
              label={t('Password')}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={joining ? 'new-password' : 'current-password'}
            />
            <Button
              title={joining ? t('Create account') : t('Sign in')}
              style={{ marginTop: 6 }}
              onPress={() => attempt(joining ? join : signIn)}
            />
            <Button
              title={joining ? t('I already have an account') : t('Create an account')}
              look="quiet"
              onPress={() => setJoining(!joining)}
            />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
