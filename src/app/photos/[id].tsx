import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, useWindowDimensions, View } from 'react-native';

import { Button, Icon, PressableScale, Txt } from '@/components/ui';
import { duration } from '@/domain/format';
import type { ActivityPhoto } from '@/domain/types';
import { activitySpanMs, deletePhotoFile, suggestedPhotos } from '@/services/photos';
import { useActivities } from '@/store/activities';
import { uid } from '@/store/storage';
import { radius, space, useColors } from '@/theme';
import { t } from '@/i18n';

/** EXIF "2026:12:10 07:42:13" (local time) → ms */
function exifTime(exif: Record<string, unknown> | null | undefined): number | null {
  const raw = (exif?.DateTimeOriginal ?? exif?.DateTime) as string | undefined;
  const m = raw?.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime();
}

/** Photos of one activity: the ones in the replay, and library suggestions from that time. */
export default function ActivityPhotos() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const a = useActivities((s) => s.items.find((x) => x.id === id));
  const [suggested, setSuggested] = useState<ActivityPhoto[] | 'denied' | null>(null);

  const startedAt = a?.startedAt;
  useEffect(() => {
    const act = useActivities.getState().items.find((x) => x.id === id);
    if (!act) return;
    suggestedPhotos(act)
      .then(setSuggested)
      .catch(() => setSuggested([]));
  }, [id, startedAt]);

  if (!a) return null;
  const photos = [...(a.photos ?? [])].sort((x, y) => x.t - y.t);
  const inReplay = new Set(photos.map((p) => p.id));
  const fresh = Array.isArray(suggested) ? suggested.filter((p) => !inReplay.has(p.id)) : [];
  const tile = (width - space.l * 2 - space.s * 2) / 3;

  const setPhotos = (next: ActivityPhoto[]) => useActivities.getState().update(a.id, { photos: next.length ? next : undefined });
  const add = (p: ActivityPhoto) => setPhotos([...photos, p]);
  const remove = (p: ActivityPhoto) => {
    deletePhotoFile(p);
    setPhotos(photos.filter((x) => x.id !== p.id));
  };

  const pickOther = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, exif: true, quality: 1 });
    if (r.canceled) return;
    const span = activitySpanMs(a);
    const picked = r.assets.map((x, i): ActivityPhoto => {
      const at = exifTime(x.exif);
      // no date (screenshots, edits): spread them along the route
      const ts = at != null ? Math.max(0, Math.min(span, at - a.startedAt)) : Math.round((span * (i + 1)) / (r.assets.length + 1));
      return { id: x.assetId ? `ph://${x.assetId}` : uid(), uri: x.assetId ? `ph://${x.assetId}` : x.uri, t: ts, width: x.width, height: x.height, source: 'library' };
    });
    setPhotos([...photos, ...picked.filter((p) => !inReplay.has(p.id))]);
  };

  const thumb = (p: ActivityPhoto, action: 'add' | 'remove') => (
    <PressableScale
      key={p.id}
      onPress={() => (action === 'add' ? add(p) : remove(p))}
      accessibilityLabel={action === 'add' ? t('photos.add') : t('photos.remove')}
      scaleTo={0.95}
      style={{ width: tile, height: tile, borderRadius: radius.tag, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: c.tertiaryFill }}
    >
      <Image source={{ uri: p.uri }} style={{ flex: 1, opacity: action === 'add' ? 0.75 : 1 }} contentFit="cover" recyclingKey={p.id} />
      <View style={{ position: 'absolute', left: 6, bottom: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: 'rgba(0,0,0,0.6)' }}>
        <Txt mono variant="caption" tone="white">
          {duration(p.t / 1000)}
        </Txt>
      </View>
      <View style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: action === 'add' ? c.accent : 'rgba(0,0,0,0.6)' }}>
        <Icon name={action === 'add' ? 'plus' : 'close'} size={11} color={action === 'add' ? c.onAccent : '#FFFFFF'} weight="bold" />
      </View>
    </PressableScale>
  );

  return (
    <ScrollView style={{ backgroundColor: c.groupedBackground }} contentContainerStyle={{ padding: space.l, gap: space.xl, paddingBottom: 60 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt variant="title2" style={{ flex: 1 }}>
          {t('photos.title')}
        </Txt>
        <PressableScale onPress={() => router.back()} accessibilityLabel={t('common.close')} scaleTo={0.9} style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="close" size={12} color={c.label} weight="bold" />
        </PressableScale>
      </View>

      <View style={{ gap: space.m }}>
        <Txt variant="label" tone="tertiary">
          {t('photos.inReplay', { n: photos.length })}
        </Txt>
        {photos.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{photos.map((p) => thumb(p, 'remove'))}</View>
        ) : (
          <Txt variant="subhead" tone="secondary">
            {t('photos.hint')}
          </Txt>
        )}
      </View>

      <View style={{ gap: space.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Icon name="sparkles" size={14} color={c.accent} />
          <Txt variant="label" tone="tertiary">
            {t('photos.suggested')}
          </Txt>
        </View>
        {suggested === null ? (
          <ActivityIndicator color={c.accent} style={{ alignSelf: 'flex-start' }} />
        ) : suggested === 'denied' ? (
          <View style={{ gap: space.s }}>
            <Txt variant="subhead" tone="secondary">
              {t('photos.denied')}
            </Txt>
            <Button label={t('photos.openSettings')} variant="secondary" size="md" full={false} onPress={() => Linking.openSettings()} />
          </View>
        ) : fresh.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{fresh.map((p) => thumb(p, 'add'))}</View>
        ) : (
          <Txt variant="subhead" tone="secondary">
            {t('photos.none')}
          </Txt>
        )}
      </View>

      <Button label={t('photos.pickOther')} icon="photo" variant="secondary" onPress={pickOther} />
    </ScrollView>
  );
}
