import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, type TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarHeight } from '@/components/Frame';
import { Avatar, Button, Field, Heading, Sheet, Status, Txt } from '@/components/ui';
import { type Details, loadDetails, noDetails } from '@/lib/details';
import { useLook } from '@/lib/look';
import { pickPhoto, uploadPhoto } from '@/lib/photos';
import { useMyProfile } from '@/lib/profile';
import { attempt } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

/** '25/12' to a day in the year 2000, which has a 29 February. */
function readBirthday(text: string) {
  if (!text) return null;
  const [day, month] = text.split('/').map(Number);
  const date = new Date(Date.UTC(2000, month - 1, day));
  if (!month || date.getUTCMonth() !== month - 1) throw new Error('Write your birthday as day and month, like 25/12.');
  return date.toISOString().slice(0, 10);
}

export default function EditProfile() {
  const me = useMyId();
  const { color, t } = useLook();
  const { bottom } = useSafeAreaInsets();
  const barHeight = useBarHeight();
  const { profile, error, reload } = useMyProfile();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [details, setDetails] = useState<Details>();
  const [birthday, setBirthday] = useState('');
  const [problem, setProblem] = useState<string>();

  const loaded = profile?.id;
  useEffect(() => {
    if (!profile) return;
    setName(profile.full_name);
    setBio(profile.bio);
    loadDetails(me).then(
      (d) => {
        setDetails(d);
        setBirthday(d.birthday ? d.birthday.split('-').slice(1).reverse().join('/') : '');
      },
      (e) => setProblem(e.message),
    );
    // Only when it first arrives: a new photo must not undo what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  if (!profile || !details) {
    return (
      <Sheet>
        <Status loading error={error ?? problem} title="" />
      </Sheet>
    );
  }
  const save = (changes: Partial<Profile>) => must(supabase.from('profiles').update(changes).eq('id', me));
  const field = (key: Exclude<keyof Details, 'birthday'>, rest?: TextInputProps) => ({
    value: details[key],
    onChangeText: (value: string) => setDetails({ ...details, [key]: value }),
    maxLength: 60,
    ...rest,
  });
  const phone: TextInputProps = { keyboardType: 'phone-pad', maxLength: 20 };

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={barHeight} style={{ flex: 1 }}>
      <Sheet>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 16 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Change profile photo')}
            style={{ alignItems: 'center', gap: 10, paddingVertical: 16 }}
            onPress={() =>
              attempt(async () => {
                const photo = await pickPhoto('library');
                if (!photo) return;
                await save({ avatar_path: await uploadPhoto(`avatars/${me}`, photo) });
                await reload();
              })
            }>
            <Avatar name={profile.full_name} path={profile.avatar_path} size={96} />
            <Txt weight="semibold" tone={color.brandText}>
              {t('Change profile photo')}
            </Txt>
          </Pressable>
          <View style={styles.group}>
            <Field label={t('Name')} value={name} onChangeText={setName} maxLength={60} />
            <Field label={t('About you')} value={bio} onChangeText={setBio} maxLength={200} multiline />
          </View>

          <Txt size="small" tone={color.muted} style={{ paddingHorizontal: 16, paddingTop: 20 }}>
            {t('Only your friends can see what you fill in below. Leave anything empty and it isn’t shown.')}
          </Txt>
          <Heading>{t('Work and study')}</Heading>
          <View style={styles.group}>
            <Field label={t('Designation')} placeholder={t('Teacher, nurse, student')} {...field('designation')} />
            <Field label={t('Where you work or study')} {...field('workplace')} />
            <Field label={t('Education')} {...field('education', { maxLength: 80 })} />
          </View>

          <Heading>{t('Personal')}</Heading>
          <View style={styles.group}>
            <Field
              label={t('Birthday (day and month)')}
              placeholder="25/12"
              keyboardType="number-pad"
              value={birthday}
              onChangeText={(text) => {
                const digits = text.replace(/\D/g, '').slice(0, 4);
                setBirthday(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits);
              }}
            />
            <Field label={t('Lives in')} {...field('lives_in')} />
            <Field label={t('From')} {...field('hometown')} />
            <Field label={t('Phone')} {...field('phone', phone)} />
          </View>

          <Heading>{t('For emergencies')}</Heading>
          <View style={styles.group}>
            <View style={{ gap: 6 }}>
              <Txt size="small" tone={color.muted}>
                {t('Blood group')}
              </Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {bloodGroups.map((group) => {
                  const chosen = details.blood_group === group;
                  return (
                    <Button
                      key={group}
                      title={group}
                      look={chosen ? 'primary' : 'quiet'}
                      style={{ width: '22.5%', flexGrow: 1 }}
                      // Tapping it again clears it.
                      onPress={() => setDetails({ ...details, blood_group: chosen ? '' : group })}
                    />
                  );
                })}
              </View>
            </View>
            <Field label={t('Who to call')} {...field('emergency_name')} />
            <Field label={t('Their phone')} {...field('emergency_phone', phone)} />
          </View>
        </ScrollView>
        <Button
          title={t('Save changes')}
          disabled={!name.trim()}
          style={{ margin: 16, marginTop: 8, marginBottom: Math.max(bottom, 16) }}
          onPress={() =>
            attempt(async () => {
              const filled = Object.fromEntries(
                Object.entries({ ...noDetails, ...details }).map(([key, value]) => [key, value?.trim() ?? null]),
              );
              const row = { user_id: me, ...filled, birthday: readBirthday(birthday) };
              await must(supabase.from('profile_details').upsert(row));
              await save({ full_name: name.trim(), bio: bio.trim() });
              router.back();
            })
          }
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = { group: { paddingHorizontal: 16, paddingTop: 8, gap: 14 } };
