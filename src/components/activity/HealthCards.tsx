import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { ProLock } from '@/components/pro/ProLock';
import { Card, Icon, SectionHeader, Txt } from '@/components/ui';
import { duration, num, pace, paceUnit, shortDate, type Units } from '@/domain/format';
import { bestEfforts } from '@/domain/timeline';
import type { Activity, HeartRateData, RunningDynamics } from '@/domain/types';
import { t, tDyn } from '@/i18n';
import { healthName } from '@/services/health';
import { fetchFitnessTrends, ZONES, zoneSeconds, type FitnessTrends } from '@/services/healthMetrics';
import { useHasPro } from '@/store/pro';
import { radius, space, useColors } from '@/theme';

/** Zone colors: grey → lime, the brand's single accent at the top. */
const ZONE_ALPHA = [0.18, 0.32, 0.5, 0.72, 1];

function HrChart({ hr, width, height = 110, maxHr }: { hr: HeartRateData; width: number; height?: number; maxHr: number }) {
  const c = useColors();
  const path = useMemo(() => {
    const s = hr.series;
    if (s.length < 2) return null;
    const t0 = s[0][0];
    const span = Math.max(1, s[s.length - 1][0] - t0);
    const lo = Math.min(hr.min, maxHr * 0.5) - 5;
    const hi = Math.max(hr.max, maxHr * 0.9) + 3;
    const xy = s.map(([t, b]) => [((t - t0) / span) * width, height - 4 - ((b - lo) / (hi - lo)) * (height - 10)]);
    const line = 'M' + xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L');
    return { line, area: `${line}L${width},${height}L0,${height}Z` };
  }, [hr, width, height, maxHr]);
  if (!path) return null;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="hr" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.accent} stopOpacity={0.3} />
          <Stop offset="1" stopColor={c.accent} stopOpacity={0.02} />
        </LinearGradient>
      </Defs>
      <Path d={path.area} fill="url(#hr)" />
      <Path d={path.line} stroke={c.accent} strokeWidth={1.8} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}

