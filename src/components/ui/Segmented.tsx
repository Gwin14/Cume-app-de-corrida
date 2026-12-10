import RNSegmentedControl, { type SegmentedControlProps } from '@react-native-segmented-control/segmented-control';
import type { ComponentType } from 'react';

/** Native UISegmentedControl / Material segmented (typed for React 19). */
export const SegmentedControl = RNSegmentedControl as unknown as ComponentType<SegmentedControlProps>;
