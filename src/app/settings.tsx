import DateTimePicker from '@react-native-community/datetimepicker';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Avatar } from '@/components/app/Avatar';
import { ProSettings } from '@/components/pro/ProSettings';
import { Chip, Divider, Group, Icon, ListRow, SegmentedControl, Toggle, Txt } from '@/components/ui';
import { altitude, distLabel, num, relativeDay } from '@/domain/format';
import { regionDisplayName } from '@/i18n/regions';
import { APP_ICONS, appIconSupported, currentAppIcon, setAppIcon, type AppIconId } from '@/services/appIcon';
import { editAvatar } from '@/services/avatar';
import { isExpoGo } from '@/services/env';
import { healthName, nativeHealthProvider } from '@/services/health';
import { liveActivitiesSupported } from '@/services/liveActivity';
import { widgetsSupported } from '@/services/widgets';
import { ensureNotificationPermission, rescheduleReminders } from '@/services/notifications';
import { syncHealth } from '@/services/sync';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useExpeditions } from '@/store/expeditions';
import { useGear } from '@/store/gear';
import { useJourney } from '@/store/journey';
import { deviceLang, deviceRegion, LANG_NAMES, t } from '@/i18n';
import { SCALE_M_PER_KM, scaleLabel, useProfile, type Scale } from '@/store/profile';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

const SCALES: Scale[] = ['light', 'standard', 'epic'];

