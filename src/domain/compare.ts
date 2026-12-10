import { LANDMARK_BY_ID } from '@/data/landmarks';

import { num } from './format';

/** Playful equivalences: "3,2 Torres Eiffel empilhadas". */
export function heightEquivalent(m: number): string {
  const refs = [
    { id: 'everest', one: 'Everest', many: 'Everests' },
    { id: 'burj', one: 'Burj Khalifa', many: 'Burj Khalifas' },
    { id: 'eiffel', one: 'Torre Eiffel', many: 'Torres Eiffel' },
    { id: 'cristo', one: 'Corcovado', many: 'Corcovados' },
    { id: 'liberdade', one: 'Estátua da Liberdade', many: 'Estátuas da Liberdade' },
  ];
  for (const r of refs) {
    const h = LANDMARK_BY_ID[r.id]?.total ?? 1;
    const k = m / h;
    if (k >= 1) return `${num(k, k < 10 ? 1 : 0)} ${k < 1.05 ? r.one : r.many}`;
  }
  const k = m / (LANDMARK_BY_ID.liberdade?.total ?? 93);
  return `${num(k * 100)}% de uma Estátua da Liberdade`;
}
