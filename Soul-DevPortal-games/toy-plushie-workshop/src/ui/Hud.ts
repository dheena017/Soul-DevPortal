import type { SoundEffects } from './SoundEffects';

export class Hud {
  private readonly root: HTMLDivElement;
  private readonly coinsPillEl: HTMLDivElement;
  private readonly coinsValueEl: HTMLSpanElement;
  private readonly buttonsValueEl: HTMLSpanElement;
  private readonly stackPillEl: HTMLDivElement;
  private readonly stackValueEl: HTMLSpanElement;
  private readonly stackBarFillEl: HTMLDivElement;
  private readonly soundBtnEl: HTMLButtonElement;
  private readonly hintEl: HTMLDivElement;
  private readonly controlsHintEl: HTMLDivElement;
  private readonly popupsLayerEl: HTMLDivElement;

  private lastCoins = -1;
  private lastButtons = -1;
  private lastStack = -1;
  private lastMaxStack = -1;
  private lastHint = '';
  private controlsHidden = false;

  constructor(container: HTMLElement, sfx: SoundEffects) {
    this.root = document.createElement('div');
    this.root.className = 'hud-overlay';

    // Coins pill
    this.coinsPillEl = document.createElement('div');
    this.coinsPillEl.className = 'hud-pill hud-coins';
    this.coinsPillEl.innerHTML = `<span class="hud-icon" aria-hidden="true">🪙</span>`;
    this.coinsValueEl = document.createElement('span');
    this.coinsValueEl.className = 'hud-value';
    this.coinsValueEl.textContent = '0';
    this.coinsPillEl.appendChild(this.coinsValueEl);

    // Golden Buttons pill
    const buttonsPillEl = document.createElement('div');
    buttonsPillEl.className = 'hud-pill hud-buttons';
    buttonsPillEl.innerHTML = `<span class="hud-icon" aria-hidden="true">🟡</span>`;
    this.buttonsValueEl = document.createElement('span');
    this.buttonsValueEl.className = 'hud-value';
    this.buttonsValueEl.textContent = '0';
    buttonsPillEl.appendChild(this.buttonsValueEl);

    // Stack pill with mini progress bar
    this.stackPillEl = document.createElement('div');
    this.stackPillEl.className = 'hud-pill hud-stack';
    this.stackPillEl.innerHTML = `<span class="hud-icon" aria-hidden="true">🧸</span>`;
    this.stackValueEl = document.createElement('span');
    this.stackValueEl.className = 'hud-value';
    this.stackValueEl.textContent = '0/8';
    this.stackPillEl.appendChild(this.stackValueEl);

    const barTrack = document.createElement('div');
    barTrack.className = 'hud-stack-track';
    this.stackBarFillEl = document.createElement('div');
    this.stackBarFillEl.className = 'hud-stack-fill';
    barTrack.appendChild(this.stackBarFillEl);
    this.stackPillEl.appendChild(barTrack);

    // Sound toggle button
    this.soundBtnEl = document.createElement('button');
    this.soundBtnEl.type = 'button';
    this.soundBtnEl.className = 'hud-pill hud-sound-btn';
    this.soundBtnEl.setAttribute('aria-label', 'Toggle sound');
    this.soundBtnEl.textContent = '🔊';
    this.soundBtnEl.addEventListener('click', () => {
      sfx.unlock();
      const muted = sfx.toggleMute();
      this.soundBtnEl.textContent = muted ? '🔇' : '🔊';
      this.soundBtnEl.classList.toggle('is-muted', muted);
    });

    this.root.appendChild(this.coinsPillEl);
    this.root.appendChild(buttonsPillEl);
    this.root.appendChild(this.stackPillEl);
    this.root.appendChild(this.soundBtnEl);
    container.appendChild(this.root);

    // Objective hint pill (bottom center)
    this.hintEl = document.createElement('div');
    this.hintEl.className = 'hud-objective-hint';
    container.appendChild(this.hintEl);

    // Controls hint (fades out after first move)
    this.controlsHintEl = document.createElement('div');
    this.controlsHintEl.className = 'hud-controls-hint';
    this.controlsHintEl.textContent = 'WASD / Arrows or Drag anywhere to move';
    container.appendChild(this.controlsHintEl);

    // Floating +Coin popups layer
    this.popupsLayerEl = document.createElement('div');
    this.popupsLayerEl.className = 'hud-popups-layer';
    container.appendChild(this.popupsLayerEl);
  }

  public update(
    coins: number,
    goldenButtons: number,
    stackCount: number,
    maxStack: number,
    objectiveHint: string,
    hasMoved: boolean,
  ): void {
    if (coins !== this.lastCoins) {
      if (this.lastCoins >= 0 && coins > this.lastCoins) {
        this.coinsPillEl.classList.remove('is-popping');
        void this.coinsPillEl.offsetWidth;
        this.coinsPillEl.classList.add('is-popping');
      }
      this.lastCoins = coins;
      this.coinsValueEl.textContent = String(coins);
    }

    if (goldenButtons !== this.lastButtons) {
      this.lastButtons = goldenButtons;
      this.buttonsValueEl.textContent = String(goldenButtons);
    }

    if (stackCount !== this.lastStack || maxStack !== this.lastMaxStack) {
      this.lastStack = stackCount;
      this.lastMaxStack = maxStack;
      this.stackValueEl.textContent = `${stackCount}/${maxStack}`;
      const pct = maxStack > 0 ? Math.min(100, (stackCount / maxStack) * 100) : 0;
      this.stackBarFillEl.style.width = `${pct}%`;
      this.stackPillEl.classList.toggle('is-full', stackCount >= maxStack);
    }

    if (objectiveHint !== this.lastHint) {
      this.lastHint = objectiveHint;
      this.hintEl.textContent = objectiveHint;
    }

    if (hasMoved && !this.controlsHidden) {
      this.controlsHidden = true;
      this.controlsHintEl.classList.add('is-hidden');
    }
  }

  public spawnCoinPopup(screenX: number, screenY: number, amount: number): void {
    const el = document.createElement('div');
    el.className = 'coin-float-popup';
    el.textContent = `+${amount} 🪙`;
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;
    this.popupsLayerEl.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 850);
  }

  public dispose(): void {
    this.root.remove();
    this.hintEl.remove();
    this.controlsHintEl.remove();
    this.popupsLayerEl.remove();
  }
}
