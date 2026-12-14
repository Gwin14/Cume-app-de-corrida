import DateTimePicker from '@react-native-community/datetimepicker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';

import { TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { Button, Chip, Divider, Group, ListRow, SegmentedControl, Toggle, Txt } from '@/components/ui';
import { distLabel } from '@/domain/format';
import type { ActivityType, Gear, GearKind } from '@/domain/types';
import { localeTag, t } from '@/i18n';
import { healthName } from '@/services/health';
import { useActivities } from '@/store/activities';
import { autoGear, gearKindLabel, useGear } from '@/store/gear';
import { useProfile } from '@/store/profile';
import { uid } from '@/store/storage';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

const KINDS: GearKind[] = ['shoes', 'watch', 'other'];
const TYPES: ActivityType[] = ['run', 'walk', 'hike', 'treadmill', 'stairs'];
const LIMITS_KM = [0, 500, 700, 900];

/** Add or edit a piece of gear. */
export default function GearEdit() {
  const c = useColors();
  const units = useProfile((s) => s.units);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useGear((s) => s.items.find((g) => g.id === id));
  const acts = useActivities((s) => s.items);
  const [kind, setKind] = useState<GearKind>(existing?.kind ?? 'shoes');
  const [name, setName] = useState(existing?.name ?? '');
  const [since, setSince] = useState(() => new Date(existing?.since ?? Date.now()));
  const [defaultFor, setDefaultFor] = useState<ActivityType[]>(existing?.defaultFor ?? []);
  const [device, setDevice] = useState(existing?.device);
  const [limitKm, setLimitKm] = useState(existing?.limitM ? existing.limitM / 1000 : kind === 'shoes' ? 700 : 0);
  const [retired, setRetired] = useState(!!existing?.retired);

  // devices Apple Health reported for imported workouts (watches, apps)
  const devices = useMemo(() => [...new Set(acts.map((a) => a.device).filter((d): d is string => !!d))], [acts]);

  const toggleType = (k: ActivityType) => setDefaultFor((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert(t('gear.nameIt'), t('gear.nameItMsg'));
      return;
    }
    const g: Gear = {
      id: existing?.id ?? uid(),
      kind,
      name: trimmed,
      since: since.getTime(),
      defaultFor,
      device: kind === 'watch' ? device : undefined,
      limitM: kind === 'shoes' && limitKm ? limitKm * 1000 : undefined,
      retired,
    };
    useGear.getState().upsert(g);
    // tag past activities it applies to (since its start date) that have no gear of this kind yet
    const gear = useGear.getState().items;
    const kindOf = new Map(gear.map((x) => [x.id, x.kind]));
    let tagged = 0;
    const { items, update } = useActivities.getState();
    for (const a of items) {
      if ((a.gearIds ?? []).includes(g.id)) continue;
      if (!autoGear(a, [g]).length) continue;
      if ((a.gearIds ?? []).some((x) => kindOf.get(x) === g.kind && g.kind !== 'other')) continue;
      update(a.id, { gearIds: [...(a.gearIds ?? []), g.id] });
      tagged++;
    }
    if (tagged) toast({ icon: 'checkCircle', title: t('gear.tagged', { name: g.name, count: tagged }) });
    router.back();
  };

  const remove = () =>
    Alert.alert(t('gear.deleteQ'), t('gear.deleteMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('gear.delete'),
        style: 'destructive',
        onPress: () => {
          const { items, update } = useActivities.getState();
          for (const a of items) if (a.gearIds?.includes(existing!.id)) update(a.id, { gearIds: a.gearIds.filter((x) => x !== existing!.id) });
          useGear.getState().remove(existing!.id);
          router.back();
        },
      },
    ]);

  const input = { flex: 1, textAlign: 'right' as const, color: c.label, fontSize: 17, paddingVertical: 4 };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" alwaysBounceVertical keyboardDismissMode="on-drag" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 60 }}>
      <Stack.Screen options={{ title: existing ? t('gear.edit') : t('gear.new') }} />
      <SegmentedControl
        values={KINDS.map(gearKindLabel)}
        selectedIndex={KINDS.indexOf(kind)}
        onChange={(e) => {
          const k = KINDS[e.nativeEvent.selectedSegmentIndex];
          setKind(k);
          if (k !== 'shoes') setLimitKm(0);
          else if (!limitKm) setLimitKm(700);
        }}
      />

      <Group>
        <ListRow
          title={t('gear.name')}
          right={<TextInput value={name} onChangeText={setName} placeholder={kind === 'watch' ? 'Apple Watch' : kind === 'shoes' ? 'Nike Pegasus 41' : t('gear.otherPh')} placeholderTextColor={c.tertiaryLabel} style={input} maxLength={40} returnKeyType="done" autoFocus={!existing} />}
        />
        <Divider inset={space.l} />
        <ListRow title={t('gear.since')} right={<DateTimePicker value={since} mode="date" display="compact" locale={localeTag()} maximumDate={new Date()} onChange={(_, d) => d && setSince(d)} themeVariant="dark" accentColor={c.accent} />} />
      </Group>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          {t('gear.defaultFor')}
        </Txt>
        <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, gap: space.m }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {TYPES.map((k) => (
              <Chip key={k} label={TYPE_LABEL[k]} icon={TYPE_ICON[k]} selected={defaultFor.includes(k)} onPress={() => toggleType(k)} />
            ))}
          </View>
          <Txt variant="footnote" tone="secondary">
            {kind === 'shoes' ? t('gear.defaultHintShoes') : kind === 'watch' ? t('gear.defaultHintWatch') : t('gear.defaultHintOther')}
          </Txt>
        </View>
      </View>

      {kind === 'watch' ? (
        <View style={{ gap: space.s }}>
          <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
            {t('gear.recognize', { app: healthName().toUpperCase() })}
          </Txt>
          <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, gap: space.m }}>
            {devices.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                {devices.map((d) => (
                  <Chip key={d} label={d} icon="watch" selected={device === d} onPress={() => setDevice(device === d ? undefined : d)} />
                ))}
              </View>
            ) : null}
            <Txt variant="footnote" tone="secondary">
              {devices.length
                ? t('gear.recognizeOn', { app: healthName() })
                : t('gear.recognizeOff', { app: healthName() })}
            </Txt>
          </View>
        </View>
      ) : null}

      {kind === 'shoes' ? (
        <View style={{ gap: space.s }}>
          <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
            {t('gear.warnAt')}
          </Txt>
          <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {LIMITS_KM.map((km) => (
              <Chip key={km} label={km ? distLabel(km * 1000, units, 0) : t('gear.noLimit')} selected={limitKm === km} onPress={() => setLimitKm(km)} />
            ))}
          </View>
        </View>
      ) : null}

      {existing ? (
        <Group>
          <ListRow title={t('gear.retired')} subtitle={t('gear.retiredSub')} right={<Toggle value={retired} onValueChange={setRetired} />} />
        </Group>
      ) : null}

      <Button label={t('common.save')} onPress={save} />
      {existing ? <Button label={t('gear.deleteGear')} variant="secondary" onPress={remove} /> : null}
    </ScrollView>
  );
}
