export type ActivityType = 'run' | 'walk' | 'hike' | 'treadmill' | 'stairs';
export type ActivitySource =
  | 'app'
  | 'apple-health'
  | 'health-connect'
  | 'gpx'
  | 'tcx'
  | 'manual'
  | 'demo';

export interface RoutePoint {
  lat: number;
  lng: number;
  /** meters above sea level */
  alt?: number;
  /** ms since activity start */
  t: number;
}

export interface Split {
  index: number;
  /** split length in meters (last split can be partial) */
  meters: number;
  durationSec: number;
  elevGainM: number;
}

export interface Activity {
  id: string;
  type: ActivityType;
  source: ActivitySource;
  title: string;
  startedAt: number;
  durationSec: number;
  distanceM: number;
  elevationGainM: number;
  route?: RoutePoint[];
  splits?: Split[];
  calories?: number;
  externalId?: string;
  /** journey units credited (meters climbed, or meters travelled for crossings) */
  credit: number;
  landmarkId?: string;
  ghost?: { againstId: string; deltaSec: number; won: boolean };
  notes?: string;
}

/* ---------- Landmarks ---------- */

export type LandmarkKind = 'mountain' | 'building' | 'monument' | 'crossing';
export type Region = 'brasil' | 'americas' | 'europa' | 'asia' | 'africa';

export interface Checkpoint {
  /** meters of height (vertical) or meters of distance (crossing) */
  at: number;
  name: string;
  fact: string;
}

export type MountainStyle = 'pyramid' | 'volcano' | 'horn' | 'massif' | 'dome' | 'hills' | 'loaf' | 'table';

export interface LoftPart {
  /** [y (0..1 of total height), circumradius (scene units)] */
  profile: [number, number][];
  sides?: number;
  lobes?: number;
  lobeAmp?: number;
  /** radians of twist across the part */
  twist?: number;
  /** base rotation in radians */
  rot?: number;
  /** x stretch (rectangular plans) */
  aspect?: number;
  /** position offset at part start / end (legs leaning inward) */
  offset?: [[number, number], [number, number]];
}

export interface Extra {
  /** 'clock' puts a face on each of the 4 sides: r = face radius, d = distance from the axis */
  type: 'cyl' | 'cone' | 'box' | 'torus' | 'clock';
  /** base y (0..1) */
  y: number;
  h?: number;
  r?: number;
  w?: number;
  d?: number;
  x?: number;
  z?: number;
  /** cylinder segments */
  seg?: number;
  /** own flat color (detail parts that don't fill with progress) */
  color?: string;
}

export type ShapeSpec =
  | {
      kind: 'mountain';
      style: MountainStyle;
      seed: number;
      /** fraction of height where snow starts (>1 = none) */
      snow: number;
      rough: number;
      palette: 'alpine' | 'tropical' | 'desert' | 'volcanic' | 'savanna';
      water?: boolean;
      statue?: 'christ';
    }
  | {
      kind: 'loft';
      parts: LoftPart[];
      extras?: Extra[];
      color: string;
      metal?: number;
      rough?: number;
      wire?: boolean;
      tilt?: number;
      twin?: number;
    }
  | { kind: 'statue'; variant: 'liberty' }
  | { kind: 'bridge'; variant: 'suspension' | 'beam' }
  | {
      kind: 'trail';
      seed: number;
      end: 'ruins' | 'stadium' | 'cathedral';
      palette: 'andes' | 'mediterranean' | 'meseta';
    };

export interface Landmark {
  id: string;
  name: string;
  kind: LandmarkKind;
  place: string;
  region: Region;
  /** total of the journey: meters of height, or meters of distance for crossings */
  total: number;
  /** display height in meters when different from total (e.g. building) */
  blurb: string;
  facts: string[];
  checkpoints: Checkpoint[];
  shape: ShapeSpec;
}
