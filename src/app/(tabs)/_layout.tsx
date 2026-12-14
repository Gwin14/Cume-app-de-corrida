import { NativeTabs } from 'expo-router/native-tabs';

import { t } from '@/i18n';
import { useColors } from '@/theme';

export default function TabsLayout() {
  const c = useColors();
  return (
    <NativeTabs tintColor={c.accent} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="index" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{t('tabs.journey')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="mountain.2.fill" md="landscape" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="activities" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{t('tabs.activities')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="figure.run" md="directions_run" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="summits" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{t('tabs.summits')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="flag.fill" md="flag" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{t('tabs.you')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.crop.circle.fill" md="account_circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
