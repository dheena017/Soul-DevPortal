import { dungeonAudio } from './audio';

export type CrazyGamesAdType = 'midgame' | 'rewarded';

export interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

export interface CrazyGamesSdkV3 {
  environment?: 'crazygames' | 'local' | 'disabled';
  init: () => Promise<void>;
  ad: {
    requestAd: (type: CrazyGamesAdType, callbacks?: CrazyGamesAdCallbacks) => void;
    hasAdblock?: () => Promise<boolean>;
  };
  game: {
    loadingStart: () => void;
    loadingStop: () => void;
    gameplayStart: () => void;
    gameplayStop: () => void;
    happytime: () => void;
  };
  banner?: {
    requestBanner: (options: {
      id: string;
      width: number;
      height: number;
    }) => Promise<void>;
    requestResponsiveBanner: (containerId: string) => Promise<void>;
    clearBanner: (containerId: string) => void;
    clearAllBanners: () => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSdkV3;
    };
  }
}

export interface RewardedAdOptions {
  onAdStart?: () => void;
  onReward: () => void;
  onAdEnd?: () => void;
  onAdError?: (message: string) => void;
}

export interface MidgameAdOptions {
  onAdStart?: () => void;
  onAdEnd?: () => void;
}

const MIDGAME_COOLDOWN_MS = 180_000; // 3 minutes minimum between midgame ads
const AD_START_SAFETY_TIMEOUT_MS = 12_000;

let initPromise: Promise<boolean> | null = null;
let sdkInitialized = false;
let loadingStopped = false;
let gameplayActive = false;
let adInProgress = false;
let lastMidgameAdTimestamp = 0;

function getRawSdk(): CrazyGamesSdkV3 | null {
  if (typeof window === 'undefined') return null;
  return window.CrazyGames?.SDK ?? null;
}

function isSdkActive(sdk: CrazyGamesSdkV3 | null = getRawSdk()): boolean {
  if (!sdk || !sdkInitialized) return false;
  return sdk.environment === 'crazygames' || sdk.environment === 'local';
}

function safeGameCall(fn: (sdk: CrazyGamesSdkV3) => unknown): void {
  const sdk = getRawSdk();
  if (!isSdkActive(sdk) || !sdk) return;
  try {
    const result = fn(sdk);
    if (result && typeof (result as Promise<unknown>).catch === 'function') {
      (result as Promise<unknown>).catch(() => {});
    }
  } catch {
    // Ignore SDK errors outside CrazyGames
  }
}

function formatAdErrorMessage(error: unknown): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : error && typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message ?? '')
          : '';
  const lower = raw.toLowerCase();
  if (lower.includes('adblock')) {
    return 'Ad blocked. Disable your adblocker to claim ad bonuses.';
  }
  if (lower.includes('sdkdisabled') || lower.includes('disabled')) {
    return 'Ads activate automatically once hosted on CrazyGames.';
  }
  if (lower.includes('unfilled') || lower.includes('no ad')) {
    return 'No ad available right now. Please try again shortly.';
  }
  return 'Ad could not load right now. Please try again in a moment.';
}

/**
 * Initializes the official CrazyGames HTML5 SDK v3 once.
 * Resolves to true only when running in an active CrazyGames ('crazygames' or 'local') environment.
 */
export function initCrazyGamesSdk(): Promise<boolean> {
  if (sdkInitialized) return Promise.resolve(isSdkActive());
  if (initPromise) return initPromise;

  const sdk = getRawSdk();
  if (!sdk || typeof sdk.init !== 'function' || sdk.environment === 'disabled') {
    return Promise.resolve(false);
  }

  initPromise = Promise.race([
    Promise.resolve()
      .then(() => sdk.init())
      .then(() => {
        const enabled = sdk.environment === 'crazygames' || sdk.environment === 'local';
        sdkInitialized = enabled;
        return enabled;
      })
      .catch(() => {
        sdkInitialized = false;
        return false;
      }),
    new Promise<boolean>((resolve) => {
      window.setTimeout(() => {
        resolve(false);
      }, 4000);
    }),
  ]);

  return initPromise;
}

export function isCrazyGamesAdInProgress(): boolean {
  return adInProgress;
}

export async function cgLoadingStart(): Promise<void> {
  const ready = await initCrazyGamesSdk();
  if (!ready || loadingStopped) return;
  safeGameCall((sdk) => sdk.game.loadingStart());
}

export async function cgLoadingStop(): Promise<void> {
  if (loadingStopped) return;
  const ready = await initCrazyGamesSdk();
  if (!ready) return;
  loadingStopped = true;
  safeGameCall((sdk) => sdk.game.loadingStop());
}

export function cgGameplayStart(): void {
  if (gameplayActive || !isSdkActive()) return;
  gameplayActive = true;
  safeGameCall((sdk) => sdk.game.gameplayStart());
}

export function cgGameplayStop(): void {
  if (!gameplayActive || !isSdkActive()) return;
  gameplayActive = false;
  safeGameCall((sdk) => sdk.game.gameplayStop());
}

export function cgHappytime(): void {
  if (!isSdkActive()) return;
  safeGameCall((sdk) => sdk.game.happytime());
}

/**
 * Requests a CrazyGames rewarded video ad.
 * Mutes game audio and pauses gameplay while the ad plays, then grants the reward on completion.
 */