export default function SettingsScreen() {
  const c = useColors();
  const p = useProfile();
  const native = nativeHealthProvider();
  const [syncing, setSyncing] = useState(false);
  const [appIcon, setAppIconState] = useState<AppIconId>(currentAppIcon);

  const chooseIcon = async (id: AppIconId) => {
    if (id === appIcon) return;
    if (!appIconSupported()) {
      toast({ icon: 'info', tone: 'neutral', title: t('settings.iconUnavailable'), message: t('settings.iconUnavailableMsg') });
      return;
    }
    if (await setAppIcon(id)) setAppIconState(id);
    else toast({ icon: 'info', tone: 'neutral', title: t('settings.iconFailed') });
  };

  const sw = (value: boolean, onChange: (v: boolean) => void, disabled?: boolean) => (
    <Toggle value={value} onValueChange={onChange} disabled={disabled} />
  );

  const setReminder = async (enabled: boolean) => {
    if (enabled && !(await ensureNotificationPermission())) {
      toast({ icon: 'bell', tone: 'neutral', title: t('settings.notifOff'), message: t('settings.notifOffMsg') });
      return;
    }
    p.set({ reminder: { ...p.reminder, enabled } });
    rescheduleReminders();
  };

  const syncNow = async () => {
    setSyncing(true);
    const r = await syncHealth({ interactive: true });
    setSyncing(false);
    if (r.error) toast({ icon: 'info', tone: 'neutral', title: r.error });
    else toast({ icon: 'sync', title: r.imported ? t('settings.newActivities', { count: r.imported }) : t('settings.allSynced'), href: r.imported ? `/run/summary/${r.ids[r.ids.length - 1]}?batch=1` : undefined });
  };

  const exportData = async () => {
    try {
      const data = {
        app: 'cume',
        version: 1,
        exportedAt: new Date().toISOString(),
        profile: { ...useProfile.getState(), set: undefined, reset: undefined },
        activities: useActivities.getState().items,
        journey: { ...useJourney.getState(), set: undefined, reset: undefined },
        game: { ...useGame.getState(), set: undefined, bump: undefined, reset: undefined },
      };
      const f = new File(Paths.cache, `cume-${Date.now()}.json`);
      f.create({ overwrite: true });
      f.write(JSON.stringify(data, null, 2));
      await Sharing.shareAsync(f.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: t('settings.exportTitle') });
    } catch {
      toast({ icon: 'info', tone: 'neutral', title: t('settings.exportFailed') });
    }
  };

  const eraseAll = () =>
    Alert.alert(t('settings.eraseTitle'), t('settings.eraseMsg'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.eraseConfirm'),
        style: 'destructive',
        onPress: () => {
          useActivities.getState().clear();
          useJourney.getState().reset();
          useGame.getState().reset();
          useExpeditions.getState().reset();
          useProfile.getState().reset();
        },
      },
    ]);

  const reminderTime = new Date();
  reminderTime.setHours(p.reminder.hour, p.reminder.minute, 0, 0);
  const gearCount = useGear((s) => s.items.filter((g) => !g.retired).length);
  const region = deviceRegion();
  const regionName = (region && regionDisplayName(region)) || '—';
  const input = { flex: 1, textAlign: 'right' as const, color: c.secondaryLabel, fontSize: 17, paddingVertical: 4 };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardDismissMode="on-drag" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 80 }}>
      <ProSettings />

      <Group header={t('settings.profile')}>
        <ListRow icon="photo" title={t('settings.photo')} value={p.avatarUri ? t('common.change') : t('common.add')} right={<Avatar size={32} />} onPress={editAvatar} />
        <Divider inset={58} />
        <ListRow
          icon="person"
          title={t('settings.name')}
          right={<TextInput defaultValue={p.name} placeholder={t('settings.namePlaceholder')} placeholderTextColor={c.tertiaryLabel} onEndEditing={(e) => p.set({ name: e.nativeEvent.text.trim() })} style={input} returnKeyType="done" maxLength={24} />}
        />
        <Divider inset={58} />
        <ListRow
          icon="ruler"
          title={t('settings.weight')}
          subtitle={t('settings.weightSub')}
          right={
            <TextInput
              // the field is narrow and right-aligned: tapping it put the caret
              // before the digits, so backspace could not clear the old value
              key={p.weightKg}
              defaultValue={num(p.weightKg, 1)}
              keyboardType="decimal-pad"
              selectTextOnFocus
              onEndEditing={(e) => {
                const v = Number(e.nativeEvent.text.replace(',', '.'));
                p.set({ weightKg: v ? Math.round(Math.max(30, Math.min(250, v)) * 10) / 10 : p.weightKg });
              }}
              style={[input, { flex: 0, minWidth: 72 }]}
              maxLength={5}
            />
          }
        />
        <Divider inset={58} />
        <ListRow
          icon="heart"
          title={t('settings.maxHr')}
          subtitle={t('settings.maxHrSub')}
          right={
            <TextInput
              key={p.maxHr ?? 0}
              defaultValue={p.maxHr ? String(p.maxHr) : ''}
              placeholder={t('settings.auto')}
              placeholderTextColor={c.tertiaryLabel}
              keyboardType="number-pad"
              selectTextOnFocus
              onEndEditing={(e) => {
                const v = Number(e.nativeEvent.text);
                p.set({ maxHr: v >= 120 && v <= 230 ? Math.round(v) : undefined });
              }}
              style={[input, { flex: 0, minWidth: 72 }]}
              maxLength={3}
            />
          }
        />
        <Divider inset={58} />
        <ListRow icon="shoe" title={t('settings.gear')} value={gearCount ? String(gearCount) : t('common.add')} chevron onPress={() => router.push('/gear')} />
      </Group>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          {t('settings.dailyGoal')}
        </Txt>
        <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, gap: space.m }}>
          <SegmentedControl
            values={[t('settings.distance'), t('settings.time')]}
            selectedIndex={p.dailyGoal.kind === 'distance' ? 0 : 1}
            onChange={(e) => p.set({ dailyGoal: e.nativeEvent.selectedSegmentIndex === 0 ? { kind: 'distance', value: 2000 } : { kind: 'time', value: 20 } })}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {(p.dailyGoal.kind === 'distance' ? [1000, 2000, 3000, 5000, 8000] : [10, 15, 20, 30, 45]).map((v) => (
              <Chip
                key={v}
                label={p.dailyGoal.kind === 'distance' ? distLabel(v, p.units, 0) : t('common.min', { n: v })}
                selected={p.dailyGoal.value === v}
                onPress={() => p.set({ dailyGoal: { ...p.dailyGoal, value: v } })}
              />
            ))}
          </View>
        </View>
      </View>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          {t('settings.scale')}
        </Txt>
        <Group footer={t('settings.scaleFooter')}>
          {SCALES.map((s, i) => (
            <View key={s}>
              <ListRow
                title={scaleLabel(s)}
                subtitle={t('settings.scaleRow', { m: altitude(SCALE_M_PER_KM[s], 'metric') })}
                onPress={() => p.set({ scale: s })}
                chevron={false}
                right={p.scale === s ? <Icon name="check" size={16} color={c.accent} weight="bold" /> : null}
              />
              {i < SCALES.length - 1 ? <Divider inset={space.l} /> : null}
            </View>
          ))}
        </Group>
      </View>

      <Group header={t('settings.voice')}>
        <ListRow icon="speaker" title={t('settings.voiceOn')} right={sw(p.voice.enabled, (v) => p.set({ voice: { ...p.voice, enabled: v } }))} />
        <Divider inset={58} />
        <ListRow icon="flag" title={t('settings.voiceFacts')} subtitle={t('settings.voiceFactsSub')} right={sw(p.voice.landmarks, (v) => p.set({ voice: { ...p.voice, landmarks: v } }), !p.voice.enabled)} />
        <Divider inset={58} />
        <ListRow
          icon="timer"
          title={p.units === 'imperial' ? t('settings.voiceSplitsMi') : t('settings.voiceSplits')}
          subtitle={p.units === 'imperial' ? t('settings.voiceSplitsSubMi') : t('settings.voiceSplitsSub')}
          right={sw(p.voice.everyMeters > 1000, (v) => p.set({ voice: { ...p.voice, everyMeters: v ? 2000 : 1000 } }), !p.voice.enabled)}
        />
      </Group>

      <Group header={t('settings.reminders')} footer={t('settings.remindersFooter')}>
        <ListRow icon="bell" title={t('settings.dailyReminder')} right={sw(p.reminder.enabled, setReminder)} />
        {p.reminder.enabled ? (
          <>
            <Divider inset={58} />
            <ListRow
              icon="clock"
              title={t('settings.reminderTime')}
              right={
                <DateTimePicker
                  mode="time"
                  value={reminderTime}
                  display={process.env.EXPO_OS === 'ios' ? 'compact' : 'default'}
                  accentColor={c.accent}
                  onChange={(_, d) => {
                    if (!d) return;
                    p.set({ reminder: { enabled: true, hour: d.getHours(), minute: d.getMinutes() } });
                    rescheduleReminders();
                  }}
                />
              }
            />
          </>
        ) : null}
      </Group>

      <Group
        header={t('settings.health')}
        footer={
          native
            ? `${t('settings.healthAuto', { app: healthName() })}${p.health.lastSync ? ` ${t('settings.healthLastSync', { when: relativeDay(p.health.lastSync) })}` : ''}`
            : isExpoGo
              ? t('settings.healthExpoGo', { app: healthName() })
              : t('settings.healthUnavailable', { app: healthName() })
        }
      >
        <ListRow
          icon="health"
          title={healthName()}
          value={native ? (p.health.enabled ? t('settings.connected') : t('settings.off')) : t('common.unavailable')}
        />
        {native ? (
          <>
            <Divider inset={58} />
            <ListRow icon="sync" title={syncing ? t('settings.syncing') : t('settings.syncNow')} onPress={syncing ? undefined : syncNow} />
            <Divider inset={58} />
            <ListRow icon="arrowUpRight" title={t('settings.writeBack')} subtitle={t('settings.writeBackSub', { app: healthName() })} right={sw(p.health.writeBack, (v) => p.set({ health: { ...p.health, writeBack: v } }))} />
          </>
        ) : null}
      </Group>

      <Group header={t('settings.feel')}>
        <ListRow icon="waveform" title={t('settings.haptics')} right={sw(p.haptics, (v) => p.set({ haptics: v }))} />
        <Divider inset={58} />
        <ListRow icon="ruler" title={t('settings.units')} right={<View style={{ width: 150 }}><SegmentedControl values={['km', 'mi']} selectedIndex={p.units === 'metric' ? 0 : 1} onChange={(e) => p.set({ units: e.nativeEvent.selectedSegmentIndex === 0 ? 'metric' : 'imperial' })} /></View>} />
      </Group>

      <Group header={t('settings.languageRegion')} footer={t('settings.regionFooter', { region: regionName })}>
        <ListRow
          icon="globe"
          title={t('settings.language')}
          value={p.language === 'system' ? t('settings.languageSystem', { name: LANG_NAMES[deviceLang()] }) : LANG_NAMES[p.language]}
          chevron
          onPress={() => router.push('/language')}
        />
      </Group>

      <Group header={t('settings.lockHome')} footer={widgetsSupported() ? t('settings.widgetHint') : t('settings.widgetNo')}>
        <ListRow icon="widget" title={t('settings.widget')} value={widgetsSupported() ? t('common.available') : t('common.unavailable')} />
        <Divider inset={58} />
        <ListRow icon="island" title="Live Activity" subtitle={t('settings.liveSub')} value={liveActivitiesSupported() ? t('settings.liveOn') : t('common.unavailable')} />
      </Group>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          {t('settings.appIcon')}
        </Txt>
        <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, flexDirection: 'row', gap: space.l }}>
          {APP_ICONS.map((ic) => {
            const on = ic.id === appIcon;
            return (
              <Pressable
                key={ic.id}
                onPress={() => chooseIcon(ic.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t('settings.iconA11y', { name: ic.name })}
                style={({ pressed }) => ({ alignItems: 'center', gap: space.s, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ padding: 3, borderRadius: 22, borderCurve: 'continuous', borderWidth: 2, borderColor: on ? c.accent : 'transparent' }}>
                  <Image source={ic.preview} style={{ width: 64, height: 64, borderRadius: 16, borderCurve: 'continuous' }} />
                </View>
                <Txt variant="footnote" tone={on ? 'accent' : 'secondary'}>
                  {ic.name}
                </Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Group header={t('settings.advanced')}>
        <ListRow icon="location" title={t('settings.simGps')} subtitle={t('settings.simGpsSub')} right={sw(p.simulateGps, (v) => p.set({ simulateGps: v }))} />
      </Group>

      <Group header={t('settings.data')} footer={t('settings.dataFooter')}>
        <ListRow icon="doc" title={t('settings.export')} onPress={exportData} />
        <Divider inset={58} />
        <ListRow icon="trash" title={t('settings.erase')} destructive onPress={eraseAll} iconColor={c.destructive} />
      </Group>

      <Txt variant="footnote" tone="tertiary" align="center">
        {t('settings.footer', { version: Constants.expoConfig?.version ?? '' })}
      </Txt>
    </ScrollView>
  );
}
