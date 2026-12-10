import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Shell } from '@/components/onboarding/Shell';
import { Button, Card, Icon, IconTile, Toggle, Txt } from '@/components/ui';
import { isExpoGo } from '@/services/env';
import { nativeHealthName, nativeHealthProvider } from '@/services/health';
import { ensureNotificationPermission } from '@/services/notifications';
import { useOnboarding } from '@/store/onboarding';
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
      p.set({ health: { ...p.health, enabled: true } });
    } else toast({ icon: 'info', tone: 'neutral', title: 'Sem acesso', message: `Você pode conectar o ${nativeHealthName} depois em Ajustes.` });
  };

  const toggleReminder = async (on: boolean) => {
    if (on && !(await ensureNotificationPermission())) {
      toast({ icon: 'bell', tone: 'neutral', title: 'Notificações desativadas', message: 'Ative nos Ajustes do sistema para receber lembretes.' });
      return;
    }
    p.set({ reminder: { ...p.reminder, enabled: on } });
  };

  const time = new Date();
  time.setHours(p.reminder.hour, p.reminder.minute, 0, 0);

  return (
    <Shell step={4} title="Conecte e não perca nada" subtitle="Tudo é opcional e fica só no seu aparelho." onNext={() => router.push('/onboarding/pick')}>
      <Card style={{ gap: space.l }}>
        <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
          <IconTile name="health" size={44} bg="rgba(255,59,48,0.12)" color="#FF3B30" />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="headline">{native ? nativeHealthName : 'Treinos de exemplo'}</Txt>
            <Txt variant="footnote" tone="secondary">
              {native
                ? 'Corridas e caminhadas do relógio ou de outros apps entram sozinhas na sua jornada.'
                : isExpoGo
                  ? 'No Expo Go a integração nativa fica desligada. Use treinos de exemplo para ver a mágica acontecer.'
                  : 'Use treinos de exemplo para experimentar o app.'}
            </Txt>
          </View>
        </View>
        <Button
          label={connected ? (native ? 'Conectado' : 'Treinos de exemplo ativados') : native ? `Conectar ${nativeHealthName}` : 'Usar treinos de exemplo'}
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
            <Txt variant="headline">Lembrete diário</Txt>
            <Txt variant="footnote" tone="secondary">
              Um toque gentil, com o próximo marco da sua montanha.
            </Txt>
          </View>
          <Toggle value={p.reminder.enabled} onValueChange={toggleReminder} />
        </View>
        {p.reminder.enabled ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Icon name="clock" size={15} color={c.secondaryLabel} />
              <Txt variant="callout" tone="secondary">
                Horário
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
