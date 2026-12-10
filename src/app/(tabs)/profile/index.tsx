import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { Badge } from '@/components/game/Badge';
import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { Card, Divider, Group, Icon, ListRow, PressableScale, ProgressBar, SectionHeader, Txt } from '@/components/ui';
import { getLandmark, LANDMARKS } from '@/data/landmarks';
import { heightEquivalent } from '@/domain/compare';
import { distLabel, duration, durationWords, meters, num } from '@/domain/format';
import { ACHIEVEMENTS, lifetimeAltitude, personalRecords, rankFor } from '@/domain/gamification';
import { totals } from '@/domain/stats';
import { nativeHealthName } from '@/services/health';
import { useActivities } from '@/store/activities';
import { useGame } from '@/store/game';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { space, useColors } from '@/theme';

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
  const prs = useMemo(() => personalRecords(items.filter((a) => a.type === 'run' || a.type === 'treadmill')), [items]);
  const unlocked = ACHIEVEMENTS.filter((a) => achievements[a.id]).sort((a, b) => achievements[b.id] - achievements[a.id]);
  const preview = [...unlocked, ...ACHIEVEMENTS.filter((a) => !achievements[a.id])].slice(0, 4);

  return (
    <>
      <Stack.Screen
        options={{
          title: p.name || 'Você',
          headerRight: () => (
            <PressableScale onPress={() => router.push('/settings')} hitSlop={10} scaleTo={0.9} accessibilityLabel="Ajustes" style={{ padding: 6 }}>
              <Icon name="gear" size={20} color={c.accent} />
            </PressableScale>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, paddingBottom: 120, gap: space.xl }}>
        {/* rank */}
        <Card style={{ gap: space.m, backgroundColor: c.night }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt variant="caption" weight="700" style={{ color: c.accent, letterSpacing: 1.2 }}>
              NÍVEL {rank.level}
            </Txt>
            <Icon name="mountain" size={18} color={c.accent} />
          </View>
          <Txt variant="title1" tone="white">
            {rank.title}
          </Txt>
          <View>
            <Txt variant="title3" tone="white" tabular>
              {meters(alt, p.units)} acumulados
            </Txt>
            <Txt variant="footnote" style={{ color: 'rgba(255,255,255,0.6)' }}>
              Isso equivale a {heightEquivalent(alt)}.
            </Txt>
          </View>
          <ProgressBar value={rank.progress} track="rgba(255,255,255,0.14)" />
          <Txt variant="footnote" style={{ color: 'rgba(255,255,255,0.6)' }}>
            {rank.next ? `Faltam ${meters(rank.next.min - alt, p.units)} para ${rank.next.title}` : 'Você chegou ao topo dos níveis.'}
          </Txt>
        </Card>

        {/* totals */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
          {[
            ['Distância', distLabel(t.m, p.units, 0)],
            ['Atividades', num(t.n)],
            ['Tempo', durationWords(t.sec)],
            ['Melhor sequência', `${best} ${best === 1 ? 'dia' : 'dias'}`],
          ].map(([k, v]) => (
            <Card key={k} style={{ width: (width - space.l * 2 - space.m) / 2, gap: 2 }}>
              <Txt variant="caption" tone="secondary">
                {k}
              </Txt>
              <Txt variant="title3" tabular numberOfLines={1}>
                {v}
              </Txt>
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
                return l ? <LandmarkTile key={id} landmark={l} width={132} height={168} done onPress={() => router.push(`/landmark/${id}`)} /> : null;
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
          <SectionHeader title="Conquistas" action={`${unlocked.length}/${ACHIEVEMENTS.length}`} onAction={() => router.push('/achievements')} />
          <Card onPress={() => router.push('/achievements')}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {preview.map((a) => (
                <Badge key={a.id} a={a} unlocked={!!achievements[a.id]} size={56} />
              ))}
            </View>
          </Card>
        </View>

        {/* records */}
        <View style={{ gap: space.m }}>
          <SectionHeader title="Recordes pessoais" action="Estatísticas" onAction={() => router.push('/stats')} />
          <Card padded={false}>
            {prs.map((r, i) => (
              <View key={r.key}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: space.l }}>
                  <Txt variant="body">{r.label}</Txt>
                  <Txt variant="body" weight="600" tabular tone={r.timeSec ? 'label' : 'tertiary'}>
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
      </ScrollView>
    </>
  );
}
