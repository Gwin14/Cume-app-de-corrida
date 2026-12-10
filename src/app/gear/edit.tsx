import DateTimePicker from '@react-native-community/datetimepicker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, ScrollView, TextInput, View } from 'react-native';

import { TYPE_ICON, TYPE_LABEL } from '@/components/activity/meta';
import { Button, Chip, Divider, Group, ListRow, SegmentedControl, Toggle, Txt } from '@/components/ui';
import type { ActivityType, Gear, GearKind } from '@/domain/types';
import { useActivities } from '@/store/activities';
import { autoGear, useGear } from '@/store/gear';
import { uid } from '@/store/storage';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

const KINDS: GearKind[] = ['shoes', 'watch', 'other'];
const TYPES: ActivityType[] = ['run', 'walk', 'hike', 'treadmill', 'stairs'];
const LIMITS_KM = [0, 500, 700, 900];

/** Add or edit a piece of gear. */
export default function GearEdit() {
  const c = useColors();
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

  const toggleType = (t: ActivityType) => setDefaultFor((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Dê um nome', 'Por exemplo: Nike Pegasus 41 ou Apple Watch.');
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
    if (tagged) toast({ icon: 'checkCircle', title: `${g.name} marcado em ${tagged} ${tagged === 1 ? 'atividade' : 'atividades'}` });
    router.back();
  };

  const remove = () =>
    Alert.alert('Excluir equipamento?', 'Ele sai de todas as atividades. Para manter o histórico, aposente em vez de excluir.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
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
      <Stack.Screen options={{ title: existing ? 'Editar equipamento' : 'Novo equipamento' }} />
      <SegmentedControl
        values={['Tênis', 'Relógio', 'Outro']}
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
          title="Nome"
          right={<TextInput value={name} onChangeText={setName} placeholder={kind === 'watch' ? 'Apple Watch' : kind === 'shoes' ? 'Nike Pegasus 41' : 'Mochila de hidratação'} placeholderTextColor={c.tertiaryLabel} style={input} maxLength={40} returnKeyType="done" autoFocus={!existing} />}
        />
        <Divider inset={space.l} />
        <ListRow title="Em uso desde" right={<DateTimePicker value={since} mode="date" display="compact" locale="pt-BR" maximumDate={new Date()} onChange={(_, d) => d && setSince(d)} themeVariant="dark" accentColor={c.accent} />} />
      </Group>

      <View style={{ gap: space.s }}>
        <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
          PADRÃO PARA
        </Txt>
        <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, gap: space.m }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {TYPES.map((t) => (
              <Chip key={t} label={TYPE_LABEL[t]} icon={TYPE_ICON[t]} selected={defaultFor.includes(t)} onPress={() => toggleType(t)} />
            ))}
          </View>
          <Txt variant="footnote" tone="secondary">
            Entra sozinho nas novas atividades desses tipos. Só um {kind === 'shoes' ? 'tênis' : kind === 'watch' ? 'relógio' : 'item'} pode ser o padrão de cada tipo{kind === 'other' ? ' (itens "outro" podem se somar)' : ''}.
          </Txt>
        </View>
      </View>

      {kind === 'watch' ? (
        <View style={{ gap: space.s }}>
          <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
            RECONHECER PELO APPLE SAÚDE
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
                ? 'Treinos importados do Apple Saúde gravados por esse aparelho recebem este relógio automaticamente, de qualquer tipo.'
                : 'Ative o Apple Saúde em Ajustes: o Cume lê qual aparelho gravou cada treino e marca o relógio sozinho.'}
            </Txt>
          </View>
        </View>
      ) : null}

      {kind === 'shoes' ? (
        <View style={{ gap: space.s }}>
          <Txt variant="label" tone="tertiary" style={{ paddingHorizontal: space.l }}>
            AVISAR AO CHEGAR EM
          </Txt>
          <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {LIMITS_KM.map((km) => (
              <Chip key={km} label={km ? `${km} km` : 'Sem limite'} selected={limitKm === km} onPress={() => setLimitKm(km)} />
            ))}
          </View>
        </View>
      ) : null}

      {existing ? (
        <Group>
          <ListRow title="Aposentado" subtitle="Mantém o histórico, sai das marcações automáticas" right={<Toggle value={retired} onValueChange={setRetired} />} />
        </Group>
      ) : null}

      <Button label="Salvar" onPress={save} />
      {existing ? <Button label="Excluir equipamento" variant="secondary" onPress={remove} /> : null}
    </ScrollView>
  );
}
