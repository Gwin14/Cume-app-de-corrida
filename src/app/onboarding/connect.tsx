import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Shell } from '@/components/onboarding/Shell';
import { Button, Card, Icon, IconTile, Toggle, Txt } from '@/components/ui';
import { isExpoGo } from '@/services/env';
import { healthName, nativeHealthProvider } from '@/services/health';
import { ensureNotificationPermission } from '@/services/notifications';
import { useOnboarding } from '@/store/onboarding';
import { t } from '@/i18n';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { space, useColors } from '@/theme';

export default function ConnectStep() {
  const c = useColors();
  const p = useProfile();
  const ob = useOnboarding();
  const [busy, setBusy] = useState(false);
  const native = nativeHealthProvider();
  const connected = native ? ob.importHealth : ob.importDemo;

  const connect = async () => {
    if (connected) return;
    if (!native) {
      ob.set({ importDemo: true });
      return;
    }
    setBusy(true);
    const ok = await native.requestAccess().catch(() => false);
    setBusy(false);
    if (ok) {
      ob.set({ importHealth: true });
      p.set({ health: { ...p.health, enabled: true, writeBack: true } });
    } else toast({ icon: 'info', tone: 'neutral', title: t('onboardingConnect.noAccess'), message: t('onboardingConnect.noAccessMsg', { name: healthName() }) });
  };

  const toggleReminder = async (on: boolean) => {
    if (on && !(await ensureNotificationPermission())) {
      toast({ icon: 'bell', tone: 'neutral', title: t('onboardingConnect.notifOff'), message: t('onboardingConnect.notifOffMsg') });
      return;
    }
    p.set({ reminder: { ...p.reminder, enabled: on } });
  };

  const time = new Date();
  time.setHours(p.reminder.hour, p.reminder.minute, 0, 0);

  return (
    <Shell step={4} title={t('onboardingConnect.title')} subtitle={t('onboardingConnect.sub')} onNext={() => router.push('/onboarding/pick')}>
      <Card style={{ gap: space.l }}>
        <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
          <IconTile name="health" size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="headline">{native ? healthName() : t('onboardingConnect.demo')}</Txt>
            <Txt variant="footnote" tone="secondary">
              {native
                ? t('onboardingConnect.healthBody')
                : isExpoGo
                  ? t('onboardingConnect.expoGoBody')
                  : t('onboardingConnect.demoBody')}
            </Txt>
          </View>
        </View>
        <Button
          label={connected ? (native ? t('onboardingConnect.connected') : t('onboardingConnect.demoOn')) : native ? t('onboardingConnect.connect', { name: healthName() }) : t('onboardingConnect.useDemo')}
          icon={connected ? 'checkCircle' : 'link'}
          variant={connected ? 'tinted' : 'primary'}
          size="md"
          loading={busy}
          onPress={connect}
        />
      </Card>
      <Card style={{ gap: space.m }}>
        <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
          <IconTile name="bell" size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="headline">{t('onboardingConnect.reminder')}</Txt>
            <Txt variant="footnote" tone="secondary">
              {t('onboardingConnect.reminderBody')}
            </Txt>
          </View>
          <Toggle value={p.reminder.enabled} onValueChange={toggleReminder} />
        </View>
        {p.reminder.enabled ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Icon name="clock" size={15} color={c.secondaryLabel} />
              <Txt variant="callout" tone="secondary">
                {t('onboardingConnect.time')}
              </Txt>
            </View>
            <DateTimePicker
              mode="time"
              value={time}
              display={process.env.EXPO_OS === 'ios' ? 'compact' : 'default'}
              accentColor={c.accent}
              onChange={(_, d) => d && p.set({ reminder: { enabled: true, hour: d.getHours(), minute: d.getMinutes() } })}
            />
          </View>
        ) : null}
      </Card>
    </Shell>
  );
}
