import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/app/Avatar';
import { ScreenHeader } from '@/components/app/ScreenHeader';
import { ArcGauge, DotMatrix } from '@/components/charts/Data';
import { Badge } from '@/components/game/Badge';
import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { ArrowButton, Card, DotGrid, Divider, Glow, Group, Kicker, ListRow, ProgressBar, SectionHeader, Stat, Txt } from '@/components/ui';
import { getLandmark, LANDMARKS } from '@/data/landmarks';
import { heightEquivalent } from '@/domain/compare';
import { addDays, dayKey, distanceValue, distUnit, duration, durationWords, meters, num } from '@/domain/format';
import { ACHIEVEMENTS, lifetimeAltitude, personalRecords, rankFor } from '@/domain/gamification';
import { totals } from '@/domain/stats';
import { editAvatar } from '@/services/avatar';
import { nativeHealthName } from '@/services/health';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { radius, space, useColors } from '@/theme';

/** 0..1 — how many of the last 28 days had movement, against the user's own plan. */
function consistency(items: { startedAt: number }[], daysPerWeek: number) {
  const today = dayKey();
  const from = addDays(today, -27);
  const days = new Set(items.map((a) => dayKey(a.startedAt)).filter((k) => k >= from && k <= today));
  return Math.min(1, days.size / Math.max(1, daysPerWeek * 4));
}

