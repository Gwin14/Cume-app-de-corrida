import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { ScreenHeader } from '@/components/app/ScreenHeader';
import { LandmarkTile } from '@/components/landmark/LandmarkTile';
import { SeasonCard } from '@/components/seasons/SeasonCard';
import { Chip, PhotoCard, ProgressBar, SectionHeader, Stat, Txt } from '@/components/ui';
import { CATALOG } from '@/data/landmarks';
import { landmarkPhoto } from '@/data/photos';
import { useSummitLock } from '@/domain/access';
import { meters, pct } from '@/domain/format';
import { etaLabel, journeyKm } from '@/domain/journey';
import { homeRegion, isNear, nearFirst } from '@/domain/region';
import type { Landmark } from '@/domain/types';
import { t } from '@/i18n';
import { flag } from '@/i18n/regions';
import { useJourney } from '@/store/journey';
import { useProfile } from '@/store/profile';
import { space, useColors } from '@/theme';

const FILTERS: { id: string; label: () => string; test: (l: Landmark) => boolean }[] = [
  { id: 'all', label: () => t('summits.all'), test: () => true },
  { id: 'near', label: () => t('summits.near'), test: (l) => isNear(l) },
  { id: 'mountain', label: () => t('summits.mountains'), test: (l) => l.kind === 'mountain' },
  { id: 'building', label: () => t('summits.buildings'), test: (l) => l.kind === 'building' },
  { id: 'monument', label: () => t('summits.monuments'), test: (l) => l.kind === 'monument' },
  { id: 'crossing', label: () => t('summits.crossings'), test: (l) => l.kind === 'crossing' },
];

export default function SummitsScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const [f, setF] = useState('all');
  const journeys = useJourney((s) => s.journeys);
  const currentId = useJourney((s) => s.currentId);
  const conquered = useJourney((s) => s.conquered);
  const scale = useProfile((s) => s.scale);
  const weeklyKm = useProfile((s) => s.weeklyKm);
  const units = useProfile((s) => s.units);
  const tileW = (width - space.l * 2 - space.m) / 2;
  const region = homeRegion();
  const isLocked = useSummitLock();

  const filters = useMemo(() => FILTERS.filter((x) => x.id !== 'near' || CATALOG.some((l) => isNear(l))), []);
  const list = useMemo(() => {
    const test = FILTERS.find((x) => x.id === f)!.test;
    return nearFirst(CATALOG.filter(test).sort((a, b) => journeyKm(a, scale) - journeyKm(b, scale)));
  }, [f, scale]);
  // highlight: landmarks of the device's own country, not yet conquered
  const featured = useMemo(() => nearFirst(CATALOG.filter((l) => region && l.countries.includes(region) && !conquered.includes(l.id))), [region, conquered]);

  const current = currentId ? CATALOG.find((l) => l.id === currentId) : undefined;
  const cur = current ? journeys[current.id] : undefined;
  const showCurrent = current && cur && !cur.completedAt;
  const done = conquered.filter((id) => CATALOG.some((l) => l.id === id)).length;

  const caption = (l: Landmark) => {
    const jp = journeys[l.id];
    const isDone = conquered.includes(l.id);
    const isCurrent = currentId === l.id && !jp?.completedAt;
    return isDone
      ? t('summits.captionDone')
      : isCurrent
        ? t('summits.captionCurrent', { pct: pct((jp?.progress ?? 0) / l.total) })
        : jp && jp.progress > 0
          ? t('summits.captionPaused', { pct: pct(jp.progress / l.total) })
          : etaLabel(journeyKm(l, scale), weeklyKm);
  };

  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ paddingBottom: 140, gap: space.xl }} showsVerticalScrollIndicator={false}>
      <ScreenHeader kicker={t('summits.kicker')} title={t('summits.title')}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.l }}>
          <Stat label={t('summits.conquered')} value={`${done}/${CATALOG.length}`} size="M" />
          <View style={{ flex: 1, paddingBottom: 8 }}>
            <ProgressBar value={done / CATALOG.length} height={4} />
          </View>
        </View>
      </ScreenHeader>

      {showCurrent && current && cur ? (
        <View style={{ paddingHorizontal: space.l }}>
          <PhotoCard
            source={landmarkPhoto(current)}
            height={width * 0.72}
            kicker={t('summits.inProgress')}
            title={current.name}
            subtitle={t('summits.progressLine', { done: meters(cur.progress, units), total: meters(current.total, units), pct: pct(cur.progress / current.total) })}
            footer={<ProgressBar value={cur.progress / current.total} height={5} track="rgba(255,255,255,0.18)" style={{ marginTop: space.s }} />}
            onPress={() => router.push(`/landmark/${current.id}`)}
          />
        </View>
      ) : null}

      <View style={{ paddingHorizontal: space.l }}>
        <SeasonCard compact />
      </View>

      {featured.length && f === 'all' ? (
        <View style={{ gap: space.m }}>
          <View style={{ paddingHorizontal: space.l }}>
            <SectionHeader title={t('summits.nearTitle')} />
            <Txt variant="label" tone="tertiary">
              {t('summits.nearKicker', { flag: region ? flag(region) : '' })}
            </Txt>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.m }}>
            {featured.map((l) => (
              <LandmarkTile
                key={l.id}
                landmark={l}
                width={tileW * 1.25}
                height={tileW * 1.5}
                progress={journeys[l.id] ? journeys[l.id].progress / l.total : 0}
                selected={currentId === l.id && !journeys[l.id]?.completedAt}
                locked={isLocked(l.id)}
                caption={caption(l)}
                onPress={() => router.push(`/landmark/${l.id}`)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s }}>
        {filters.map((x) => (
          <Chip key={x.id} label={x.label()} selected={f === x.id} onPress={() => setF(x.id)} />
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: space.l, flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {list.map((l) => {
          const jp = journeys[l.id];
          const isDone = conquered.includes(l.id);
          const isCurrent = currentId === l.id && !jp?.completedAt;
          return (
            <LandmarkTile
              key={l.id}
              landmark={l}
              width={tileW}
              height={tileW * 1.32}
              progress={jp ? jp.progress / l.total : 0}
              done={isDone}
              selected={isCurrent}
              locked={isLocked(l.id)}
              caption={caption(l)}
              onPress={() => router.push(`/landmark/${l.id}`)}
            />
          );
        })}
        {list.length === 0 ? (
          <Txt variant="callout" tone="secondary">
            {t('summits.empty')}
          </Txt>
        ) : null}
      </View>
    </ScrollView>
  );
}
