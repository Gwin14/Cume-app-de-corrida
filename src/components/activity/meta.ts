import type { IconName } from '@/components/ui/Icon';
import type { ActivitySource, ActivityType } from '@/domain/types';

export const TYPE_ICON: Record<ActivityType, IconName> = {
  run: 'run',
  walk: 'walk',
  hike: 'hike',
  treadmill: 'treadmill',
  stairs: 'stairs',
};

export const TYPE_LABEL: Record<ActivityType, string> = {
  run: 'Corrida',
  walk: 'Caminhada',
  hike: 'Trilha',
  treadmill: 'Esteira',
  stairs: 'Escadas',
};

export const SOURCE_LABEL: Record<ActivitySource, string> = {
  app: 'Gravada no Cume',
  'apple-health': 'Apple Saúde',
  'health-connect': 'Health Connect',
  gpx: 'Arquivo GPX',
  tcx: 'Arquivo TCX',
  manual: 'Manual',
  demo: 'Exemplo',
};
