import { type RivalDef, pickAuctionRivals } from '../data/Rivals';
import { AudioSynth } from '../engine/AudioSynth';
import type { GeneratedLot } from './LotGenerator';

export type RivalMood = 'idle' | 'bidding' | 'bluffing' | 'sweating' | 'out';

export interface RivalState {
  def: RivalDef;
  maxWillingBid: number;
  isOut: boolean;
  mood: RivalMood;
  bubbleText: string | null;
  bubbleExpiresAt: number;
  nextThinkAt: number;
}

export type GavelStage = 'open' | 'once' | 'twice' | 'sold';

export interface AuctionSnapshot {
  currentBid: number;
  highestBidder: 'player' | string | null; // 'player' or rival.id
  highestBidderName: string;
  gavelTimeLeft: number; // 0..5.0
  gavelStage: GavelStage;
  rivals: RivalState[];
  ended: boolean;
  playerWon: boolean;
  bidCount: number;
}

export class AuctionEngine {
  private currentBid: number;
  private highestBidder: 'player' | string | null = null;
  private highestBidderName = 'Opening Bid';
  private gavelTimeLeft = 5.0;
  private rivals: RivalState[];
  private ended = false;
  private playerPassed = false;
  private bidCount = 0;
  private lastTickSecond = 5;

  constructor(lot: GeneratedLot) {
    this.currentBid = lot.startingBid;
    const picked = pickAuctionRivals(3);
    const now = performance.now();

    this.rivals = picked.map((def, idx) => {
      // Calculate rival's ceiling based on lot value, favorite shape, and bluffing
      let perceived = lot.totalTrueValue * (0.75 + Math.random() * 0.45);
      if (def.favoriteShape) {
        const favCount = lot.items.filter((it) => it.spec.shape === def.favoriteShape).length;
        perceived += favCount * 650;
      }
      const isBluffingLot = Math.random() < def.bluffRate;
      if (isBluffingLot) {
        perceived *= 1.25;
      }
      const maxWillingBid = Math.max(
        lot.startingBid + 100,
        Math.round((perceived * def.budgetMultiplier) / 100) * 100
      );

      return {
        def,
        maxWillingBid,
        isOut: false,
        mood: 'idle',
        bubbleText: null,
        bubbleExpiresAt: 0,
        nextThinkAt: now + 700 + idx * 450 + Math.random() * 500,
      };
    });
  }

  public getSnapshot(): AuctionSnapshot {
    let gavelStage: GavelStage = 'open';
    if (this.ended) gavelStage = 'sold';
    else if (this.gavelTimeLeft <= 1.6) gavelStage = 'twice';
    else if (this.gavelTimeLeft <= 3.3) gavelStage = 'once';

    return {
      currentBid: this.currentBid,
      highestBidder: this.highestBidder,
      highestBidderName: this.highestBidderName,
      gavelTimeLeft: Math.max(0, this.gavelTimeLeft),
      gavelStage,
      rivals: this.rivals.map((r) => ({ ...r })),
      ended: this.ended,
      playerWon: this.ended && this.highestBidder === 'player',
      bidCount: this.bidCount,
    };
  }

  public placePlayerBid(increment: number, playerCash: number): boolean {
    if (this.ended || this.playerPassed) return false;
    const nextBid = this.highestBidder === null && increment === 0
      ? this.currentBid
      : this.currentBid + increment;

    if (nextBid > playerCash) return false;

    this.currentBid = nextBid;
    this.highestBidder = 'player';
    this.highestBidderName = 'You';
    this.gavelTimeLeft = 5.0;
    this.lastTickSecond = 5;
    this.bidCount++;
    AudioSynth.playerBidBlip();

    // Nudge rivals to react slightly faster
    const now = performance.now();
    for (const r of this.rivals) {
      if (!r.isOut && r.nextThinkAt > now + 1400) {
        r.nextThinkAt = now + 550 + Math.random() * 750;
      }
    }
    return true;
  }

  public passPlayer(): void {
    if (this.ended) return;
    this.playerPassed = true;
    // Fast-resolve auction immediately
    if (this.highestBidder === 'player') {
      this.gavelTimeLeft = Math.min(this.gavelTimeLeft, 0.25);
    } else {
      // Let a rival take it or end immediately
      this.ended = true;
      AudioSynth.gavelSlam();
    }
  }

  public update(dtSeconds: number, nowMs: number): AuctionSnapshot {
    if (this.ended) return this.getSnapshot();

    // Clear expired bubbles
    for (const r of this.rivals) {
      if (r.bubbleText && nowMs > r.bubbleExpiresAt) {
        r.bubbleText = null;
        if (!r.isOut) r.mood = 'idle';
      }
    }

    // AI rival thinking
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      if (r.isOut) continue;
      if (this.highestBidder === r.def.id) continue;
      if (nowMs < r.nextThinkAt) continue;

      const step = this.currentBid >= 10000 ? 1000 : this.currentBid >= 2500 ? 500 : 100;
      const nextBid = this.highestBidder === null ? this.currentBid : this.currentBid + step;

      if (nextBid <= r.maxWillingBid && Math.random() < r.def.aggression + 0.15) {
        this.currentBid = nextBid;
        this.highestBidder = r.def.id;
        this.highestBidderName = r.def.name;
        this.gavelTimeLeft = 5.0;
        this.lastTickSecond = 5;
        this.bidCount++;

        const nearLimit = nextBid > r.maxWillingBid * 0.85;
        const isBluff = Math.random() < r.def.bluffRate;
        if (isBluff) {
          r.mood = 'bluffing';
          r.bubbleText = r.def.phrases.bluff[Math.floor(Math.random() * r.def.phrases.bluff.length)];
        } else if (nearLimit) {
          r.mood = 'sweating';
          r.bubbleText = r.def.phrases.sweat[Math.floor(Math.random() * r.def.phrases.sweat.length)];
        } else {
          r.mood = 'bidding';
          r.bubbleText = r.def.phrases.bid[Math.floor(Math.random() * r.def.phrases.bid.length)];
        }
        r.bubbleExpiresAt = nowMs + 2200;
        r.nextThinkAt = nowMs + 1100 + Math.random() * 1400;
        AudioSynth.rivalBidBlip(i);
        break; // One rival bid per frame
      } else if (nextBid > r.maxWillingBid) {
        r.isOut = true;
        r.mood = 'out';
        r.bubbleText = r.def.phrases.out[Math.floor(Math.random() * r.def.phrases.out.length)];
        r.bubbleExpiresAt = nowMs + 3500;
      } else {
        r.nextThinkAt = nowMs + 900 + Math.random() * 900;
      }
    }

    // Countdown gavel
    this.gavelTimeLeft -= dtSeconds;
    const secCeil = Math.ceil(this.gavelTimeLeft);
    if (secCeil < this.lastTickSecond && secCeil > 0 && secCeil <= 3) {
      this.lastTickSecond = secCeil;
      AudioSynth.gavelTick(secCeil === 1);
    }

    if (this.gavelTimeLeft <= 0) {
      this.gavelTimeLeft = 0;
      this.ended = true;
      AudioSynth.gavelSlam();
    }

    return this.getSnapshot();
  }
}
