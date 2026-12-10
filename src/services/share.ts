import * as Linking from 'expo-linking';
import { Share } from 'react-native';

import type { Landmark } from '@/domain/types';
import { useProfile } from '@/store/profile';

/** Challenge link (no account needed): cume://challenge?l=everest&from=Ana&d=30 */
export function challengeUrl(l: Landmark, days: number) {
  const from = useProfile.getState().name || 'Um amigo';
  return Linking.createURL('/challenge', { queryParams: { l: l.id, from, d: String(days) } });
}

export async function shareChallenge(l: Landmark, days = 30) {
  const url = challengeUrl(l, days);
  const name = useProfile.getState().name;
  await Share.share({
    message: `${name ? `${name} te desafiou` : 'Te desafio'}: quem chega primeiro ao topo do ${l.name} correndo ou caminhando? ${days} dias. Aceita? ${url}`,
    url,
  });
}