export default function ProfileScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const items = useActivities((s) => s.items);
  const p = useProfile();
  const achievements = useGame((s) => s.achievements);
  const best = useGame((s) => s.streak.best);
  const postcards = useGame((s) => s.postcards);
  const conquered = useJourney((s) => s.conquered);

  const alt = useMemo(() => lifetimeAltitude(items, p.scale), [items, p.scale]);
  const rank = rankFor(alt);
  const t = useMemo(() => totals(items), [items]);
  const score = useMemo(() => consistency(items, p.daysPerWeek), [items, p.daysPerWeek]);
  const prs = useMemo(() => personalRecords(items.filter((a) => a.type === 'run' || a.type === 'treadmill')), [items]);
  const unlocked = ACHIEVEMENTS.filter((a) => achievements[a.id]).sort((a, b) => achievements[b.id] - achievements[a.id]);
  const preview = [...unlocked, ...ACHIEVEMENTS.filter((a) => !achievements[a.id])].slice(0, 4);
  const inner = width - space.l * 2;
  const tileW = (inner - space.m) / 2;

  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ paddingBottom: 140, gap: space.xl }} showsVerticalScrollIndicator={false}>
      <ScreenHeader
        kicker={`Nível ${rank.level} · ${p.name || 'Você'}`}
        title={`Você é\n*${rank.title}*`}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <ArrowButton icon="gear" variant="glass" accessibilityLabel="Ajustes" onPress={() => router.push('/settings')} />
            <Avatar size={44} editable onPress={editAvatar} />
          </View>
        }
      />

      <View style={{ paddingHorizontal: space.l, gap: space.xl }}>
        {/* altitude */}
        <View style={{ borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.hairline, padding: space.l + 2, gap: space.m }}>
          <DotGrid gap={14} opacity={0.1} />
          <Glow size={inner * 1.1} opacity={0.18} style={{ right: -inner * 0.45, top: -inner * 0.55 }} />
          <Kicker>Altitude acumulada</Kicker>
          <Stat value={num(alt)} unit="m" size="XL" />
          <Txt variant="footnote" tone="secondary">
            Isso equivale a {heightEquivalent(alt)}.
          </Txt>
          <ProgressBar value={rank.progress} height={5} track="rgba(255,255,255,0.1)" />
          <Txt variant="label" tone="tertiary">
            {rank.next ? `Faltam ${meters(rank.next.min - alt, p.units)} para ${rank.next.title}` : 'Topo dos níveis'}
          </Txt>
        </View>

        {/* consistency + activity map */}
        <Card style={{ gap: space.l, alignItems: 'center' }}>
          <View style={{ alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between' }}>
            <Kicker>Constância · 28 dias</Kicker>
            <Txt variant="label" tone="tertiary">
              Meta {p.daysPerWeek}×/sem
            </Txt>
          </View>
          <ArcGauge value={score} size={Math.min(260, inner - 40)} caption={score >= 0.8 ? 'Imparável' : score >= 0.5 ? 'No ritmo' : 'Aquecendo'} />
          <View style={{ alignSelf: 'stretch', gap: space.s }}>
            <Txt variant="label" tone="tertiary">
              Últimas 16 semanas
            </Txt>
            <DotMatrix items={items} width={inner - (space.l + 2) * 2} />
          </View>
        </Card>

        {/* totals */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
          {(
            [
              ['Distância', num(distanceValue(t.m, p.units)), distUnit(p.units)],
              ['Atividades', num(t.n), ''],
              ['Tempo', durationWords(t.sec) || '0 min', ''],
              ['Melhor sequência', String(best), best === 1 ? 'dia' : 'dias'],
            ] as const
          ).map(([k, v, u]) => (
            <Card key={k} style={{ width: tileW }}>
              <Stat label={k} value={v} unit={u || undefined} size="M" />
            </Card>
          ))}
        </View>

        {/* conquered */}
        <View style={{ gap: space.m }}>
          <SectionHeader title="Cumes conquistados" action={conquered.length ? undefined : 'Explorar'} onAction={() => router.push('/summits')} />
          {conquered.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.m }}>
              {[...conquered].reverse().map((id) => {
                const l = getLandmark(id);
                return l ? <LandmarkTile key={id} landmark={l} width={140} height={184} done onPress={() => router.push(`/landmark/${id}`)} /> : null;
              })}
            </ScrollView>
          ) : (
            <Card>
              <Txt variant="callout" tone="secondary">
                Seu primeiro cume vai aparecer aqui. {LANDMARKS.length} lugares reais esperando por você.
              </Txt>
            </Card>
          )}
        </View>

        {/* achievements */}
        <View style={{ gap: space.m }}>
          <SectionHeader title="Medalhas" action={`${unlocked.length}/${ACHIEVEMENTS.length}`} onAction={() => router.push('/achievements')} />
          <Card onPress={() => router.push('/achievements')}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {preview.map((a) => (
                <Badge key={a.id} a={a} unlocked={!!achievements[a.id]} size={58} />
              ))}
            </View>
          </Card>
        </View>

        {/* records */}
        <View style={{ gap: space.m }}>
          <SectionHeader title="Recordes" action="Estatísticas" onAction={() => router.push('/stats')} />
          <Card padded={false}>
            {prs.map((r, i) => (
              <View key={r.key}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.l }}>
                  <Txt variant="label" tone="secondary">
                    {r.label}
                  </Txt>
                  <Txt variant="statS" tone={r.timeSec ? 'label' : 'tertiary'}>
                    {r.timeSec ? duration(r.timeSec) : '—'}
                  </Txt>
                </View>
                {i < prs.length - 1 ? <Divider inset={space.l} /> : null}
              </View>
            ))}
          </Card>
        </View>

        <Group>
          <ListRow icon="postcard" title="Cartões-postais" value={`${Object.keys(postcards).length}`} chevron onPress={() => router.push('/postcards')} />
          <Divider inset={58} />
          <ListRow icon="download" title="Importar atividades" chevron onPress={() => router.push('/import')} />
          <Divider inset={58} />
          <ListRow icon="health" title={nativeHealthName} value={p.health.enabled ? 'Conectado' : 'Desligado'} chevron onPress={() => router.push('/settings')} />
          <Divider inset={58} />
          <ListRow icon="gear" title="Ajustes" chevron onPress={() => router.push('/settings')} />
        </Group>
      </View>
    </ScrollView>
  );
}
