export interface JoystickState {
  active: boolean;
  originX: number;
  originY: number;
  currentX: number;
  currentY: number;
  dx: number;
  dy: number;
}

export class InputManager {
  private keys = new Set<string>();
  private radarQueued = false;
  private pauseQueued = false;
  private interactQueued = false;
  private fireQueued = false;
  private anyKeyQueued = false;

  private touchId: number | null = null;
  private joystick: JoystickState = {
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    dx: 0,
    dy: 0,
  };

  private readonly maxRadius = 48;
  private targetElement: HTMLElement | null = null;

  public attach(element: HTMLElement): void {
    this.targetElement = element;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('wheel', this.handleWheel, { passive: false });
    window.addEventListener('blur', this.handleBlur);

    element.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    element.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    element.addEventListener('touchend', this.handleTouchEnd, { passive: false });
    element.addEventListener('touchcancel', this.handleTouchEnd, { passive: false });
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('blur', this.handleBlur);

    if (this.targetElement) {
      this.targetElement.removeEventListener('touchstart', this.handleTouchStart);
      this.targetElement.removeEventListener('touchmove', this.handleTouchMove);
      this.targetElement.removeEventListener('touchend', this.handleTouchEnd);
      this.targetElement.removeEventListener('touchcancel', this.handleTouchEnd);
      this.targetElement = null;
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }

    if (!e.repeat) {
      this.anyKeyQueued = true;
      if (e.code === 'Space') {
        this.radarQueued = true;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        this.pauseQueued = true;
      }
      if (e.code === 'KeyE' || e.code === 'Enter') {
        this.interactQueued = true;
      }
      if (e.code === 'KeyF') {
        this.fireQueued = true;
      }
    }

    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.resetJoystick();
  };

  private handleTouchStart = (e: TouchEvent): void => {
    if (this.touchId !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    e.preventDefault();
    this.touchId = touch.identifier;
    this.joystick = {
      active: true,
      originX: touch.clientX,
      originY: touch.clientY,
      currentX: touch.clientX,
      currentY: touch.clientY,
      dx: 0,
      dy: 0,
    };
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (this.touchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.touchId) {
        e.preventDefault();
        const rawDx = touch.clientX - this.joystick.originX;
        const rawDy = touch.clientY - this.joystick.originY;
        const dist = Math.hypot(rawDx, rawDy);
        const clampedDist = Math.min(dist, this.maxRadius);
        const angle = Math.atan2(rawDy, rawDx);

        this.joystick.currentX = this.joystick.originX + Math.cos(angle) * clampedDist;
        this.joystick.currentY = this.joystick.originY + Math.sin(angle) * clampedDist;

        const deadzone = 10;
        if (dist < deadzone) {
          this.joystick.dx = 0;
          this.joystick.dy = 0;
        } else {
          this.joystick.dx = (Math.cos(angle) * clampedDist) / this.maxRadius;
          this.joystick.dy = (Math.sin(angle) * clampedDist) / this.maxRadius;
        }
        break;
      }
    }
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    if (this.touchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.touchId) {
        this.resetJoystick();
        break;
      }
    }
  };

  private resetJoystick(): void {
    this.touchId = null;
    this.joystick.active = false;
    this.joystick.dx = 0;
    this.joystick.dy = 0;
  }

  public getAxis(): { x: number; y: number } {
    let x = 0;
    let y = 0;

    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) x -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) x += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) y -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) y += 1;

    if (x === 0 && y === 0 && this.joystick.active) {
      if (Math.abs(this.joystick.dx) > Math.abs(this.joystick.dy) * 1.15) {
        x = Math.abs(this.joystick.dx) > 0.25 ? Math.sign(this.joystick.dx) : 0;
      } else if (Math.abs(this.joystick.dy) > 0.25) {
        y = Math.sign(this.joystick.dy);
      }
      // Allow simultaneous horizontal steering while flying upward
      if (this.joystick.dy < -0.35 && Math.abs(this.joystick.dx) > 0.25) {
        x = Math.sign(this.joystick.dx);
        y = -1;
      }
    }

    return { x, y };
  }

  /** Drop one-shot presses made while a menu was open, so they don't fire on resume. */
  public clearQueued(): void {
    this.radarQueued = false;
    this.pauseQueued = false;
    this.interactQueued = false;
    this.fireQueued = false;
    this.anyKeyQueued = false;
  }

  public triggerFire(): void {
    this.fireQueued = true;
  }

  public consumeRadarPressed(): boolean {
    if (this.radarQueued) {
      this.radarQueued = false;
      return true;
    }
    return false;
  }

  public triggerRadar(): void {
    this.radarQueued = true;
  }

  public consumePausePressed(): boolean {
    if (this.pauseQueued) {
      this.pauseQueued = false;
      return true;
    }
    return false;
  }

  public consumeInteractPressed(): boolean {
    if (this.interactQueued) {
      this.interactQueued = false;
      return true;
    }
    return false;
  }

  public consumeFirePressed(): boolean {
    if (this.fireQueued || this.keys.has('KeyF')) {
      this.fireQueued = false;
      return true;
    }
    return false;
  }

  public consumeAnyKey(): boolean {
    if (this.anyKeyQueued) {
      this.anyKeyQueued = false;
      return true;
    }
    return false;
  }

  public getJoystick(): JoystickState {
    return this.joystick;
  }
}

