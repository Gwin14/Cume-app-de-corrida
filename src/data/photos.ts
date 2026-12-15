import type { ActivityType, Landmark, LandmarkKind } from '@/domain/types';

/**
 * Black & white photography (generated with Higgsfield, Soul Cinema).
 * One visual language: high-contrast monochrome, 35mm grain, deep blacks.
 */
export const PHOTOS = {
  heroRidge: require('../../assets/images/photos/hero-ridge.jpg'),
  peak: require('../../assets/images/photos/peak.jpg'),
  tower: require('../../assets/images/photos/tower.jpg'),
  clocktower: require('../../assets/images/photos/clocktower.jpg'),
  bridge: require('../../assets/images/photos/bridge.jpg'),
  run: require('../../assets/images/photos/run.jpg'),
  walk: require('../../assets/images/photos/walk.jpg'),
  hike: require('../../assets/images/photos/hike.jpg'),
  stairs: require('../../assets/images/photos/stairs.jpg'),
  summit: require('../../assets/images/photos/summit.jpg'),
  ridges: require('../../assets/images/photos/ridges.jpg'),
} as const;

export type PhotoKey = keyof typeof PHOTOS;

const KIND_PHOTO: Record<LandmarkKind, PhotoKey> = {
  mountain: 'peak',
  building: 'tower',
  monument: 'clocktower',
  crossing: 'bridge',
};

/** Landmark-specific photo when we have one, otherwise its category photo. */
const LANDMARK_PHOTO: Partial<Record<string, number>> = {
  santiago: require('../../assets/images/photos/lm-santiago.jpg'),
  maratona: require('../../assets/images/photos/lm-maratona.jpg'),
  trilhainca: require('../../assets/images/photos/lm-trilhainca.jpg'),
  rioniteroi: require('../../assets/images/photos/lm-rioniteroi.jpg'),
  goldengate: require('../../assets/images/photos/lm-goldengate.jpg'),
  empire: require('../../assets/images/photos/lm-empire.jpg'),
  petronas: require('../../assets/images/photos/lm-petronas.jpg'),
  taipei101: require('../../assets/images/photos/lm-taipei101.jpg'),
  onewtc: require('../../assets/images/photos/lm-onewtc.jpg'),
  cntower: require('../../assets/images/photos/lm-cntower.jpg'),
  shanghai: require('../../assets/images/photos/lm-shanghai.jpg'),
  skytree: require('../../assets/images/photos/lm-skytree.jpg'),
  pisa: require('../../assets/images/photos/lm-pisa.jpg'),
  piramide: require('../../assets/images/photos/lm-piramide.jpg'),
  liberdade: require('../../assets/images/photos/lm-liberdade.jpg'),
  roraima: require('../../assets/images/photos/lm-roraima.jpg'),
  bandeira: require('../../assets/images/photos/lm-bandeira.jpg'),
  montblanc: require('../../assets/images/photos/lm-montblanc.jpg'),
  matterhorn: require('../../assets/images/photos/lm-matterhorn.jpg'),
  fuji: require('../../assets/images/photos/lm-fuji.jpg'),
  aconcagua: require('../../assets/images/photos/lm-aconcagua.jpg'),
  kilimanjaro: require('../../assets/images/photos/lm-kilimanjaro.jpg'),
  bigben: require('../../assets/images/photos/lm-bigben.jpg'),
  burj: require('../../assets/images/photos/lm-burj.jpg'),
  eiffel: require('../../assets/images/photos/lm-eiffel.jpg'),
  everest: require('../../assets/images/photos/lm-everest.jpg'),
  cristo: require('../../assets/images/photos/lm-cristo.jpg'),
  paodeacucar: require('../../assets/images/photos/lm-paodeacucar.jpg'),
  whitney: require('../../assets/images/photos/lm-whitney.jpg'),
  halfdome: require('../../assets/images/photos/lm-halfdome.jpg'),
  bennevis: require('../../assets/images/photos/lm-bennevis.jpg'),
  snowdon: require('../../assets/images/photos/lm-snowdon.jpg'),
  teide: require('../../assets/images/photos/lm-teide.jpg'),
  mulhacen: require('../../assets/images/photos/lm-mulhacen.jpg'),
  orizaba: require('../../assets/images/photos/lm-orizaba.jpg'),
  huaynapicchu: require('../../assets/images/photos/lm-huaynapicchu.jpg'),
  puydedome: require('../../assets/images/photos/lm-puydedome.jpg'),
  zugspitze: require('../../assets/images/photos/lm-zugspitze.jpg'),
  grossglockner: require('../../assets/images/photos/lm-grossglockner.jpg'),
  etna: require('../../assets/images/photos/lm-etna.jpg'),
  vesuvio: require('../../assets/images/photos/lm-vesuvio.jpg'),
  trecime: require('../../assets/images/photos/lm-trecime.jpg'),
  denali: require('../../assets/images/photos/lm-denali.jpg'),
  ojosdelsalado: require('../../assets/images/photos/lm-ojosdelsalado.jpg'),
  eiger: require('../../assets/images/photos/lm-eiger.jpg'),
  elbrus: require('../../assets/images/photos/lm-elbrus.jpg'),
  sagradafamilia: require('../../assets/images/photos/lm-sagradafamilia.jpg'),
  colonia: require('../../assets/images/photos/lm-colonia.jpg'),
  montsaintmichel: require('../../assets/images/photos/lm-montsaintmichel.jpg'),
  piramidesol: require('../../assets/images/photos/lm-piramidesol.jpg'),
};

export function hasLandmarkPhoto(id: string) {
  return LANDMARK_PHOTO[id] != null;
}

export function landmarkPhoto(l: Pick<Landmark, 'id' | 'kind'>): number {
  return LANDMARK_PHOTO[l.id] ?? PHOTOS[KIND_PHOTO[l.kind]];
}

export function kindPhoto(kind: LandmarkKind): number {
  return PHOTOS[KIND_PHOTO[kind]];
}

export function activityPhoto(t: ActivityType): number {
  switch (t) {
    case 'walk':
      return PHOTOS.walk;
    case 'hike':
      return PHOTOS.hike;
    case 'stairs':
      return PHOTOS.stairs;
    default:
      return PHOTOS.run;
  }
}
