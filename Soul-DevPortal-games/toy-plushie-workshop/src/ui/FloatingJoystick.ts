export interface JoystickVector {
  x: number;
  y: number;
}

export class FloatingJoystick {
  private readonly baseEl: HTMLDivElement;
  private readonly knobEl: HTMLDivElement;
  private readonly maxRadius = 46;

  private activePointerId: number | null = null;
  private originX = 0;
  private originY = 0;
  private vector: JoystickVector = { x: 0, y: 0 };

  constructor(container: HTMLElement) {
    this.baseEl = document.createElement('div');
    this.baseEl.className = 'floating-joystick-base';
    this.baseEl.style.display = 'none';

    this.knobEl = document.createElement('div');
    this.knobEl.className = 'floating-joystick-knob';
    this.baseEl.appendChild(this.knobEl);
    container.appendChild(this.baseEl);

    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.reset);
  }

  public getVector(): JoystickVector {
    return this.vector;
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.reset);
    this.baseEl.remove();
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.activePointerId !== null) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const target = e.target as HTMLElement | null;
    if (target && target.closest('.hud-overlay')) return;

    this.activePointerId = e.pointerId;
    this.originX = e.clientX;
    this.originY = e.clientY;
    this.vector = { x: 0, y: 0 };

    this.baseEl.style.left = `${this.originX}px`;
    this.baseEl.style.top = `${this.originY}px`;
    this.baseEl.style.display = 'block';
    this.knobEl.style.transform = 'translate(-50%, -50%)';
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;

    const dx = e.clientX - this.originX;
    const dy = e.clientY - this.originY;
    const dist = Math.hypot(dx, dy);

    if (dist < 1) {
      this.vector = { x: 0, y: 0 };
      this.knobEl.style.transform = 'translate(-50%, -50%)';
      return;
    }

    const clamped = Math.min(dist, this.maxRadius);
    const nx = dx / dist;
    const ny = dy / dist;

    this.vector = {
      x: (nx * clamped) / this.maxRadius,
      y: (ny * clamped) / this.maxRadius,
    };

    const knobX = nx * clamped;
    const knobY = ny * clamped;
    this.knobEl.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    this.reset();
  };

  private readonly reset = (): void => {
    this.activePointerId = null;
    this.vector = { x: 0, y: 0 };
    this.baseEl.style.display = 'none';
  };
}
