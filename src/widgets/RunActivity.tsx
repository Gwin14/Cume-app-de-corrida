import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { font, foregroundStyle, lineLimit, monospacedDigit, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';

export type RunActivityProps = {
  title: string;
  distance: string;
  elapsed: string;
  pace: string;
  progress: number;
  next: string;
  status: string;
  startedAt: number;
};

/** Lock Screen + Dynamic Island while a run is recording. */
const RunActivityView = (p: RunActivityProps, env: LiveActivityEnvironment) => {
  'widget';
  const accent = env.isLuminanceReduced ? '#FFFFFF' : '#FF5A1F';
  const paused = p.status !== 'Em andamento';
  const timer = paused ? (
    <Text modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), monospacedDigit()]}>{p.elapsed}</Text>
  ) : (
    <Text
      date={new Date(p.startedAt)}
      dateStyle="timer"
      modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), monospacedDigit()]}
    />
  );
  const pct = `${Math.round(p.progress * 100)}%`;
  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 })]}>
        <HStack spacing={6}>
          <Image systemName="mountain.2.fill" color={accent} size={15} />
          <Text modifiers={[font({ size: 14, weight: 'semibold' }), lineLimit(1)]}>{p.title}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(paused ? '#9BA1AB' : accent)]}>{p.status}</Text>
        </HStack>
        <HStack spacing={18}>
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 28, weight: 'heavy', design: 'rounded' }), monospacedDigit()]}>{p.distance}</Text>
            <Text modifiers={[font({ size: 11 }), foregroundStyle('#9BA1AB')]}>distância</Text>
          </VStack>
          <VStack alignment="leading" spacing={0}>
            {timer}
            <Text modifiers={[font({ size: 11 }), foregroundStyle('#9BA1AB')]}>tempo</Text>
          </VStack>
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 15, weight: 'bold', design: 'rounded' }), monospacedDigit()]}>{p.pace}</Text>
            <Text modifiers={[font({ size: 11 }), foregroundStyle('#9BA1AB')]}>ritmo</Text>
          </VStack>
        </HStack>
        <ProgressView value={p.progress} modifiers={[tint(accent)]} />
        <Text modifiers={[font({ size: 11 }), foregroundStyle('#9BA1AB'), lineLimit(1)]}>{p.next || pct}</Text>
      </VStack>
    ),
    compactLeading: <Image systemName="figure.run" color={accent} />,
    compactTrailing: (
      <Text modifiers={[font({ size: 13, weight: 'bold', design: 'rounded' }), monospacedDigit()]}>{p.distance}</Text>
    ),
    minimal: <Image systemName="mountain.2.fill" color={accent} />,
    expandedLeading: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ leading: 8 })]}>
        <Text modifiers={[font({ size: 24, weight: 'heavy', design: 'rounded' }), monospacedDigit()]}>{p.distance}</Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle('#9BA1AB')]}>distância</Text>
      </VStack>
    ),
    expandedTrailing: (
      <VStack alignment="trailing" spacing={2} modifiers={[padding({ trailing: 8 })]}>
        {timer}
        <Text modifiers={[font({ size: 11 }), foregroundStyle('#9BA1AB')]}>{`${p.pace} /km`}</Text>
      </VStack>
    ),
    expandedBottom: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ horizontal: 8 })]}>
        <HStack>
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>{p.title}</Text>
          <Spacer />
          <Text modifiers={[font({ size: 13, weight: 'bold', design: 'rounded' }), foregroundStyle(accent)]}>{pct}</Text>
        </HStack>
        <ProgressView value={p.progress} modifiers={[tint(accent)]} />
        <Text modifiers={[font({ size: 11 }), foregroundStyle('#9BA1AB'), lineLimit(1)]}>{p.next}</Text>
      </VStack>
    ),
  };
};

export default createLiveActivity<RunActivityProps>('RunActivity', RunActivityView);
