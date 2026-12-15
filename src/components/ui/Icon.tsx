import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

/** SF Symbols on iOS, Material Symbols on Android — one family per platform. */
const MAP = {
  flame: ['flame.fill', 'local_fire_department'],
  hourglass: ['hourglass', 'hourglass_top'],
  cloud: ['icloud.fill', 'cloud'],
  crown: ['crown.fill', 'military_tech'],
  mountain: ['mountain.2.fill', 'landscape'],
  run: ['figure.run', 'directions_run'],
  walk: ['figure.walk', 'directions_walk'],
  hike: ['figure.hiking', 'hiking'],
  treadmill: ['figure.run.treadmill', 'directions_run'],
  stairs: ['figure.stairs', 'stairs'],
  climb: ['figure.climbing', 'hiking'],
  building: ['building.2.fill', 'apartment'],
  monument: ['building.columns.fill', 'account_balance'],
  route: ['point.topleft.down.to.point.bottomright.curvepath.fill', 'route'],
  map: ['map.fill', 'map'],
  location: ['location.fill', 'near_me'],
  pin: ['mappin.circle.fill', 'location_on'],
  play: ['play.fill', 'play_arrow'],
  pause: ['pause.fill', 'pause'],
  stop: ['stop.fill', 'stop'],
  close: ['xmark', 'close'],
  chevronRight: ['chevron.right', 'chevron_right'],
  chevronLeft: ['chevron.left', 'chevron_left'],
  chevronDown: ['chevron.down', 'expand_more'],
  check: ['checkmark', 'check'],
  checkCircle: ['checkmark.circle.fill', 'check_circle'],
  lock: ['lock.fill', 'lock'],
  share: ['square.and.arrow.up', 'ios_share'],
  download: ['square.and.arrow.down', 'download'],
  gear: ['gearshape.fill', 'settings'],
  heart: ['heart.fill', 'favorite'],
  health: ['heart.text.square.fill', 'monitor_heart'],
  bolt: ['bolt.fill', 'bolt'],
  timer: ['timer', 'timer'],
  clock: ['clock.fill', 'schedule'],
  speaker: ['speaker.wave.2.fill', 'volume_up'],
  speakerOff: ['speaker.slash.fill', 'volume_off'],
  trophy: ['trophy.fill', 'trophy'],
  medal: ['medal.fill', 'military_tech'],
  flag: ['flag.fill', 'flag'],
  finish: ['flag.checkered', 'sports_score'],
  star: ['star.fill', 'star'],
  plus: ['plus', 'add'],
  minus: ['minus', 'remove'],
  doc: ['doc.fill', 'description'],
  fileImport: ['arrow.down.doc.fill', 'upload_file'],
  arrowUp: ['arrow.up', 'arrow_upward'],
  arrowUpRight: ['arrow.up.right', 'north_east'],
  chart: ['chart.bar.fill', 'bar_chart'],
  calendar: ['calendar', 'calendar_today'],
  bell: ['bell.fill', 'notifications'],
  oxygen: ['lungs.fill', 'pulmonology'],
  person: ['person.crop.circle.fill', 'account_circle'],
  people: ['person.2.fill', 'group'],
  photo: ['photo.fill', 'image'],
  replay: ['play.rectangle.fill', 'slideshow'],
  speed: ['gauge.with.needle.fill', 'speed'],
  sync: ['arrow.triangle.2.circlepath', 'sync'],
  link: ['link', 'link'],
  globe: ['globe.americas.fill', 'public'],
  info: ['info.circle.fill', 'info'],
  trash: ['trash.fill', 'delete'],
  pencil: ['pencil', 'edit'],
  repeat: ['repeat', 'repeat'],
  target: ['target', 'my_location'],
  sun: ['sun.max.fill', 'light_mode'],
  moon: ['moon.fill', 'dark_mode'],
  sunrise: ['sunrise.fill', 'wb_twilight'],
  gift: ['gift.fill', 'redeem'],
  more: ['ellipsis', 'more_horiz'],
  bulb: ['lightbulb.fill', 'lightbulb'],
  stack: ['square.stack.fill', 'stacks'],
  list: ['list.bullet', 'list'],
  refresh: ['arrow.clockwise', 'refresh'],
  postcard: ['photo.on.rectangle.angled', 'photo_library'],
  sticker: ['seal.fill', 'verified'],
  ruler: ['ruler.fill', 'straighten'],
  swords: ['flag.2.crossed.fill', 'sports_score'],
  waveform: ['waveform', 'graphic_eq'],
  wand: ['wand.and.stars', 'auto_fix_high'],
  layers: ['square.3.layers.3d', 'layers'],
  arrowsUpDown: ['arrow.up.and.down', 'height'],
  barometer: ['barometer', 'compress'],
  phone: ['iphone', 'smartphone'],
  widget: ['square.grid.2x2.fill', 'widgets'],
  island: ['platter.filled.top.iphone', 'notifications_active'],
  shoe: ['shoe.fill', 'steps'],
  watch: ['applewatch', 'watch'],
  camera: ['camera.fill', 'photo_camera'],
  bag: ['backpack.fill', 'backpack'],
  sparkles: ['sparkles', 'auto_awesome'],
} as const satisfies Record<string, readonly [string, string]>;

export type IconName = keyof typeof MAP;

export function Icon({
  name,
  size = 20,
  color,
  weight = 'semibold',
  style,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
  weight?: SymbolViewProps['weight'];
  style?: StyleProp<ViewStyle>;
}) {
  const [ios, android] = MAP[name];
  return (
    <SymbolView
      name={{ ios, android, web: android } as SymbolViewProps['name']}
      size={size}
      tintColor={color as string}
      weight={weight}
      resizeMode="scaleAspectFit"
      style={[{ width: size, height: size }, style]}
    />
  );
}

export function iconSf(name: IconName) {
  return MAP[name][0];
}
export function iconMd(name: IconName) {
  return MAP[name][1];
}
