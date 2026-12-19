import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * Interactive Fuzzy Text animation inspired by ngxui.com/docs/fuzzy-text.
 * Glitch layers are aria-hidden so screen readers read the heading exactly once.
 */
@Component({
  selector: 'app-fuzzy-text',
  standalone: true,
  imports: [CommonModule],
  template: `
    <span class="fuzzy-wrap" [class.accent]="accent">
      <span class="fuzzy-main">{{ text }}</span>
      <span class="fuzzy-layer top" aria-hidden="true">{{ text }}</span>
      <span class="fuzzy-layer bot" aria-hidden="true">{{ text }}</span>
    </span>
  `,
  styles: [`
    .fuzzy-wrap {
      position: relative;
      display: inline-block;
      cursor: default;
    }
    .fuzzy-layer {
      position: absolute;
      inset: 0;
      pointer-events: none;
      user-select: none;
      opacity: 0;
      transition: opacity 0.22s ease;
    }
    .fuzzy-layer.top {
      color: var(--accent-terra);
      clip-path: polygon(0 0, 100% 0, 100% 48%, 0 48%);
    }
    .fuzzy-layer.bot {
      color: var(--accent-sage);
      clip-path: polygon(0 52%, 100% 52%, 100% 100%, 0 100%);
    }
    .fuzzy-wrap:hover .fuzzy-layer {
      opacity: 0.72;
      animation: fuzzyShift 0.36s steps(2, end) infinite;
    }
    .fuzzy-wrap.accent .fuzzy-main {
      background: linear-gradient(120deg, var(--accent-terra) 0%, #d47b4e 45%, var(--accent-sage) 100%);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    @keyframes fuzzyShift {
      0%   { transform: translate(-1.5px, 0.5px); filter: blur(0.4px); }
      50%  { transform: translate(1.5px, -0.5px); filter: blur(0.8px); }
      100% { transform: translate(-1px, 0); filter: blur(0.3px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .fuzzy-wrap:hover .fuzzy-layer { animation: none; opacity: 0; }
    }
  `]
})
export class FuzzyTextComponent {
  @Input({ required: true }) text = '';
  @Input() accent = false;
}
