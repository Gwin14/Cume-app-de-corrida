import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { Button, Divider, Group, Icon, ListRow, Txt } from '@/components/ui';
import { useActivities } from '@/store/activities';
import { GEAR_KIND_ICON, useGear } from '@/store/gear';
import { space, useColors } from '@/theme';
import { t } from '@/i18n';

/** Choose the gear used in one activity. */
export default function GearPick() {
  const c = useColors();
  const { activity } = useLocalSearchParams<{ activity: string }>();
  const a = useActivities((s) => s.items.find((x) => x.id === activity));
  const gear = useGear((s) => s.items);
  if (!a) return null;
  const sel = a.gearIds ?? [];
  const list = gear.filter((g) => !g.retired || sel.includes(g.id));

  const toggle = (id: string) => {
    const kind = gear.find((g) => g.id === id)?.kind;
    const next = sel.includes(id)
      ? sel.filter((x) => x !== id)
      : // one pair of shoes / one watch per activity
        [...sel.filter((x) => kind === 'other' || gear.find((g) => g.id === x)?.kind !== kind), id];
    useActivities.getState().update(a.id, { gearIds: next });
  };

  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.l, paddingBottom: 40 }}>
      <Txt variant="title2">{t('gearPick.title')}</Txt>
      {list.length ? (
        <Group>
          {list.map((g, i) => (
            <View key={g.id}>
              {i ? <Divider inset={58} /> : null}
              <ListRow
                icon={GEAR_KIND_ICON[g.kind]}
                title={g.name}
                onPress={() => toggle(g.id)}
                right={sel.includes(g.id) ? <Icon name="checkCircle" size={22} color={c.accent} /> : <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: c.tertiaryLabel }} />}
              />
            </View>
          ))}
        </Group>
      ) : (
        <Txt tone="secondary">{t('gearPick.empty')}</Txt>
      )}
      <Button
        label={t('gearPick.manage')}
        variant="secondary"
        onPress={() => {
          router.back();
          router.push('/gear');
        }}
      />
    </ScrollView>
  );
}
