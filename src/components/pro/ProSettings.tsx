import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { Divider, Group, ListRow } from '@/components/ui';
import { longDate } from '@/domain/format';
import { t } from '@/i18n';
import { manageSubscription, privacyUrl, restore, TERMS_URL } from '@/services/pro';
import { PRO_SOLD, usePro } from '@/store/pro';
import { toast } from '@/store/ui';
import { useColors } from '@/theme';

import { ProCard } from './ProCard';

/** Settings block: the plan and its renewal for subscribers, the invitation for everyone else. */
export function ProSettings() {
  const c = useColors();
  const isPro = usePro((s) => s.isPro);
  const plan = usePro((s) => s.plan);
  const inTrial = usePro((s) => s.inTrial);
  const willRenew = usePro((s) => s.willRenew);
  const expiresAt = usePro((s) => s.expiresAt);
  const [busy, setBusy] = useState(false);

  const open = (url: string) => WebBrowser.openBrowserAsync(url, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET });

  const doRestore = async () => {
    if (busy) return;
    setBusy(true);
    const res = await restore();
    setBusy(false);
    if (res === 'restored') toast({ icon: 'crown', title: t('pro.restored') });
    else if (res === 'nothing') toast({ icon: 'info', tone: 'neutral', title: t('pro.nothing'), message: t('pro.nothingMsg') });
    else toast({ icon: 'info', tone: 'neutral', title: t('pro.restoreError'), message: t('pro.tryAgain') });
  };

  const lifetime = plan === 'lifetime';
  const date = expiresAt ? longDate(expiresAt) : '';
  const status = lifetime ? t('pro.status.lifetime') : inTrial ? t('pro.status.trial', { date }) : willRenew ? t('pro.status.renews', { date }) : t('pro.status.ends', { date });

  return (
    <>
      <ProCard />
      <Group header={PRO_SOLD ? 'Cume Pro' : undefined}>
        {PRO_SOLD && isPro ? (
          <>
            <ListRow icon="crown" title="Cume Pro" subtitle={status} />
            <Divider inset={58} />
            {!lifetime ? (
              <>
                <ListRow icon="calendar" title={t('pro.manage')} chevron onPress={manageSubscription} />
                <Divider inset={58} />
              </>
            ) : null}
          </>
        ) : null}
        {PRO_SOLD ? (
          <>
            <ListRow icon="refresh" title={t('pro.restoreRow')} right={busy ? <ActivityIndicator color={c.accent} /> : undefined} onPress={doRestore} />
            <Divider inset={58} />
          </>
        ) : null}
        <ListRow icon="doc" title={t('pro.termsRow')} chevron onPress={() => open(TERMS_URL)} />
        <Divider inset={58} />
        <ListRow icon="lock" title={t('pro.privacyRow')} chevron onPress={() => open(privacyUrl())} />
      </Group>
    </>
  );
}