export async function requestRewardedAd(options: RewardedAdOptions): Promise<boolean> {
  if (adInProgress) return false;

  const ready = await initCrazyGamesSdk();
  const sdk = getRawSdk();

  if (!ready || !isSdkActive(sdk) || !sdk || !sdk.ad || typeof sdk.ad.requestAd !== 'function') {
    options.onAdEnd?.();
    options.onAdError?.('Rewarded ads activate automatically when played on CrazyGames.');
    return false;
  }

  adInProgress = true;
  let settled = false;
  let started = false;
  let safetyTimer: number | null = null;

  const cleanup = () => {
    if (safetyTimer !== null) {
      window.clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    adInProgress = false;
    dungeonAudio.setAdMuted(false);
    options.onAdEnd?.();
  };

  return new Promise<boolean>((resolve) => {
    safetyTimer = window.setTimeout(() => {
      if (!settled && !started) {
        settled = true;
        cleanup();
        options.onAdError?.('Ad request timed out. Please try again.');
        resolve(false);
      }
    }, AD_START_SAFETY_TIMEOUT_MS);

    try {
      const maybePromise: unknown = sdk.ad.requestAd('rewarded', {
        adStarted: () => {
          started = true;
          if (safetyTimer !== null) {
            window.clearTimeout(safetyTimer);
            safetyTimer = null;
          }
          cgGameplayStop();
          dungeonAudio.setAdMuted(true);
          options.onAdStart?.();
        },
        adFinished: () => {
          if (settled) return;
          settled = true;
          cleanup();
          options.onReward();
          resolve(true);
        },
        adError: (error) => {
          if (settled) return;
          settled = true;
          cleanup();
          options.onAdError?.(formatAdErrorMessage(error));
          resolve(false);
        },
      });
      if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
        (maybePromise as Promise<unknown>).catch((error) => {
          if (!settled) {
            settled = true;
            cleanup();
            options.onAdError?.(formatAdErrorMessage(error));
            resolve(false);
          }
        });
      }
    } catch (error) {
      if (!settled) {
        settled = true;
        cleanup();
        options.onAdError?.(formatAdErrorMessage(error));
        resolve(false);
      }
    }
  });
}

/**
 * Requests a CrazyGames midgame interstitial ad at natural breaks (e.g. Prestige Rebirth).
 * Respects a 3-minute cooldown so gameplay is never interrupted frequently.
 */
export async function requestMidgameAd(options?: MidgameAdOptions): Promise<boolean> {
  if (adInProgress) return false;

  const now = Date.now();
  if (now - lastMidgameAdTimestamp < MIDGAME_COOLDOWN_MS) {
    return false;
  }

  const ready = await initCrazyGamesSdk();
  const sdk = getRawSdk();
  if (!ready || !isSdkActive(sdk) || !sdk || !sdk.ad || typeof sdk.ad.requestAd !== 'function') {
    options?.onAdEnd?.();
    return false;
  }

  adInProgress = true;
  let settled = false;
  let started = false;
  let safetyTimer: number | null = null;

  const cleanup = () => {
    if (safetyTimer !== null) {
      window.clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    adInProgress = false;
    dungeonAudio.setAdMuted(false);
    options?.onAdEnd?.();
  };

  return new Promise<boolean>((resolve) => {
    safetyTimer = window.setTimeout(() => {
      if (!settled && !started) {
        settled = true;
        cleanup();
        resolve(false);
      }
    }, AD_START_SAFETY_TIMEOUT_MS);

    try {
      const maybePromise: unknown = sdk.ad.requestAd('midgame', {
        adStarted: () => {
          started = true;
          lastMidgameAdTimestamp = Date.now();
          if (safetyTimer !== null) {
            window.clearTimeout(safetyTimer);
            safetyTimer = null;
          }
          cgGameplayStop();
          dungeonAudio.setAdMuted(true);
          options?.onAdStart?.();
        },
        adFinished: () => {
          if (settled) return;
          settled = true;
          lastMidgameAdTimestamp = Date.now();
          cleanup();
          resolve(true);
        },
        adError: () => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(false);
        },
      });
      if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
        (maybePromise as Promise<unknown>).catch(() => {
          if (!settled) {
            settled = true;
            cleanup();
            resolve(false);
          }
        });
      }
    } catch {
      if (!settled) {
        settled = true;
        cleanup();
        resolve(false);
      }
    }
  });
}

/**
 * Requests a CrazyGames responsive display banner inside the given DOM element ID.
 * Only activates when running inside CrazyGames or local SDK test mode.
 */
export async function requestCrazyGamesBanner(containerId: string): Promise<boolean> {
  const ready = await initCrazyGamesSdk();
  const sdk = getRawSdk();
  if (
    !ready ||
    !isSdkActive(sdk) ||
    !sdk?.banner ||
    typeof sdk.banner.requestResponsiveBanner !== 'function'
  ) {
    return false;
  }

  try {
    await sdk.banner.requestResponsiveBanner(containerId);
    return true;
  } catch {
    return false;
  }
}

export function clearCrazyGamesBanner(containerId: string): void {
  const sdk = getRawSdk();
  if (!isSdkActive(sdk) || !sdk?.banner || typeof sdk.banner.clearBanner !== 'function') {
    return;
  }
  try {
    sdk.banner.clearBanner(containerId);
  } catch {
    // Ignore cleanup errors
  }
}
