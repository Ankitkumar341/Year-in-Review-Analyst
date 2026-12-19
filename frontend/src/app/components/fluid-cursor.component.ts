import { Component, OnDestroy, OnInit } from '@angular/core';

/**
 * Silky-smooth GPU-accelerated fluid cursor glow (pointer devices only).
 * Automatically disables on touch screens and when prefers-reduced-motion is enabled.
 */
@Component({
  selector: 'app-fluid-cursor',
  standalone: true,
  template: `<div class="fluid-glow" [style.transform]="transform" [style.opacity]="visible ? 1 : 0" aria-hidden="true"></div>`,
  styles: [`
    .fluid-glow {
      position: fixed;
      top: 0;
      left: 0;
      width: 420px;
      height: 420px;
      margin-left: -210px;
      margin-top: -210px;
      border-radius: 50%;
      pointer-events: none;
      z-index: 0;
      background: radial-gradient(circle, var(--glow-a) 0%, var(--glow-b) 38%, transparent 72%);
      filter: blur(26px);
      will-change: transform, opacity;
      transition: opacity 0.35s ease;
    }
    @media (hover: none), (pointer: coarse), (prefers-reduced-motion: reduce) {
      .fluid-glow { display: none !important; }
    }
  `]
})
export class FluidCursorComponent implements OnInit, OnDestroy {
  transform = 'translate3d(-999px, -999px, 0)';
  visible = false;

  private targetX = -999;
  private targetY = -999;
  private currentX = -999;
  private currentY = -999;
  private rafId: number | null = null;
  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    this.targetX = e.clientX;
    this.targetY = e.clientY;
    if (!this.visible) {
      this.currentX = e.clientX;
      this.currentY = e.clientY;
      this.visible = true;
    }
  };
  private readonly onLeave = () => { this.visible = false; };

  ngOnInit(): void {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    window.addEventListener('pointermove', this.onMove, { passive: true });
    document.addEventListener('pointerleave', this.onLeave);
    this.tick();
  }

  private tick(): void {
    this.currentX += (this.targetX - this.currentX) * 0.14;
    this.currentY += (this.targetY - this.currentY) * 0.14;
    this.transform = `translate3d(${this.currentX.toFixed(1)}px, ${this.currentY.toFixed(1)}px, 0)`;
    this.rafId = requestAnimationFrame(() => this.tick());
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', this.onMove);
      document.removeEventListener('pointerleave', this.onLeave);
    }
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
  }
}
