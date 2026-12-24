/**
 * Cume Pro purchases, through RevenueCat. State lives in store/pro, the rules of what
 * is free in domain/access; this file only talks to the store and opens the paywall.
 */
import { router } from 'expo-router';
import * as StoreReview from 'expo-store-review';
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
  type CustomerInfo,
  type PurchasesError,
  type PurchasesPackage,
} from 'react-native-purchases';

import { videoIncluded } from '@/domain/access';
import { checkSeasons } from '@/domain/engine';
import { getLang } from '@/i18n';
import { useActivities } from '@/store/activities';
import { hasPro, PRO_SOLD, usePro } from '@/store/pro';

import { scheduleTrialReminder } from './notifications';
import { startReplayVideo } from './replayVideo';

export const ENTITLEMENT = 'pro';

const KEYS = {
  ios: 'appl_puoPmalkPutHDEVeDOlTcadTSmv',
  // RevenueCat Test Store: simulated purchases for dev builds and the simulator. Never in release.
  test: 'test_FSnJnaAQiBHVUVQEJYRbnLiAYfh',
};

/** Apple's standard EULA covers the subscription terms. */
export const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const SITE = 'https://gwin14.github.io/Cume-app-de-corrida';
export const privacyUrl = () => `${SITE}/${getLang() === 'pt' ? 'pt' : 'en'}/privacy.html`;

/** What the person was reaching for when the paywall opened: it leads the pitch. */
export type ProTrigger = 'summit' | 'season' | 'video' | 'analysis' | 'expedition' | 'onboarding' | 'settings';

let configured = false;

function applyCustomerInfo(info: CustomerInfo) {
  const ent = info.entitlements.active[ENTITLEMENT];
  const was = usePro.getState().isPro;
  const expiresAt = ent?.expirationDate ? new Date(ent.expirationDate).getTime() : null;
  const inTrial = ent?.periodType === 'TRIAL';
  usePro.getState().set({
    isPro: !!ent,
    plan: ent ? (ent.expirationDate ? ent.productIdentifier : 'lifetime') : null,
    willRenew: !!ent?.willRenew,
    inTrial,
    expiresAt,
  });
  // km done before subscribing count for the running season: hand out what was already earned
  if (ent && !was) checkSeasons([], useActivities.getState().items);
  scheduleTrialReminder(inTrial && ent?.willRenew ? expiresAt : null);
}

/** Call once at launch. Safe to call again. */
export function configurePro() {
  if (configured || !PRO_SOLD) return;
  configured = true;
  try {
    if (__DEV__) Purchases.setLogLevel(LOG_LEVEL.WARN);
    Purchases.configure({ apiKey: __DEV__ ? KEYS.test : KEYS.ios });
    Purchases.addCustomerInfoUpdateListener(applyCustomerInfo);
    Purchases.getCustomerInfo().then(applyCustomerInfo, () => {});
    loadOffering();
  } catch (e) {
    if (__DEV__) console.warn('[cume] purchases unavailable', e);
  }
}

export async function loadOffering() {
  if (!configured) return null;
  try {
    const offering = (await Purchases.getOfferings()).current;
    if (!offering) return null;
    const ids = offering.availablePackages.map((p) => p.product.identifier);
    const elig = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids).catch(() => ({}));
    const trialEligible: Record<string, boolean> = {};
    for (const id of ids) {
      const e = (elig as Record<string, { status: INTRO_ELIGIBILITY_STATUS }>)[id];
      // unknown counts as eligible: the App Store only applies the trial to people who qualify
      trialEligible[id] = !e || e.status !== INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE;
    }
    usePro.getState().set({ offering, trialEligible });
    return offering;
  } catch {
    return null;
  }
}

/** Trial length in days from the store's intro offer (0 when there is none). */
export function trialDays(pkg?: PurchasesPackage | null) {
  const intro = pkg?.product.introPrice;
  if (!intro || intro.price > 0) return 0;
  const n = intro.periodNumberOfUnits * (intro.cycles || 1);
  const unit = intro.periodUnit?.toUpperCase();
  return unit === 'DAY' ? n : unit === 'WEEK' ? n * 7 : unit === 'MONTH' ? n * 30 : unit === 'YEAR' ? n * 365 : 0;
}

export type PurchaseOutcome = 'purchased' | 'cancelled' | 'pending' | 'failed';

export async function purchase(pkg: PurchasesPackage): Promise<{ outcome: PurchaseOutcome }> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    applyCustomerInfo(customerInfo);
    return { outcome: customerInfo.entitlements.active[ENTITLEMENT] ? 'purchased' : 'failed' };
  } catch (e) {
    const err = e as PurchasesError;
    if (err?.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return { outcome: 'cancelled' };
    // Ask to Buy / bank approval: the listener unlocks Pro when it goes through
    if (err?.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { outcome: 'pending' };
    // the store's own message is always in English, so the paywall shows a translated one
    if (__DEV__) console.warn('purchase failed', err?.message);
    return { outcome: 'failed' };
  }
}

/** 'error' is a failed request, not an answer: the person may well own Pro. */
export async function restore(): Promise<'restored' | 'nothing' | 'error'> {
  if (!configured) return 'error';
  try {
    const info = await Purchases.restorePurchases();
    applyCustomerInfo(info);
    return info.entitlements.active[ENTITLEMENT] ? 'restored' : 'nothing';
  } catch {
    return 'error';
  }
}

export function manageSubscription() {
  if (configured) Purchases.showManageSubscriptions().catch(() => {});
}

/** Opens the paywall, tuned to what the person just reached for. */
export function showPaywall(from: ProTrigger, landmarkId?: string) {
  if (hasPro()) return;
  router.push({ pathname: '/paywall', params: landmarkId ? { from, landmark: landmarkId } : { from } });
}

/** Runs now, or as soon as the paywall is dismissed (it is a native modal, toasts sit under it). */
export function afterPaywall(fn: () => void) {
  if (!usePro.getState().paywallOpen) return fn();
  const un = usePro.subscribe((s) => {
    if (s.paywallOpen) return;
    un();
    fn();
  });
}

/** Starts the 3D video when it is included, otherwise opens the paywall. Returns whether it started. */
export function requestReplayVideo(activityId: string, look: 'satellite' | 'map' = 'satellite') {
  if (!videoIncluded(activityId)) {
    showPaywall('video');
    return false;
  }
  startReplayVideo(activityId, look);
  return true;
}

const REVIEW_EVERY = 120 * 86400000;

/**
 * The rating prompt, only right after a win (a summit or a medal) and rarely.
 * iOS decides whether it really shows, at most three times a year.
 */
export async function askForReview() {
  const { reviewAskedAt, set } = usePro.getState();
  if (Date.now() - reviewAskedAt < REVIEW_EVERY) return;
  try {
    if (!(await StoreReview.isAvailableAsync())) return;
    set({ reviewAskedAt: Date.now() });
    await StoreReview.requestReview();
  } catch {}
}
