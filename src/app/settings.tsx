import DateTimePicker from '@react-native-community/datetimepicker';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, View } from 'react-native';

import { Avatar } from '@/components/app/Avatar';
import { Chip, Divider, Group, Icon, ListRow, SegmentedControl, Toggle, Txt } from '@/components/ui';
import { distLabel, relativeDay } from '@/domain/format';
import { APP_ICONS, appIconSupported, currentAppIcon, setAppIcon, type AppIconId } from '@/services/appIcon';
import { editAvatar } from '@/services/avatar';
import { isExpoGo } from '@/services/env';
import { nativeHealthName, nativeHealthProvider } from '@/services/health';
import { liveActivitiesSupported } from '@/services/liveActivity';
import { widgetsSupported } from '@/services/widgets';
import { ensureNotificationPermission, rescheduleReminders } from '@/services/notifications';
import { syncHealth } from '@/services/sync';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useGear } from '@/store/gear';
import { useJourney } from '@/store/journey';
import { SCALE_LABEL, SCALE_M_PER_KM, useProfile, type Scale } from '@/store/profile';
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
      toast({ icon: 'info', tone: 'neutral', title: 'Indisponível aqui', message: 'Trocar o ícone precisa do app instalado (não funciona no Expo Go).' });
      return;
    }
    if (await setAppIcon(id)) setAppIconState(id);
    else toast({ icon: 'info', tone: 'neutral', title: 'Não foi possível trocar o ícone' });
  };

  const sw = (value: boolean, onChange: (v: boolean) => void, disabled?: boolean) => (
    <Toggle value={value} onValueChange={onChange} disabled={disabled} />
  );

  const setReminder = async (enabled: boolean) => {
    if (enabled && !(await ensureNotificationPermission())) {
      toast({ icon: 'bell', tone: 'neutral', title: 'Notificações desativadas', message: 'Ative nos Ajustes do sistema.' });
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
    else toast({ icon: 'sync', title: r.imported ? `${r.imported} atividades novas` : 'Tudo sincronizado', href: r.imported ? `/run/summary/${r.ids[r.ids.length - 1]}?batch=1` : undefined });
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
      await Sharing.shareAsync(f.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Exportar dados do Cume' });
    } catch {
      toast({ icon: 'info', tone: 'neutral', title: 'Não foi possível exportar' });
    }
  };

  const eraseAll = () =>
    Alert.alert('Apagar tudo?', 'Atividades, jornadas, conquistas e ajustes serão apagados deste aparelho. Não dá para desfazer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Apagar tudo',
        style: 'destructive',
        onPress: () => {
          useActivities.getState().clear();
          useJourney.getState().reset();
          useGame.getState().reset();
          useProfile.getState().reset();
        },
      },
    ]);

  const reminderTime = new Date();
  reminderTime.setHours(p.reminder.hour, p.reminder.minute, 0, 0);
  const gearCount = useGear((s) => s.items.filter((g) => !g.retired).length);
  const input = { flex: 1, textAlign: 'right' as const, color: c.secondaryLabel, fontSize: 17, paddingVertical: 4 };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardDismissMode="on-drag" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 80 }}>
      <Group header="PERFIL">
        <ListRow icon="photo" title="Foto de perfil" value={p.avatarUri ? 'Alterar' : 'Adicionar'} right={<Avatar size={32} />} onPress={editAvatar} />
        <Divider inset={58} />
        <ListRow
          icon="person"
          title="Nome"
          right={<TextInput defaultValue={p.name} placeholder="Seu nome" placeholderTextColor={c.tertiaryLabel} onEndEditing={(e) => p.set({ name: e.nativeEvent.text.trim() })} style={input} returnKeyType="done" maxLength={24} />}
        />
        <Divider inset={58} />
        <ListRow
          icon="ruler"
          title="Peso (kg)"
          subtitle="Usado só para estimar calorias"
          right={
            <TextInput
              // the field is narrow and right-aligned: tapping it put the caret
              // before the digits, so backspace could not clear the old value
              key={p.weightKg}
              defaultValue={String(p.weightKg).replace('.', ',')}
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
          title="FC máxima"
          subtitle="Para as zonas de frequência cardíaca"
          right={
            <TextInput
              key={p.maxHr ?? 0}
              defaultValue={p.maxHr ? String(p.maxHr) : ''}
              placeholder="Auto"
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
        <ListRow icon="shoe" title="Equipamentos" value={gearCount ? String(gearCount) : 'Adicionar'} chevron onPress={() => router.push('/gear')} />
      </Group>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          META DIÁRIA
        </Txt>
        <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, gap: space.m }}>
          <SegmentedControl
            values={['Distância', 'Tempo']}
            selectedIndex={p.dailyGoal.kind === 'distance' ? 0 : 1}
            onChange={(e) => p.set({ dailyGoal: e.nativeEvent.selectedSegmentIndex === 0 ? { kind: 'distance', value: 2000 } : { kind: 'time', value: 20 } })}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {(p.dailyGoal.kind === 'distance' ? [1000, 2000, 3000, 5000, 8000] : [10, 15, 20, 30, 45]).map((v) => (
              <Chip
                key={v}
                label={p.dailyGoal.kind === 'distance' ? distLabel(v, p.units, 0) : `${v} min`}
                selected={p.dailyGoal.value === v}
                onPress={() => p.set({ dailyGoal: { ...p.dailyGoal, value: v } })}
              />
            ))}
          </View>
        </View>
      </View>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          ESCALA DA JORNADA
        </Txt>
        <Group footer="Quanto cada km vale de subida nas montanhas e prédios. Vale para as próximas atividades; o que você já subiu continua lá.">
          {SCALES.map((s, i) => (
            <View key={s}>
              <ListRow
                title={SCALE_LABEL[s]}
                subtitle={`1 km = ${SCALE_M_PER_KM[s]} m de subida`}
                onPress={() => p.set({ scale: s })}
                chevron={false}
                right={p.scale === s ? <Icon name="check" size={16} color={c.accent} weight="bold" /> : null}
              />
              {i < SCALES.length - 1 ? <Divider inset={space.l} /> : null}
            </View>
          ))}
        </Group>
      </View>

      <Group header="TREINADOR DE VOZ">
        <ListRow icon="speaker" title="Avisos falados" right={sw(p.voice.enabled, (v) => p.set({ voice: { ...p.voice, enabled: v } }))} />
        <Divider inset={58} />
        <ListRow icon="flag" title="Curiosidades dos marcos" subtitle="Narra o lugar quando você chega num marco" right={sw(p.voice.landmarks, (v) => p.set({ voice: { ...p.voice, landmarks: v } }), !p.voice.enabled)} />
        <Divider inset={58} />
        <ListRow
          icon="timer"
          title="Parciais a cada 2 km"
          subtitle="Desligado: a cada quilômetro"
          right={sw(p.voice.everyMeters > 1000, (v) => p.set({ voice: { ...p.voice, everyMeters: v ? 2000 : 1000 } }), !p.voice.enabled)}
        />
      </Group>

      <Group header="LEMBRETES" footer="Lembretes com o próximo marco da sua jornada e um aviso à noite quando a sequência estiver em risco.">
        <ListRow icon="bell" title="Lembrete diário" right={sw(p.reminder.enabled, setReminder)} />
        {p.reminder.enabled ? (
          <>
            <Divider inset={58} />
            <ListRow
              icon="clock"
              title="Horário"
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
        header="SAÚDE"
        footer={
          native
            ? `Corridas e caminhadas do ${nativeHealthName} entram sozinhas ao abrir o app.${p.health.lastSync ? ` Última sincronização: ${relativeDay(p.health.lastSync)}.` : ''}`
            : isExpoGo
              ? `No Expo Go a conexão com o ${nativeHealthName} fica desligada. Instale um build de desenvolvimento para ativar.`
              : `${nativeHealthName} indisponível neste aparelho.`
        }
      >
        <ListRow
          icon="health"
         
         
          title={nativeHealthName}
          value={native ? (p.health.enabled ? 'Conectado' : 'Desligado') : 'Indisponível'}
        />
        {native ? (
          <>
            <Divider inset={58} />
            <ListRow icon="sync" title={syncing ? 'Sincronizando…' : 'Sincronizar agora'} onPress={syncing ? undefined : syncNow} />
            <Divider inset={58} />
            <ListRow icon="arrowUpRight" title="Salvar atividades gravadas" subtitle={`Envia o que você grava no Cume para o ${nativeHealthName}`} right={sw(p.health.writeBack, (v) => p.set({ health: { ...p.health, writeBack: v } }))} />
          </>
        ) : null}
      </Group>

      <Group header="SENSAÇÃO">
        <ListRow icon="waveform" title="Vibrações" right={sw(p.haptics, (v) => p.set({ haptics: v }))} />
        <Divider inset={58} />
        <ListRow icon="ruler" title="Unidades" right={<View style={{ width: 150 }}><SegmentedControl values={['km', 'mi']} selectedIndex={p.units === 'metric' ? 0 : 1} onChange={(e) => p.set({ units: e.nativeEvent.selectedSegmentIndex === 0 ? 'metric' : 'imperial' })} /></View>} />
      </Group>

      <Group header="TELA DE BLOQUEIO E INÍCIO" footer={widgetsSupported() ? 'Toque e segure a tela de início › Editar › Adicionar widget › Cume.' : 'Widgets e Live Activities precisam do app instalado (build de desenvolvimento ou loja). No Expo Go eles ficam desligados.'}>
        <ListRow icon="widget" title="Widget da jornada" value={widgetsSupported() ? 'Disponível' : 'Indisponível'} />
        <Divider inset={58} />
        <ListRow icon="island" title="Live Activity" subtitle="Ritmo e progresso da corrida na Dynamic Island" value={liveActivitiesSupported() ? 'Ativa' : 'Indisponível'} />
      </Group>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          ÍCONE DO APP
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
                accessibilityLabel={`Ícone ${ic.name}`}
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

      <Group header="AVANÇADO">
        <ListRow icon="location" title="GPS simulado" subtitle="Simula uma corrida sem sair do lugar (para testes)" right={sw(p.simulateGps, (v) => p.set({ simulateGps: v }))} />
      </Group>

      <Group header="DADOS" footer="Seus dados ficam só neste aparelho. Nenhuma conta, nenhum servidor.">
        <ListRow icon="doc" title="Exportar meus dados (JSON)" onPress={exportData} />
        <Divider inset={58} />
        <ListRow icon="trash" title="Apagar tudo e recomeçar" destructive onPress={eraseAll} iconColor={c.destructive} />
      </Group>

      <Txt variant="footnote" tone="tertiary" align="center">
        Cume {Constants.expoConfig?.version ?? ''} · feito para quem gosta de subir
      </Txt>
    </ScrollView>
  );
}
