import { AudioSynth } from './AudioSynth';

export type LensMode = 'flashlight' | 'uv' | 'xray';

export interface PointerState {
  x: number;
  y: number;
  normX: number;
  normY: number;
  active: boolean;
}

export interface InputCallbacks {
  onLensChange?: (mode: LensMode) => void;
  onPauseToggle?: () => void;
}

class InputManagerClass {
  private pointer: PointerState = {
    x: 0,
    y: 0,
    normX: 0.5,
    normY: 0.5,
    active: false,
  };
  private lensMode: LensMode = 'flashlight';
  private xrayUnlocked = false;
  private callbacks: InputCallbacks = {};
  private attachedElement: HTMLElement | null = null;
  private listenersBound = false;

  public setXrayUnlocked(unlocked: boolean): void {
    this.xrayUnlocked = unlocked;
    if (!unlocked && this.lensMode === 'xray') {
      this.setLensMode('flashlight', false);
    }
  }

  public setCallbacks(cb: InputCallbacks): void {
    this.callbacks = cb;
  }

  public getPointer(): PointerState {
    return this.pointer;
  }

  public getLensMode(): LensMode {
    return this.lensMode;
  }

  public setLensMode(mode: LensMode, playSound = true): void {
    if (mode === 'xray' && !this.xrayUnlocked) return;
    if (this.lensMode === mode) return;
    this.lensMode = mode;
    if (playSound) {
      if (mode === 'flashlight') AudioSynth.flashlightClick();
      else if (mode === 'uv') AudioSynth.uvHum();
      else if (mode === 'xray') AudioSynth.xrayPing();
    }
    this.callbacks.onLensChange?.(mode);
  }

  public cycleLensMode(): void {
    const order: LensMode[] = this.xrayUnlocked
      ? ['flashlight', 'uv', 'xray']
      : ['flashlight', 'uv'];
    const nextIdx = (order.indexOf(this.lensMode) + 1) % order.length;
    this.setLensMode(order[nextIdx], true);
  }

  public attachWindow(): void {
    if (this.listenersBound) return;
    this.listenersBound = true;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  public detachWindow(): void {
    if (!this.listenersBound) return;
    this.listenersBound = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('wheel', this.handleWheel);
  }

  public attachCanvas(el: HTMLElement | null): void {
    if (this.attachedElement === el) return;
    if (this.attachedElement) {
      this.attachedElement.removeEventListener('pointermove', this.handlePointerMove);
      this.attachedElement.removeEventListener('pointerdown', this.handlePointerDown);
      this.attachedElement.removeEventListener('contextmenu', this.handleContextMenu);
    }
    this.attachedElement = el;
    if (el) {
      const rect = el.getBoundingClientRect();
      this.pointer.x = rect.width * 0.5;
      this.pointer.y = rect.height * 0.5;
      el.addEventListener('pointermove', this.handlePointerMove);
      el.addEventListener('pointerdown', this.handlePointerDown);
      el.addEventListener('contextmenu', this.handleContextMenu);
    }
  }

  private updatePointerFromEvent(e: PointerEvent): void {
    if (!this.attachedElement) return;
    const rect = this.attachedElement.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.normX = rect.width > 0 ? x / rect.width : 0.5;
    this.pointer.normY = rect.height > 0 ? y / rect.height : 0.5;
    this.pointer.active = true;
  }

  private handlePointerMove = (e: PointerEvent): void => {
    this.updatePointerFromEvent(e);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    AudioSynth.unlock();
    this.updatePointerFromEvent(e);
    if (e.button === 2) {
      e.preventDefault();
      this.cycleLensMode();
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    AudioSynth.unlock();
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown'
    ) {
      e.preventDefault();
    }

    if (e.code === 'Space') {
      if (!e.repeat) {
        this.cycleLensMode();
      }
      return;
    }

    if (e.key === '1') {
      this.setLensMode('flashlight', true);
    } else if (e.key === '2') {
      this.setLensMode('uv', true);
    } else if (e.key === '3' && this.xrayUnlocked) {
      this.setLensMode('xray', true);
    } else if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      this.callbacks.onPauseToggle?.();
    }
  };
}

export const InputManager = new InputManagerClass();
