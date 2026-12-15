import * as Linking from 'expo-linking';
import { Share } from 'react-native';

import { getLandmark } from '@/data/landmarks';
import { seasonInstanceById, seasonTitle } from '@/domain/seasons';
import type { Landmark } from '@/domain/types';
import { t } from '@/i18n';
import { useProfile } from '@/store/profile';

import { inviteLink } from './cloudGroups';

/** Challenge link (no account needed): cume://challenge?l=everest&from=Ana&d=30 */
export function challengeUrl(l: Landmark, days: number) {
  const from = useProfile.getState().name || t('share.aFriend');
  return Linking.createURL('/challenge', { queryParams: { l: l.id, from, d: String(days) } });
}

export async function shareChallenge(l: Landmark, days = 30) {
  const url = challengeUrl(l, days);
  const name = useProfile.getState().name;
  await Share.share({
    message: `${name ? t('share.challengeFrom', { name }) : t('share.challengeMe')}: ${t('share.challengeBody', { landmark: l.name, days })} ${url}`,
    url,
  });
}

export async function shareSeason(seasonId: string) {
  const inst = seasonInstanceById(seasonId);
  if (!inst) return;
  await Share.share({ message: t('share.season', { title: seasonTitle(seasonId), landmark: inst.landmark.name }) });
}

export async function shareExpeditionInvite(code: string, name: string, landmarkId: string) {
  const url = inviteLink(code);
  const l = getLandmark(landmarkId);
  await Share.share({
    message: t('share.expedition', { name, landmark: l?.name ?? '', code, url }),
    url,
  });
}
