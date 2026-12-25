/**
 * Portal lifecycle hooks. This build ships without any portal SDK, so the calls
 * only track state locally. To integrate CrazyGames or Poki, pass their SDK
 * functions to `connect` — nothing else in the game needs to change.
 */
export interface PortalHooks {
  loadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  happyMoment?: () => void;
  /** Resolves true when the player watched the whole reward. */
  rewarded?: () => Promise<boolean>;
}

class PortalAdapter {
  private hooks: PortalHooks = {};
  private playing = false;
  private loaded = false;

  connect(hooks: PortalHooks): void {
    this.hooks = hooks;
    if (this.loaded) this.run(hooks.loadingFinished);
    if (this.playing) this.run(hooks.gameplayStart);
  }

  loadingFinished(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.run(this.hooks.loadingFinished);
  }

  gameplayStart(): void {
    if (this.playing) return;
    this.playing = true;
    this.run(this.hooks.gameplayStart);
  }

  gameplayStop(): void {
    if (!this.playing) return;
    this.playing = false;
    this.run(this.hooks.gameplayStop);
  }

  happyMoment(): void {
    this.run(this.hooks.happyMoment);
  }

  /** False on Basic Launch, so the UI can hide reward buttons entirely. */
  get rewardedAvailable(): boolean {
    return this.hooks.rewarded !== undefined;
  }

  async showRewarded(): Promise<boolean> {
    try {
      return this.hooks.rewarded ? await this.hooks.rewarded() : false;
    } catch {
      return false;
    }
  }

  /** A broken SDK must never stop the game. */
  private run(fn: (() => void) | undefined): void {
    try {
      fn?.();
    } catch (err) {
      console.warn('Portal hook failed', err);
    }
  }
}

export const portal = new PortalAdapter();
