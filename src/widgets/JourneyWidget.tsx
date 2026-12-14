import { Gauge, HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  minimumScaleFactor,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

export type JourneyWidgetProps = {
  landmark: string;
  place: string;
  icon: string;
  progress: number;
  climbed: string;
  total: string;
  next: string;
  streak: number;
  today: string;
  goal: number;
  empty: boolean;
  /** localized, preformatted text: widgets run without the app's i18n */
  climbedLine: string;
  streakLabel: string;
  streakLine: string;
  lPick: string;
  lTapToOpen: string;
  lInlineEmpty: string;
  lTodayGoal: string;
};

const JourneyWidgetView = (p: JourneyWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const accent = '#D4FF3A';
  const bg = '#0A0A0A';
  const secondary = '#8E8E8E';
  const pct = `${Math.round(Math.max(0, Math.min(1, p.progress)) * 100)}%`;
  const url = 'cume://';

  if (env.widgetFamily === 'accessoryCircular') {
    return (
      <Gauge value={p.progress} modifiers={[gaugeStyle('circularCapacity'), widgetURL(url)]}>
        <Text modifiers={[font({ size: 12, weight: 'bold', design: 'rounded' })]}>{pct}</Text>
      </Gauge>
    );
  }
  if (env.widgetFamily === 'accessoryInline') {
    return <Text modifiers={[widgetURL(url)]}>{p.empty ? p.lInlineEmpty : `${p.landmark} · ${pct}`}</Text>;
  }
  if (env.widgetFamily === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[widgetURL(url)]}>
        <Text modifiers={[font({ size: 13, weight: 'bold', design: 'rounded' }), lineLimit(1)]}>{p.landmark}</Text>
        <ProgressView value={p.progress} />
        <Text modifiers={[font({ size: 11 }), lineLimit(1)]}>{p.next || `${p.climbed} de ${p.total}`}</Text>
      </VStack>
    );
  }

  if (p.empty) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={[containerBackground(bg, 'widget'), widgetURL(url)]}>
        <Image systemName="mountain.2.fill" color={accent} size={22} />
        <Spacer />
        <Text modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), foregroundStyle('#FFFFFF')]}>
          {p.lPick}
        </Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(secondary)]}>{p.lTapToOpen}</Text>
      </VStack>
    );
  }

  const header = (
    <HStack spacing={6}>
      <Image systemName={p.icon as 'mountain.2.fill'} color={accent} size={14} />
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(secondary), lineLimit(1)]}>{p.landmark}</Text>
    </HStack>
  );

  const progressBlock = (
    <VStack alignment="leading" spacing={4}>
      <Text modifiers={[font({ size: 34, weight: 'heavy', design: 'rounded' }), foregroundStyle('#FFFFFF'), minimumScaleFactor(0.6)]}>
        {pct}
      </Text>
      <ProgressView value={p.progress} modifiers={[tint(accent)]} />
      <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(secondary), lineLimit(1)]}>
        {p.climbedLine}
      </Text>
    </VStack>
  );

  if (env.widgetFamily === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={6} modifiers={[containerBackground(bg, 'widget'), widgetURL(url)]}>
        {header}
        <Spacer />
        {progressBlock}
        <HStack spacing={4}>
          <Image systemName="flame.fill" color={accent} size={11} />
          <Text modifiers={[font({ size: 11, weight: 'bold', design: 'rounded' }), foregroundStyle(accent)]}>
            {p.streakLabel}
          </Text>
        </HStack>
      </VStack>
    );
  }

  // systemMedium / systemLarge
  return (
    <HStack spacing={16} modifiers={[containerBackground(bg, 'widget'), widgetURL(url)]}>
      <VStack alignment="leading" spacing={6}>
        {header}
        <Spacer />
        {progressBlock}
        <Text modifiers={[font({ size: 11 }), foregroundStyle(secondary), lineLimit(2)]}>{p.next}</Text>
      </VStack>
      <VStack spacing={10} modifiers={[frame({ width: 92 })]}>
        <Gauge value={p.goal} modifiers={[gaugeStyle('circularCapacity'), tint(accent)]}>
          <Text modifiers={[font({ size: 11, weight: 'bold', design: 'rounded' })]}>{p.today}</Text>
        </Gauge>
        <Text modifiers={[font({ size: 10 }), foregroundStyle(secondary)]}>{p.lTodayGoal}</Text>
        <HStack spacing={4}>
          <Image systemName="flame.fill" color={accent} size={13} />
          <Text modifiers={[font({ size: 15, weight: 'heavy', design: 'rounded' }), foregroundStyle(accent)]}>{`${p.streak}`}</Text>
        </HStack>
      </VStack>
    </HStack>
  );
};

export default createWidget<JourneyWidgetProps>('JourneyWidget', JourneyWidgetView, {
  landmark: 'Cume',
  place: '',
  icon: 'mountain.2.fill',
  progress: 0,
  climbed: '0 m',
  total: '0 m',
  next: '',
  streak: 0,
  today: '0 km',
  goal: 0,
  empty: true,
  climbedLine: '',
  streakLabel: '',
  streakLine: '',
  lPick: 'Cume',
  lTapToOpen: '',
  lInlineEmpty: 'Cume',
  lTodayGoal: '',
});