export function HeartRateCard({ hr, width, maxHr }: { hr: HeartRateData; width: number; maxHr: number }) {
  const c = useColors();
  const zones = useMemo(() => zoneSeconds(hr, maxHr), [hr, maxHr]);
  const total = zones.reduce((s, x) => s + x, 0) || 1;
  const pro = useHasPro();
  return (
    <View style={{ gap: space.m }}>
      <SectionHeader title={t('healthCards.hr')} />
      <Card style={{ gap: space.l }}>
        <View style={{ flexDirection: 'row' }}>
          {(
            [
              [t('healthCards.avg'), hr.avg],
              [t('healthCards.max'), hr.max],
              [t('healthCards.min'), hr.min],
            ] as const
          ).map(([k, v]) => (
            <View key={k} style={{ flex: 1, gap: 2 }}>
              <Txt variant="label" tone="tertiary">
                {k}
              </Txt>
              <Txt variant="statM">
                {v}
                <Txt variant="footnote" tone="secondary">
                  {' '}
                  bpm
                </Txt>
              </Txt>
            </View>
          ))}
        </View>
        <HrChart hr={hr} width={width} maxHr={maxHr} />
        {pro ? (
        <View style={{ gap: space.s }}>
          {ZONES.map((z, i) => {
            const pct = zones[i] / total;
            return (
              <View key={z.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                <Txt mono variant="caption" weight="700" style={{ width: 22 }}>
                  {z.name}
                </Txt>
                <Txt variant="caption" tone="secondary" style={{ width: 64 }} numberOfLines={1}>
                  {tDyn(`services.zone.${z.key}`)}
                </Txt>
                <View style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: c.tertiaryFill, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(pct > 0 ? 2 : 0, pct * 100)}%`, height: 10, borderRadius: 5, backgroundColor: c.accent, opacity: ZONE_ALPHA[i] }} />
                </View>
                <Txt mono variant="caption" tone="secondary" style={{ width: 44, textAlign: 'right' }}>
                  {zones[i] >= 30 ? duration(zones[i]) : '—'}
                </Txt>
              </View>
            );
          })}
        </View>
        ) : (
          <ProLock text={t('pro.zonesLock')} from="analysis" />
        )}
        <Txt variant="caption" tone="tertiary">
          {t('healthCards.zonesNote', { n: maxHr })}{hr.source ? ` · ${hr.source}` : ''}
        </Txt>
      </Card>
    </View>
  );
}

export function DynamicsCard({ d }: { d: RunningDynamics }) {
  const pro = useHasPro();
  const cells = [
    d.powerW ? [t('healthCards.power'), num(d.powerW), 'W'] : null,
    d.strideM ? [t('healthCards.stride'), num(d.strideM, 2, false), 'm'] : null,
    d.verticalOscillationCm ? [t('healthCards.vOsc'), num(d.verticalOscillationCm, 1, false), 'cm'] : null,
    d.groundContactMs ? [t('healthCards.gct'), num(d.groundContactMs), 'ms'] : null,
  ].filter((x): x is string[] => !!x);
  if (!cells.length) return null;
  if (!pro)
    return (
      <View style={{ gap: space.m }}>
        <SectionHeader title={t('healthCards.dynamics')} />
        <ProLock text={t('pro.dynamicsLock')} from="analysis" />
      </View>
    );
  return (
    <View style={{ gap: space.m }}>
      <SectionHeader title={t('healthCards.dynamics')} />
      <Card style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.l }}>
        {cells.map(([k, v, u]) => (
          <View key={k} style={{ width: '50%', gap: 2 }}>
            <Txt variant="label" tone="tertiary" numberOfLines={1}>
              {k}
            </Txt>
            <Txt variant="statM">
              {v}
              <Txt variant="footnote" tone="secondary">
                {' '}
                {u}
              </Txt>
            </Txt>
          </View>
        ))}
      </Card>
    </View>
  );
}

export function BestEffortsCard({ a, units }: { a: Activity; units: Units }) {
  const c = useColors();
  const efforts = useMemo(() => (a.type === 'stairs' ? [] : bestEfforts(a)), [a]);
  if (efforts.length < 2) return null;
  return (
    <View style={{ gap: space.m }}>
      <SectionHeader title={t('healthCards.bests')} />
      <Card style={{ gap: space.m }}>
        {efforts.map((e) => (
          <View key={e.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ width: 28, height: 28, borderRadius: radius.tag, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="bolt" size={13} color={c.accent} />
            </View>
            <Txt variant="body" style={{ flex: 1 }}>
              {e.label}
            </Txt>
            <Txt mono variant="subhead" weight="700">
              {duration(e.sec)}
            </Txt>
            <Txt mono variant="caption" tone="secondary" style={{ width: 64, textAlign: 'right' }}>
              {pace(e.sec, e.m, units)}
              {paceUnit(units).replace('/', ' /')}
            </Txt>
          </View>
        ))}
      </Card>
    </View>
  );
}

/** VO2 max, resting heart rate and recovery from Apple Health (watch users). */
export function FitnessCard() {
  const c = useColors();
  const pro = useHasPro();
  const [ft, setFt] = useState<FitnessTrends | null>(null);
  useEffect(() => {
    let alive = true;
    fetchFitnessTrends()
      .then((r) => alive && setFt(r))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!ft) return null;
  if (!pro)
    return (
      <View style={{ gap: space.m }}>
        <SectionHeader title={t('healthCards.fitness')} />
        <ProLock text={t('pro.fitnessLock')} from="analysis" />
      </View>
    );
  const vo2Delta = ft.vo2max && ft.vo2max.series.length > 1 ? ft.vo2max.value - ft.vo2max.series[0][1] : 0;
  const cells = [
    ft.vo2max ? { id: 'vo2', k: t('healthCards.vo2'), v: num(ft.vo2max.value, 1, false), u: 'ml/kg·min', note: vo2Delta ? t('healthCards.vo2Delta', { d: `${vo2Delta > 0 ? '+' : ''}${num(vo2Delta, 1, false)}` }) : shortDate(ft.vo2max.at) } : null,
    ft.restingHr ? { id: 'rhr', k: t('healthCards.resting'), v: num(ft.restingHr.value), u: 'bpm', note: t('healthCards.restingAvg', { n: ft.restingHr.avg30 }) } : null,
    ft.recovery ? { id: 'rec', k: t('healthCards.recovery'), v: num(ft.recovery.value), u: 'bpm/min', note: shortDate(ft.recovery.at) } : null,
  ].filter((x) => !!x);
  return (
    <View style={{ gap: space.m }}>
      <SectionHeader title={t('healthCards.fitness')} />
      <Card style={{ gap: space.l }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.l }}>
          {cells.map((x) => (
            <View key={x.k} style={{ width: cells.length === 1 ? '100%' : '50%', gap: 2 }}>
              <Txt variant="label" tone="tertiary">
                {x.k}
              </Txt>
              <Txt variant="statM">
                {x.v}
                <Txt variant="footnote" tone="secondary">
                  {' '}
                  {x.u}
                </Txt>
              </Txt>
              <Txt variant="caption" style={{ color: x.id === 'vo2' && vo2Delta > 0 ? c.accent : c.tertiaryLabel }}>
                {x.note}
              </Txt>
            </View>
          ))}
        </View>
        <Txt variant="caption" tone="tertiary">
          {t('healthCards.measured', { app: healthName() })}
        </Txt>
      </Card>
    </View>
  );
}
