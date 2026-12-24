// Clean stubbed wrapper for web portal hooks (CrazyGames / Poki SDK compatible)

export type RewardedAdType = 'extra_peek_time' | 'double_lot_payout';

class PortalAdapterClass {
  private active = false;

  public gameplayStart(): void {
    if (this.active) return;
    this.active = true;
    try {
      const w = window as unknown as {
        PokiSDK?: { gameplayStart?: () => void };
        CrazyGames?: { SDK?: { game?: { gameplayStart?: () => void } } };
      };
      w.PokiSDK?.gameplayStart?.();
      w.CrazyGames?.SDK?.game?.gameplayStart?.();
    } catch {
      // Graceful no-op in standalone/dev mode
    }
  }

  public gameplayStop(): void {
    if (!this.active) return;
    this.active = false;
    try {
      const w = window as unknown as {
        PokiSDK?: { gameplayStop?: () => void };
        CrazyGames?: { SDK?: { game?: { gameplayStop?: () => void } } };
      };
      w.PokiSDK?.gameplayStop?.();
      w.CrazyGames?.SDK?.game?.gameplayStop?.();
    } catch {
      // Graceful no-op in standalone/dev mode
    }
  }

  public async requestRewardedAd(type: RewardedAdType): Promise<boolean> {
    try {
      const w = window as unknown as {
        PokiSDK?: { rewardedBreak?: () => Promise<boolean> };
        CrazyGames?: {
          SDK?: {
            ad?: {
              requestAd?: (
                kind: string,
                cb: { adFinished: () => void; adError: () => void }
              ) => void;
            };
          };
        };
      };

      if (w.PokiSDK?.rewardedBreak) {
        return await w.PokiSDK.rewardedBreak();
      }

      if (w.CrazyGames?.SDK?.ad?.requestAd) {
        return await new Promise<boolean>((resolve) => {
          w.CrazyGames!.SDK!.ad!.requestAd!('rewarded', {
            adFinished: () => resolve(true),
            adError: () => resolve(false),
          });
        });
      }

      // Mock dev fallback: brief simulated reward grant
      void type;
      return await new Promise<boolean>((resolve) => {
        setTimeout(() => resolve(true), 450);
      });
    } catch {
      return false;
    }
  }
}

export const PortalAdapter = new PortalAdapterClass();
