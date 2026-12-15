import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Badge } from '@/components/game/Badge';
import { Card, Icon, PressableScale, ProgressBar, SectionHeader, Stat, Txt } from '@/components/ui';
import { shortDate } from '@/domain/format';
import { ACHIEVEMENTS } from '@/domain/gamification';
import { seasonBadge } from '@/domain/seasons';
import { SEASON_BY_ID } from '@/data/seasons';
import { t } from '@/i18n';
import { useGame } from '@/store/game';
import { radius, space, useColors } from '@/theme';

export default function AchievementsScreen() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const got = useGame((s) => s.achievements);
  const seasonMedals = Object.entries(useGame((s) => s.seasons)).sort((a, b) => b[1] - a[1]);
  const [open, setOpen] = useState<string | null>(null);
  const unlocked = ACHIEVEMENTS.filter((a) => got[a.id]).sort((a, b) => got[b.id] - got[a.id]);
  const locked = ACHIEVEMENTS.filter((a) => !got[a.id]);
  const cols = 3;
  const cell = (width - space.l * 2 - space.m * (cols - 1)) / cols;
  const sel = ACHIEVEMENTS.find((a) => a.id === open);

  const grid = (list: typeof ACHIEVEMENTS) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
      {list.map((a) => (
        <PressableScale
          key={a.id}
          onPress={() => setOpen(open === a.id ? null : a.id)}
          haptic="selection"
          style={{ width: cell, alignItems: 'center', paddingVertical: space.l, borderRadius: radius.card, borderCurve: 'continuous', backgroundColor: open === a.id ? c.accentSoft : c.card, borderWidth: 1, borderColor: open === a.id ? c.accent : c.hairline }}
        >
          <Badge a={a} unlocked={!!got[a.id]} size={58} />
        </PressableScale>
      ))}
    </View>
  );

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.l, paddingBottom: 60 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.l }}>
        <Stat label={t('achievementsScreen.medals')} value={`${unlocked.length}/${ACHIEVEMENTS.length}`} size="L" />
        <View style={{ flex: 1, paddingBottom: 12 }}>
          <ProgressBar value={unlocked.length / ACHIEVEMENTS.length} height={4} />
        </View>
      </View>
      {sel ? (
        <Animated.View key={sel.id} entering={FadeIn.duration(180)} style={{ backgroundColor: c.card, borderRadius: radius.card, borderCurve: 'continuous', padding: space.l, gap: 4, borderWidth: 1, borderColor: c.accent }}>
          <Txt variant="headline">{sel.title}</Txt>
          <Txt variant="callout" tone="secondary">
            {sel.desc}
            {got[sel.id] ? t('achievementsScreen.unlockedOn', { date: shortDate(got[sel.id]) }) : ''}
          </Txt>
        </Animated.View>
      ) : null}
      {unlocked.length ? (
        <>
          <SectionHeader title={t('achievementsScreen.unlocked')} />
          {grid(unlocked)}
        </>
      ) : null}
      <SectionHeader title={t('achievementsScreen.locked')} />
      {grid(locked)}
      <SectionHeader title={t('achievementsScreen.seasons')} action={t('achievementsScreen.seasonsAll')} onAction={() => router.push('/seasons')} />
      <Card onPress={() => router.push('/seasons')} style={{ gap: space.m }}>
        {seasonMedals.length ? (
          seasonMedals.map(([key, at]) => {
            const id = key.slice(0, key.lastIndexOf('-'));
            if (!SEASON_BY_ID[id]) return null;
            return (
              <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <Icon name={SEASON_BY_ID[id].icon} size={18} color={c.accent} />
                <Txt variant="body" style={{ flex: 1 }}>
                  {`${seasonBadge(id)} · ${key.slice(key.lastIndexOf('-') + 1)}`}
                </Txt>
                <Txt variant="label" tone="tertiary">
                  {shortDate(at)}
                </Txt>
              </View>
            );
          })
        ) : (
          <Txt variant="callout" tone="secondary">
            {t('achievementsScreen.seasonsEmpty')}
          </Txt>
        )}
      </Card>
    </ScrollView>
  );
}
