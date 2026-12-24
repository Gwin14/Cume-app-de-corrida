import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { Button, Chip, PressableScale, Txt } from '@/components/ui';
import { CATALOG, getLandmark } from '@/data/landmarks';
import { canCreateExpedition, summitIncluded } from '@/domain/access';
import { distLabel, meters } from '@/domain/format';
import { isVertical } from '@/domain/journey';
import { nearFirst } from '@/domain/region';
import { t } from '@/i18n';
import { errorMessage, createExpedition } from '@/services/expeditions';
import { showPaywall } from '@/services/pro';
import { useHasPro } from '@/store/pro';
import { SCALE_M_PER_KM, scaleLabel, useProfile, type Scale } from '@/store/profile';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

const DAYS = [7, 14, 30, 60, 90];
const SCALES: Scale[] = ['light', 'standard', 'epic'];

export default function NewExpedition() {
  const { landmark } = useLocalSearchParams<{ landmark?: string }>();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const units = useProfile((s) => s.units);
  const myScale = useProfile((s) => s.scale);
  const [name, setName] = useState('');
  const pro = useHasPro();
  const [lid, setLid] = useState(getLandmark(landmark)?.id ?? (pro ? 'everest' : 'kilimanjaro'));
  const [days, setDays] = useState(30);
  const [scale, setScale] = useState<Scale>(myScale);
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => nearFirst(CATALOG), []);
  const l = getLandmark(lid)!;
  const perKm = SCALE_M_PER_KM[scale];
  // movement the whole group needs, to make the choice tangible
  const groupKm = isVertical(l) ? l.total / perKm : l.total / 1000;

  const create = async () => {
    if (!canCreateExpedition() || !summitIncluded(lid)) {
      showPaywall('expedition');
      return;
    }
    setBusy(true);
    try {
      const code = await createExpedition({ name: name.trim() || t('expeditions.defaultName', { landmark: l.name }), landmarkId: lid, days, metersPerKm: perKm });
      router.replace(`/expeditions/${code}?created=1`);
    } catch (e) {
      toast({ icon: 'info', tone: 'neutral', title: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const input = { height: 48, borderRadius: radius.tile, borderCurve: 'continuous' as const, backgroundColor: c.tertiaryFill, paddingHorizontal: space.m, color: c.label, fontSize: 17 };

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <View style={{ paddingTop: space.l, paddingHorizontal: space.l, paddingBottom: space.s, flexDirection: 'row', alignItems: 'center' }}>
        <PressableScale onPress={() => router.back()} accessibilityLabel={t('common.close')} hitSlop={10} style={{ paddingVertical: 6 }}>
          <Txt variant="body" tone="accent">
            {t('common.close')}
          </Txt>
        </PressableScale>
        <Txt variant="headline" style={{ flex: 1 }} align="center">
          {t('expeditions.newTitle')}
        </Txt>
        <View style={{ width: 52 }} />
      </View>
      <ScrollView keyboardDismissMode="on-drag" contentContainerStyle={{ padding: space.l, gap: space.l, paddingBottom: insets.bottom + space.xl }}>
        <View style={{ gap: space.s }}>
          <Txt variant="label" tone="tertiary">
            {t('expeditions.nameLabel')}
          </Txt>
          <TextInput value={name} onChangeText={setName} placeholder={t('expeditions.defaultName', { landmark: l.name })} placeholderTextColor={c.tertiaryLabel} maxLength={40} style={input} />
        </View>

        <View style={{ gap: space.s }}>
          <Txt variant="label" tone="tertiary">
            {t('expeditions.summitLabel')}
          </Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.m }}>
            {list.map((x) => {
              const open = summitIncluded(x.id, pro);
              return (
                <LandmarkTile
                  key={x.id}
                  landmark={x}
                  width={124}
                  height={164}
                  selected={x.id === lid}
                  locked={!open}
                  caption={meters(x.total, units)}
                  onPress={() => (open ? setLid(x.id) : showPaywall('summit', x.id))}
                />
              );
            })}
          </ScrollView>
        </View>

        <View style={{ gap: space.s }}>
          <Txt variant="label" tone="tertiary">
            {t('expeditions.deadlineLabel')}
          </Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {DAYS.map((d) => (
              <Chip key={d} label={t('common.days', { count: d })} selected={d === days} onPress={() => setDays(d)} />
            ))}
          </View>
        </View>

        {isVertical(l) ? (
          <View style={{ gap: space.s }}>
            <Txt variant="label" tone="tertiary">
              {t('expeditions.scaleLabel')}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {SCALES.map((s) => (
                <Chip key={s} label={scaleLabel(s)} selected={s === scale} onPress={() => setScale(s)} />
              ))}
            </View>
          </View>
        ) : null}

        <Txt variant="footnote" tone="secondary" style={{ paddingHorizontal: space.xs }}>
          {t('expeditions.summaryLine', { landmark: l.name, dist: distLabel(groupKm * 1000, units, 0), days })}
        </Txt>

        <Button label={t('expeditions.createAndInvite')} icon="people" haptic="medium" loading={busy} onPress={create} />
        <Txt variant="footnote" tone="tertiary" align="center">
          {t('expeditions.privacy')}
        </Txt>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
