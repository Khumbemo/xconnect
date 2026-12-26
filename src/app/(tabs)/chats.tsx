import { router, useScrollToTop } from 'expo-router';
import { useRef } from 'react';
import { FlatList, type FlatListInstance, View } from 'react-native';

import { useTabBarSpace } from '@/components/TabBar';
import { Icon, type IconName, PersonRow, Press, Sheet, Status, Txt } from '@/components/ui';
import { useChats } from '@/lib/chats';
import { ago } from '@/lib/format';
import { useLook } from '@/lib/look';

export default function Chats() {
  const { chats, error } = useChats();
  const { color, t } = useLook();
  const space = useTabBarSpace();
  const list = useRef<FlatListInstance>(null);
  useScrollToTop(list);
  return (
    <Sheet>
      <FlatList
        ref={list}
        contentContainerStyle={{ paddingBottom: space }}
        data={chats}
        ListHeaderComponent={
          <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}>
            <Shortcut icon="people" title={t('New group')} onPress={() => router.push('/new-group')} />
            <Shortcut icon="calendar" title={t('Hidden calendar')} onPress={() => router.push('/calendar')} />
          </View>
        }
        keyExtractor={(chat) => chat.id}
        renderItem={({ item }) => (
          <PersonRow
            person={{ full_name: item.title, avatar_path: item.avatar_path }}
            detail={item.last_body ? `${item.last_mine ? `${t('You')}: ` : ''}${item.last_body}` : t('No messages yet')}
            strong={item.unread > 0}
            onPress={() => router.push(`/chat/${item.id}`)}>
            {!!item.last_body && (
              <View style={{ alignItems: 'flex-end', gap: 8, height: 40 }}>
                <Txt size="small" tone={color.muted}>
                  {ago(item.last_at)}
                </Txt>
                {item.unread > 0 && (
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.brandText }} />
                )}
              </View>
            )}
          </PersonRow>
        )}
        ListEmptyComponent={
          <Status
            loading={!chats}
            error={error}
            title={t('No chats yet')}
            hint={t('Open a friend and tap Message, or start a group.')}
          />
        }
      />
    </Sheet>
  );
}

function Shortcut({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  const { color } = useLook();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: color.tint,
      }}>
      <Icon name={icon} size={21} color={color.brandText} />
      <Txt weight="semibold" tone={color.brandText} style={{ flexShrink: 1, fontSize: 14.5 }}>
        {title}
      </Txt>
    </Press>
  );
}
