import DateTimePicker from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { Button, Card, Chip, Icon, IconTile, PressableScale, Txt } from '@/components/ui';
import { commitActivities, type NewActivity } from '@/domain/engine';
import { plural } from '@/domain/format';
import { estimateCalories } from '@/domain/geo';
import type { ActivityType } from '@/domain/types';
import { isExpoGo } from '@/services/env';
import { dedupe, nativeHealthName, nativeHealthProvider, titleFor } from '@/services/health';
import { pickAndParseFiles } from '@/services/importers';
import { syncHealth, type SyncResult } from '@/services/sync';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

const TYPES: ActivityType[] = ['run', 'walk', 'hike', 'treadmill', 'stairs'];

function Source({ icon, iconBg, iconColor, title, subtitle, onPress, busy, disabled }: { icon: Parameters<typeof IconTile>[0]['name']; iconBg?: string; iconColor?: string; title: string; subtitle: string; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const c = useColors();
  return (
    <Card onPress={disabled || busy ? undefined : onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, opacity: disabled ? 0.5 : 1 }}>
      <IconTile name={icon} size={44} bg={iconBg} color={iconColor} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="headline">{title}</Txt>
        <Txt variant="footnote" tone="secondary">
          {subtitle}
        </Txt>
      </View>
      {busy ? <Txt variant="footnote" tone="secondary">Importando…</Txt> : <Icon name="chevronRight" size={13} color={c.tertiaryLabel} weight="bold" />}
    </Card>
  );
}

