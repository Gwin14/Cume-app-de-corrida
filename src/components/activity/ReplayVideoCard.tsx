import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, DotGrid, Icon, PressableScale, ProgressBar, Txt } from '@/components/ui';
import { relativeDay } from '@/domain/format';
import { t } from '@/i18n';
import { displayTitle } from '@/services/health';
import { canMakeVideo, readyVideo, replayVideoAvailable, shareReplayVideo, videoKey } from '@/services/replayVideo';
import { requestReplayVideo } from '@/services/pro';
import { useActivities } from '@/store/activities';
import { useProfile } from '@/store/profile';
import { useReplayVideos } from '@/store/replayVideos';
import { radius, space, useColors } from '@/theme';

import { RouteThumb } from './RouteThumb';

const RECENT_MS = 7 * 24 * 3600 * 1000;

/**
 * Home card for the latest activity with a route: one tap renders its 3D
 * replay video in the background while the user does something else; the
 * card shows progress and, once ready, watch / share.
 */
export function ReplayVideoCard() {
  const c = useColors();
  const units = useProfile((s) => s.units);
  const a = useActivities((s) => s.items.find((x) => canMakeVideo(x) && Date.now() - x.startedAt < RECENT_MS));
  const job = useReplayVideos((s) => (a ? s.jobs[a.id] : undefined));
  const dismissed = useReplayVideos((s) => (a ? s.dismissed.includes(a.id) : false));
  const dismiss = useReplayVideos((s) => s.dismiss);

  if (!replayVideoAvailable || !a || dismissed) return null;

  const look = job?.look ?? 'satellite';
  const fresh = job && job.key === videoKey(a, look, units) ? job : undefined;
  const ready = fresh?.status === 'ready' ? readyVideo(a, look) : undefined;
  const rendering = fresh?.status === 'rendering';
  const failed = fresh?.status === 'failed';
  const progress = fresh?.progress ?? 0;
  const openVideo = () => router.push({ pathname: '/replay/[id]', params: { id: a.id, video: '1', look } });

  return (
    <Card padded={false} style={{ overflow: 'hidden' }}>
      <View style={{ padding: space.l + 2, gap: space.l }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.tile,
              borderCurve: 'continuous',
              backgroundColor: c.elevated,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            <DotGrid gap={7} dot={0.7} opacity={0.18} />
            {a.route ? <RouteThumb route={a.route} width={64} height={64} stroke={2.6} /> : null}
            <View style={{ position: 'absolute', right: 4, bottom: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={ready ? 'play' : 'replay'} size={10} color={c.onAccent} />
            </View>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="label" tone="tertiary" numberOfLines={1}>
              {t('replay.cardKicker')} · {relativeDay(a.startedAt).toUpperCase()}
            </Txt>
            <Txt variant="headline" numberOfLines={2}>
              {ready ? t('replay.ready') : t('replay.cardTitle', { title: displayTitle(a) })}
            </Txt>
            <Txt variant="footnote" tone="secondary" numberOfLines={2}>
              {rendering ? t('replay.generatingHint') : ready ? t('replay.readyMsg') : failed ? t('replay.videoFailed') : t('replay.cardHint')}
            </Txt>
          </View>
          {!rendering ? (
            <PressableScale
              onPress={() => dismiss(a.id)}
              accessibilityLabel={t('replay.hideCard')}
              hitSlop={10}
              scaleTo={0.9}
              style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' }}
            >
              <Icon name="close" size={12} color={c.tertiaryLabel} />
            </PressableScale>
          ) : null}
        </View>

        {rendering ? (
          <View style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Txt variant="footnote" weight="600" style={{ flex: 1 }}>
                {t('replay.generating')}
              </Txt>
              <Txt variant="footnote" mono weight="700">
                {Math.round(progress * 100)}%
              </Txt>
            </View>
            <ProgressBar value={progress} height={6} duration={300} />
          </View>
        ) : ready ? (
          <View style={{ flexDirection: 'row', gap: space.m }}>
            <Button label={t('replay.watch')} icon="play" size="sm" variant="secondary" full={false} onPress={openVideo} />
            <Button label={t('common.share')} icon="share" size="sm" variant="secondary" full={false} onPress={() => shareReplayVideo(ready)} />
          </View>
        ) : (
          // secondary on purpose: the lime button on home is "start activity"
          <Button label={failed ? t('replay.retry') : t('replay.generate')} icon="replay" size="sm" variant="secondary" full={false} haptic="light" onPress={() => requestReplayVideo(a.id, look)} />
        )}
      </View>
    </Card>
  );
}
