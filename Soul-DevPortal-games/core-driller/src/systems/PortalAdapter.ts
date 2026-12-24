export type RewardedAdReason = 'emergency_refuel' | 'double_cargo';

interface PortalGlobals {
  PokiSDK?: {
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    rewardedBreak?: () => Promise<boolean>;
  };
  CrazyGames?: {
    SDK?: {
      game?: {
        gameplayStart?: () => void;
        gameplayStop?: () => void;
      };
      ad?: {
        requestAd?: (type: string, callbacks: { adFinished?: () => void; adError?: () => void }) => void;
      };
    };
  };
}

export class PortalAdapter {
  private active = false;

  public gameplayStart(): void {
    if (this.active) return;
    this.active = true;
    try {
      const g = window as unknown as PortalGlobals;
      g.PokiSDK?.gameplayStart?.();
      g.CrazyGames?.SDK?.game?.gameplayStart?.();
    } catch {
      // Ignore portal hook errors in standalone mode
    }
  }

  public gameplayStop(): void {
    if (!this.active) return;
    this.active = false;
    try {
      const g = window as unknown as PortalGlobals;
      g.PokiSDK?.gameplayStop?.();
      g.CrazyGames?.SDK?.game?.gameplayStop?.();
    } catch {
      // Ignore portal hook errors in standalone mode
    }
  }

  public async requestRewardedAd(_reason: RewardedAdReason): Promise<boolean> {
    const g = window as unknown as PortalGlobals;

    if (g.PokiSDK?.rewardedBreak) {
      try {
        return await g.PokiSDK.rewardedBreak();
      } catch {
        return false;
      }
    }

    if (g.CrazyGames?.SDK?.ad?.requestAd) {
      return new Promise<boolean>((resolve) => {
        g.CrazyGames!.SDK!.ad!.requestAd!('rewarded', {
          adFinished: () => resolve(true),
          adError: () => resolve(false),
        });
      });
    }

    // Mock dev fallback for standalone testing
    await new Promise((resolve) => setTimeout(resolve, 450));
    return true;
  }
}

