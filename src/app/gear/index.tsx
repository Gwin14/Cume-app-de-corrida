import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { Button, Divider, Group, Icon, ListRow, ProgressBar, Txt } from '@/components/ui';
import { TYPE_LABEL } from '@/components/activity/meta';
import { distLabel } from '@/domain/format';
import { useActivities } from '@/store/activities';
import { GEAR_KIND_ICON, gearUsage, useGear } from '@/store/gear';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

/** Shoes, watches and the rest, with mileage and per-activity defaults. */
export default function GearList() {
  const c = useColors();
  const units = useProfile((s) => s.units);
  const items = useGear((s) => s.items);
  const acts = useActivities((s) => s.items);
  const usage = useMemo(() => gearUsage(acts), [acts]);
  const active = items.filter((g) => !g.retired);
  const retired = items.filter((g) => g.retired);

  const row = (g: (typeof items)[number], i: number) => {
    const u = usage[g.id];
    const defaults = g.defaultFor.map((t) => TYPE_LABEL[t]).join(', ');
    return (
      <View key={g.id}>
        {i ? <Divider inset={58} /> : null}
        <ListRow
          icon={GEAR_KIND_ICON[g.kind]}
          title={g.name}
          subtitle={[`${distLabel(u?.meters ?? 0, units, 1)} · ${u?.count ?? 0} ${u?.count === 1 ? 'atividade' : 'atividades'}`, defaults ? `Padrão: ${defaults}` : null].filter(Boolean).join('\n')}
          chevron
          onPress={() => router.push({ pathname: '/gear/edit', params: { id: g.id } })}
        />
        {g.limitM && !g.retired ? (
          <View style={{ paddingLeft: 58, paddingRight: space.l, paddingBottom: space.m, gap: 4 }}>
            <ProgressBar height={6} value={Math.min(1, (u?.meters ?? 0) / g.limitM)} />
            <Txt variant="caption" tone={(u?.meters ?? 0) >= g.limitM ? 'accent' : 'tertiary'}>
              {(u?.meters ?? 0) >= g.limitM ? 'Hora de trocar' : `Faltam ${distLabel(g.limitM - (u?.meters ?? 0), units, 0)} até o limite`}
            </Txt>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 80 }}>
      {items.length === 0 ? (
        <View style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.xl, gap: space.m, alignItems: 'center' }}>
          <Icon name="shoe" size={34} color={c.accent} />
          <Txt variant="headline" align="center">
            Cadastre seu tênis e seu relógio
          </Txt>
          <Txt variant="footnote" tone="secondary" align="center">
            Escolha um padrão para cada tipo de atividade e o Cume marca o equipamento sozinho, somando a quilometragem.
          </Txt>
        </View>
      ) : null}
      {active.length ? <Group header="EM USO">{active.map(row)}</Group> : null}
      <Button label="Adicionar equipamento" icon="plus" onPress={() => router.push('/gear/edit')} />
      {retired.length ? (
        <Group header="APOSENTADOS" footer="Equipamentos aposentados não são mais marcados automaticamente.">
          {retired.map(row)}
        </Group>
      ) : null}
    </ScrollView>
  );
}
