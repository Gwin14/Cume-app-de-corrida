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
  /** headline the user typed for the replay video and share card; unset = automatic */
  videoTitle?: string;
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
  /** equipment used (see store/gear) */
  gearIds?: string[];
  /** device that recorded it, when the source tells (e.g. "Apple Watch de Ana") */
  device?: string;
  /** photos taken during or picked for this activity; shown on the replay */
  photos?: ActivityPhoto[];
  /** pauses, ms since start (recorded in the app) */
  pauses?: { from: number; to: number }[];
  /** wall-clock end (start + moving time + pauses), when known */
  endedAt?: number;
  /** phone pedometer: total steps and a [ms since start, cumulative steps] series */
  steps?: number;
  stepSeries?: [number, number][];
  /** read from Apple Health (watch / chest strap), see services/healthMetrics */
  hr?: HeartRateData;
  dynamics?: RunningDynamics;
  /** last time Apple Health was checked for hr/dynamics */
  healthCheckedAt?: number;
  /** id of the workout written to Apple Health */
  healthWorkoutId?: string;
}

export interface HeartRateData {
  avg: number;
  max: number;
  min: number;
  /** [ms since start, bpm], ≤ ~300 points */
  series: [number, number][];
  /** where it came from, e.g. "Apple Watch de Ana" */
  source?: string;
}

/** Averages from Apple Watch running metrics (iOS 16+). */
export interface RunningDynamics {
  powerW?: number;
  strideM?: number;
  verticalOscillationCm?: number;
  groundContactMs?: number;
}

export interface ActivityPhoto {
  id: string;
  /** file:// copy owned by the app, or ph:// asset from the photo library */
  uri: string;
  /** ms since activity start */
  t: number;
  lat?: number;
  lng?: number;
  width?: number;
  height?: number;
  source: 'camera' | 'library';
}

/* ---------- Gear ---------- */

export type GearKind = 'shoes' | 'watch' | 'other';

export interface Gear {
  id: string;
  kind: GearKind;
  name: string;
  /** start counting from this day (activities before it are not auto-tagged) */
  since: number;
  /** activity types this gear is added to automatically */
  defaultFor: ActivityType[];
  /** device name reported by Apple Health, for watches */
  device?: string;
  /** distance alert, in meters (shoes) */
  limitM?: number;
  retired?: boolean;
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
  /**
   * 'clock' puts a face on each of the 4 sides: r = face radius, d = distance from the axis.
   * 'roof' is a gable (triangular prism): w = span (x), d = length (z), h = ridge height.
   * 'ring' repeats `of` n times on a circle of radius r (columns, pinnacles): w = element radius / size.
   */
  type: 'cyl' | 'cone' | 'box' | 'torus' | 'clock' | 'roof' | 'ring';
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
  /** rotation around the vertical axis, radians */
  rotY?: number;
  /** 'ring': element count and shape */
  n?: number;
  of?: 'cyl' | 'cone' | 'box';
  /** twin-tower shapes: place once, not once per tower */
  shared?: boolean;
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
  /** ISO 3166 countries it belongs to: drives "near you" ordering by device region */
  countries: string[];
  /** only reachable through this season (data/seasons.ts) — hidden from the catalog */
  season?: string;
}