export default function ImportScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const p = useProfile();
  const native = nativeHealthProvider();
  const [busy, setBusy] = useState<string | null>(null);
  const [manual, setManual] = useState(false);

  // manual form
  const [type, setType] = useState<ActivityType>(p.activity === 'walk' ? 'walk' : 'run');
  const [date, setDate] = useState(() => new Date(Date.now() - 3600000));
  const [km, setKm] = useState('');
  const [min, setMin] = useState('');
  const [elev, setElev] = useState('');

  const finish = (r: Pick<SyncResult, 'imported' | 'ids' | 'error'>, label: string) => {
    if (r.error) {
      toast({ icon: 'info', tone: 'neutral', title: r.error });
      return;
    }
    if (!r.imported) {
      toast({ icon: 'checkCircle', tone: 'neutral', title: 'Tudo em dia', message: `Nenhuma atividade nova em ${label}.` });
      return;
    }
    router.replace({ pathname: '/run/summary/[id]', params: { id: r.ids[r.ids.length - 1], batch: '1' } });
  };

  const fromHealth = async (demo: boolean) => {
    setBusy(demo ? 'demo' : 'health');
    const r = await syncHealth({ interactive: !demo, demo });
    setBusy(null);
    finish(r, demo ? 'exemplos' : nativeHealthName);
  };

  const fromFiles = async () => {
    setBusy('files');
    try {
      const { activities, errors, files } = await pickAndParseFiles();
      if (!files) return;
      if (errors.length) toast({ icon: 'info', tone: 'neutral', title: `${errors.length} ${plural(errors.length, 'arquivo ignorado', 'arquivos ignorados')}`, message: errors[0] });
      const fresh = dedupe(activities, useActivities.getState().items);
      const res = commitActivities(fresh);
      if (fresh.length) useGame.getState().bump('imports', fresh.length);
      finish({ imported: fresh.length, ids: res.ids }, 'arquivos');
    } finally {
      setBusy(null);
    }
  };

  const num = (s: string) => Number(s.replace(',', '.'));
  const validManual = num(km) > 0 && num(min) > 0;
  const saveManual = () => {
    const distanceM = num(km) * 1000;
    const durationSec = num(min) * 60;
    const n: NewActivity = {
      type,
      source: 'manual',
      title: titleFor(type, date.getTime()),
      startedAt: date.getTime(),
      durationSec,
      distanceM,
      elevationGainM: Math.max(0, num(elev) || 0),
      calories: estimateCalories(type, durationSec, distanceM, p.weightKg),
    };
    const res = commitActivities([n]);
    finish({ imported: 1, ids: res.ids }, 'manual');
  };

  const input = { height: 48, borderRadius: radius.tile, borderCurve: 'continuous' as const, backgroundColor: c.tertiaryFill, paddingHorizontal: space.m, color: c.label, fontSize: 17 };

  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <View style={{ paddingTop: space.l, paddingHorizontal: space.l, paddingBottom: space.s, flexDirection: 'row', alignItems: 'center' }}>
        <PressableScale onPress={() => (manual ? setManual(false) : router.back())} accessibilityLabel={manual ? 'Voltar' : 'Fechar'} hitSlop={10} style={{ paddingVertical: 6 }}>
          <Txt variant="body" tone="accent">
            {manual ? 'Voltar' : 'Fechar'}
          </Txt>
        </PressableScale>
        <Txt variant="headline" style={{ flex: 1 }} align="center">
          {manual ? 'Atividade manual' : 'Importar'}
        </Txt>
        <View style={{ width: 52 }} />
      </View>

      {!manual ? (
        <ScrollView contentContainerStyle={{ padding: space.l, gap: space.m, paddingBottom: insets.bottom + space.xl }}>
          <Txt variant="callout" tone="secondary" style={{ marginBottom: space.s, paddingHorizontal: space.xs }}>
            Tudo o que você já fez conta para a sua montanha. Atividades repetidas são ignoradas automaticamente.
          </Txt>
          <Source
            icon="health"
            iconBg="rgba(255,59,48,0.12)"
            iconColor="#FF3B30"
            title={nativeHealthName}
            subtitle={native ? 'Corridas, caminhadas e trilhas do relógio e de outros apps.' : isExpoGo ? 'Disponível no app instalado (build de desenvolvimento). No Expo Go, use os exemplos abaixo.' : 'Indisponível neste aparelho.'}
            onPress={() => fromHealth(false)}
            busy={busy === 'health'}
            disabled={!native}
          />
          <Source
            icon="fileImport"
            title="Arquivos GPX ou TCX"
            subtitle="Exporte do Strava, Garmin, Nike Run Club, Coros ou Polar e escolha os arquivos."
            onPress={fromFiles}
            busy={busy === 'files'}
          />
          <Source icon="pencil" title="Adicionar manualmente" subtitle="Esqueceu de gravar? Informe distância e tempo." onPress={() => setManual(true)} />
          <Source
            icon="wand"
            title="Treinos de exemplo"
            subtitle="Três semanas de corridas e caminhadas para experimentar o app."
            onPress={() => fromHealth(true)}
            busy={busy === 'demo'}
          />
          <Txt variant="footnote" tone="tertiary" style={{ marginTop: space.s, paddingHorizontal: space.xs }}>
            No Strava: Configurações › Minha conta › Baixar ou excluir conta, ou “Exportar GPX” em cada atividade. No Garmin Connect: atividade › engrenagem › Exportar para TCX.
          </Txt>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: insets.bottom + space.xl }} keyboardShouldPersistTaps="handled">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
            {TYPES.map((t) => (
              <Chip key={t} label={TYPE_LABEL[t]} icon={TYPE_ICON[t]} selected={type === t} onPress={() => setType(t)} />
            ))}
          </ScrollView>
          <Card style={{ gap: space.l }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Txt variant="body">Quando</Txt>
              <DateTimePicker
                value={date}
                mode="datetime"
                maximumDate={new Date()}
                display={process.env.EXPO_OS === 'ios' ? 'compact' : 'default'}
                accentColor={c.accent}
                onChange={(_, d) => d && setDate(d)}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              <View style={{ flex: 1, gap: space.xs }}>
                <Txt variant="footnote" tone="secondary">
                  Distância (km)
                </Txt>
                <TextInput style={input} keyboardType="decimal-pad" placeholder="5,0" placeholderTextColor={c.tertiaryLabel} onChangeText={setKm} returnKeyType="next" />
              </View>
              <View style={{ flex: 1, gap: space.xs }}>
                <Txt variant="footnote" tone="secondary">
                  Duração (min)
                </Txt>
                <TextInput style={input} keyboardType="number-pad" placeholder="30" placeholderTextColor={c.tertiaryLabel} onChangeText={setMin} />
              </View>
            </View>
            <View style={{ gap: space.xs }}>
              <Txt variant="footnote" tone="secondary">
                Subida acumulada (m) · opcional
              </Txt>
              <TextInput style={input} keyboardType="number-pad" placeholder="0" placeholderTextColor={c.tertiaryLabel} onChangeText={setElev} />
            </View>
          </Card>
          <Button label="Salvar atividade" icon="check" disabled={!validManual} onPress={saveManual} />
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
