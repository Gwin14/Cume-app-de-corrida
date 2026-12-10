import { Column, LinearProgressIndicator, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { JourneyWidgetProps } from './JourneyWidget';

const JourneyWidgetView = (p: JourneyWidgetProps, env: WidgetEnvironment) => {
  'widget';
  const accent = '#FF5A1F';
  const dark = env.colorScheme === 'dark';
  const bg = dark ? '#16191F' : '#FFFFFF';
  const fg = dark ? '#FFFFFF' : '#000000';
  const secondary = dark ? '#9BA1AB' : '#6B7079';
  const pct = `${Math.round(Math.max(0, Math.min(1, p.progress)) * 100)}%`;
  if (p.empty) {
    return (
      <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(24), paddingAll(16)]}>
        <Text color={accent} style={{ fontSize: 13, fontWeight: '700' }}>
          Cume
        </Text>
        <Spacer modifiers={[height(8)]} />
        <Text color={fg} style={{ fontSize: 16, fontWeight: '700' }}>
          Escolha sua próxima jornada
        </Text>
      </Column>
    );
  }
  return (
    <Column modifiers={[fillMaxSize(), background(bg), cornerRadius(24), paddingAll(16)]}>
      <Text color={secondary} maxLines={1} style={{ fontSize: 13, fontWeight: '600' }}>
        {p.landmark}
      </Text>
      <Spacer modifiers={[height(6)]} />
      <Row>
        <Text color={fg} style={{ fontSize: 32, fontWeight: '800' }}>
          {pct}
        </Text>
      </Row>
      <Spacer modifiers={[height(6)]} />
      <LinearProgressIndicator progress={p.progress} color={accent} modifiers={[fillMaxWidth()]} />
      <Spacer modifiers={[height(6)]} />
      <Text color={secondary} maxLines={1} style={{ fontSize: 12 }}>
        {`${p.climbed} de ${p.total} · ${p.streak} ${p.streak === 1 ? 'dia' : 'dias'} de sequência`}
      </Text>
    </Column>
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
});
