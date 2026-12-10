import { router, useLocalSearchParams } from 'expo-router';
import { Alert, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LandmarkScene } from '@/components/three/LandmarkScene';
import { Button, Card, Icon, PressableScale, ProgressBar, SectionHeader, Txt } from '@/components/ui';
import { getLandmark, KIND_LABEL } from '@/data/landmarks';
import { startJourney } from '@/domain/engine';
import { meters, num, pct, shortDate } from '@/domain/format';
import { difficulty, etaLabel, isVertical, journeyKm, kmForUnits, nextCheckpointIndex } from '@/domain/journey';
import { shareChallenge } from '@/services/share';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { toast } from '@/store/ui';
import { radius, space, useColors } from '@/theme';

export default function LandmarkDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const l = getLandmark(id);
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const units = useProfile((s) => s.units);
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const jp = useJourney((s) => (id ? s.journeys[id] : undefined));
  const currentId = useJourney((s) => s.currentId);
  const current = useJourney((s) => (s.currentId ? s.journeys[s.currentId] : undefined));

  if (!l) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.groupedBackground }}>
        <Txt tone="secondary">Esse lugar não existe (ainda).</Txt>
      </View>
    );
  }

  const isCurrent = currentId === l.id && !jp?.completedAt;
  const done = !!jp?.completedAt;
  const progress = jp ? jp.progress : 0;
  const frac = Math.min(1, progress / l.total);
  const km = journeyKm(l, scale);
  const remainingKm = kmForUnits(l.total - progress, l, scale);
  const ni = nextCheckpointIndex(l, progress);
  const sky: [string, string] = c.scheme === 'dark' ? ['#000000', '#141A23'] : ['#F2F2F7', '#FBEEE3'];
  const vertical = isVertical(l);

  const begin = () => {
    const doStart = () => {
      startJourney(l.id, { restart: done });
      toast({ icon: 'flag', title: `Rumo ao ${l.name}`, message: 'Toda atividade agora conta para esta jornada.' });
      router.dismissTo('/');
    };
    const curL = getLandmark(current?.id);
    if (current && curL && !current.completedAt && current.id !== l.id && current.progress > 0) {
      Alert.alert(
        `Trocar de jornada?`,
        `Seu progresso no ${curL.name} (${pct(current.progress / curL.total)}) fica guardado e você pode voltar quando quiser.`,
        [
          { text: 'Cancelar', style: 'cancel' },
          { text: 'Trocar', onPress: doStart },
        ],
      );
    } else doStart();
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.groupedBackground }}>
      <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <LandmarkScene landmark={l} progress={done ? 1 : frac} height={Math.min(height * 0.58, width * 1.25)} sky={sky} shiftY={0.06} />
        <View style={{ paddingHorizontal: space.l, gap: space.xl, marginTop: -space.xl }}>
          <View style={{ gap: space.xs }}>
            <Txt variant="caption" tone="accent" weight="700" style={{ letterSpacing: 1.2 }}>
              {KIND_LABEL[l.kind].toUpperCase()} · {l.place.toUpperCase()}
            </Txt>
            <Txt variant="largeTitle">{l.name}</Txt>
            <Txt variant="body" tone="secondary">
              {l.blurb}
            </Txt>
          </View>

          <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {[
              [vertical ? 'Altura' : 'Distância', meters(l.total, units)],
              ['Jornada', `${num(km, km < 10 ? 1 : 0)} km`],
              ['No seu ritmo', etaLabel(km, weeklyKm)],
              ['Nível', difficulty(l, scale).label],
            ].map(([k, v]) => (
              <View key={k} style={{ gap: 2, flexShrink: 1 }}>
                <Txt variant="caption" tone="secondary" numberOfLines={1}>
                  {k}
                </Txt>
                <Txt variant="headline" tabular numberOfLines={1}>
                  {v}
                </Txt>
              </View>
            ))}
          </Card>

          {jp && progress > 0 ? (
            <Card style={{ gap: space.m }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Txt variant="headline">{done ? `Conquistado em ${shortDate(jp.completedAt!)}` : isCurrent ? 'Sua subida' : 'Jornada pausada'}</Txt>
                <Txt variant="headline" tone="accent" tabular>
                  {pct(done ? 1 : frac)}
                </Txt>
              </View>
              <ProgressBar value={done ? 1 : frac} />
              {!done ? (
                <Txt variant="footnote" tone="secondary">
                  {meters(progress, units)} de {meters(l.total, units)} · faltam ≈ {num(remainingKm, 1)} km de movimento
                </Txt>
              ) : null}
            </Card>
          ) : null}

          {/* checkpoints */}
          <View style={{ gap: space.m }}>
            <SectionHeader title="Marcos do caminho" />
            <Card padded={false} style={{ paddingVertical: space.s }}>
              {[...l.checkpoints].reverse().map((cp, ri) => {
                const i = l.checkpoints.length - 1 - ri;
                const reached = progress >= cp.at - 1e-6 && progress > 0;
                const isNext = !done && i === ni && (isCurrent || progress > 0);
                const last = ri === l.checkpoints.length - 1;
                return (
                  <PressableScale
                    key={`${cp.name}${i}`}
                    scaleTo={reached ? 0.98 : 1}
                    disabled={!reached}
                    onPress={() => router.push(`/checkpoint/${l.id}/${i}`)}
                    style={{ flexDirection: 'row', gap: space.m, paddingHorizontal: space.l }}
                  >
                    <View style={{ alignItems: 'center', width: 24 }}>
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          marginTop: 12,
                          backgroundColor: reached ? c.accent : 'transparent',
                          borderWidth: reached ? 0 : 2,
                          borderColor: isNext ? c.accent : c.gray3,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {reached ? <Icon name="check" size={10} color="#FFFFFF" weight="bold" /> : null}
                      </View>
                      {!last ? <View style={{ flex: 1, width: 2, backgroundColor: reached ? c.accent : c.gray5, marginTop: 2 }} /> : null}
                    </View>
                    <View style={{ flex: 1, paddingVertical: space.m, gap: 2 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
                        <Txt variant="headline" style={{ flexShrink: 1 }} tone={reached || isNext ? 'label' : 'secondary'}>
                          {cp.name}
                        </Txt>
                        <Txt variant="subhead" tone={isNext ? 'accent' : 'secondary'} tabular numberOfLines={1} style={{ flexShrink: 0 }}>
                          {meters(cp.at, units)}
                        </Txt>
                      </View>
                      <Txt variant="footnote" tone="secondary" numberOfLines={reached ? 1 : 2}>
                        {reached ? 'Toque para ver o cartão-postal' : isNext ? `Próximo · faltam ${meters(cp.at - progress, units)}` : cp.fact}
                      </Txt>
                    </View>
                  </PressableScale>
                );
              })}
            </Card>
          </View>

          {/* facts */}
          <View style={{ gap: space.m }}>
            <SectionHeader title="Você sabia?" />
            {l.facts.map((f, i) => (
              <Card key={i} style={{ flexDirection: 'row', gap: space.m }}>
                <Icon name="bulb" size={18} color={c.accent} />
                <Txt variant="callout" style={{ flex: 1 }}>
                  {f}
                </Txt>
              </Card>
            ))}
          </View>

          <Card style={{ gap: space.m }} onPress={() => shareChallenge(l, 30)}>
            <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
              <View style={{ width: 44, height: 44, borderRadius: radius.tile, borderCurve: 'continuous', backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="swords" size={20} color={c.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="headline">Desafie um amigo</Txt>
                <Txt variant="footnote" tone="secondary">
                  Envie um link: quem chega primeiro ao topo em 30 dias?
                </Txt>
              </View>
              <Icon name="share" size={18} color={c.accent} />
            </View>
          </Card>
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), backgroundColor: c.groupedBackground }}>
        {isCurrent ? (
          <Button label="Continuar subindo" icon="play" onPress={() => router.push('/run/setup')} />
        ) : done ? (
          <Button label="Subir de novo" icon="repeat" variant="secondary" onPress={begin} />
        ) : (
          <Button label={jp && progress > 0 ? 'Retomar esta jornada' : 'Começar esta jornada'} icon="flag" haptic="medium" onPress={begin} />
        )}
      </View>
    </View>
  );
}
