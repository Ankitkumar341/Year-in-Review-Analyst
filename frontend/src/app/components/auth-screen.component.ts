import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../services/auth.service';
import { ThemeService } from '../services/theme.service';
import { I18nService } from '../services/i18n.service';
import { FuzzyTextComponent } from './fuzzy-text.component';

@Component({
  selector: 'app-auth-screen',
  standalone: true,
  imports: [CommonModule, FuzzyTextComponent],
  template: `
    <main class="auth-shell">
      <div class="auth-top-controls">
        <button type="button" class="pill-toggle" (click)="i18n.toggle()" [attr.aria-label]="'Switch language'">
          <i class="pi pi-globe"></i> {{ i18n.lang() === 'en' ? 'हिन्दी' : 'English' }}
        </button>
        <button type="button" class="pill-toggle" (click)="theme.toggle()" [attr.aria-label]="'Toggle dark or light theme'">
          <i class="pi" [class.pi-moon]="theme.mode() === 'light'" [class.pi-sun]="theme.mode() === 'dark'"></i>
          {{ theme.mode() === 'light' ? 'Dark' : 'Light' }}
        </button>
      </div>

      <div class="auth-card fade-in">
        <div class="brand-row">
          <div class="brand-mark"><i class="pi pi-compass"></i></div>
          <span class="brand-name serif">YearLens</span>
        </div>

        <h1 class="serif">
          <app-fuzzy-text [text]="i18n.t('authTitle')" [accent]="true" />
        </h1>
        <p class="subtitle">{{ i18n.t('authSub') }}</p>

        <div class="pillar-grid">
          <div class="pillar">
            <i class="pi pi-verified"></i>
            <span>{{ i18n.t('authPillar1') }}</span>
          </div>
          <div class="pillar">
            <i class="pi pi-comments"></i>
            <span>{{ i18n.t('authPillar2') }}</span>
          </div>
          <div class="pillar">
            <i class="pi pi-shield"></i>
            <span>{{ i18n.t('authPillar3') }}</span>
          </div>
        </div>

        <div class="auth-actions">
          <button
            type="button"
            class="google-btn"
            [disabled]="auth.loading()"
            (click)="auth.signInWithGoogle()">
            <i class="pi pi-google"></i>
            <span>{{ auth.loading() ? 'Connecting…' : i18n.t('continueGoogle') }}</span>
          </button>

          <div class="divider"><span>or</span></div>

          <button
            type="button"
            class="guest-btn"
            (click)="auth.continueAsGuest()">
            <i class="pi pi-user"></i>
            <span>{{ i18n.t('continueGuest') }}</span>
          </button>
        </div>

        @if (auth.authError()) {
          <div class="auth-error" role="alert">
            <i class="pi pi-info-circle"></i>
            <span>{{ auth.authError() }}</span>
          </div>
        }

        <p class="privacy-note">
          <i class="pi pi-lock"></i>
          {{ i18n.t('authPrivacy') }}
        </p>
      </div>
    </main>
  `,
  styles: [`
    .auth-shell {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      position: relative;
    }
    .auth-top-controls {
      position: fixed;
      top: 1rem;
      right: 1.25rem;
      display: flex;
      gap: 0.45rem;
      z-index: 20;
    }
    .pill-toggle {
      background: var(--bg-surface);
      border: 1px solid var(--border-warm);
      color: var(--ink-primary);
      padding: 0.42rem 0.78rem;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      cursor: pointer;
      font-family: var(--font-sans);
      box-shadow: var(--shadow-card);
    }
    .pill-toggle:hover {
      background: var(--bg-subtle);
      border-color: var(--border-strong);
    }
    .auth-card {
      max-width: 560px;
      width: 100%;
      background: var(--bg-surface);
      border: 1px solid var(--border-warm);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-elevated);
      padding: 2.25rem;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      margin-bottom: 1.25rem;
    }
    .brand-mark {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      background: var(--accent-terra);
      color: #fff;
      display: grid;
      place-items: center;
      font-size: 1.15rem;
    }
    .brand-name {
      font-size: 1.35rem;
      font-weight: 700;
      color: var(--ink-primary);
    }
    h1 {
      font-size: 1.85rem;
      line-height: 1.22;
      margin-bottom: 0.75rem;
      color: var(--ink-primary);
    }
    .subtitle {
      color: var(--ink-secondary);
      font-size: 0.96rem;
      margin: 0 0 1.35rem;
    }
    .pillar-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.6rem;
      margin-bottom: 1.6rem;
    }
    .pillar {
      background: var(--bg-subtle);
      border: 1px solid var(--border-warm);
      border-radius: var(--radius-sm);
      padding: 0.65rem;
      font-size: 0.78rem;
      color: var(--ink-secondary);
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      font-weight: 500;
    }
    .pillar i {
      color: var(--accent-sage);
      font-size: 0.95rem;
    }
    .auth-actions {
      display: flex;
      flex-direction: column;
      gap: 0.7rem;
    }
    .google-btn, .guest-btn {
      width: 100%;
      padding: 0.82rem 1rem;
      border-radius: var(--radius-sm);
      font-size: 0.95rem;
      font-weight: 600;
      font-family: var(--font-sans);
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.6rem;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .google-btn {
      background: var(--accent-terra);
      color: #fff;
      border: 1px solid var(--accent-terra);
    }
    .google-btn:hover:not(:disabled) {
      background: var(--accent-terra-hover);
    }
    .google-btn:disabled {
      opacity: 0.65;
      cursor: wait;
    }
    .guest-btn {
      background: var(--bg-surface);
      color: var(--ink-primary);
      border: 1px solid var(--border-strong);
    }
    .guest-btn:hover {
      background: var(--bg-subtle);
    }
    .divider {
      text-align: center;
      color: var(--ink-muted);
      font-size: 0.8rem;
      position: relative;
    }
    .divider::before, .divider::after {
      content: '';
      position: absolute;
      top: 50%;
      width: 42%;
      height: 1px;
      background: var(--border-warm);
    }
    .divider::before { left: 0; }
    .divider::after { right: 0; }
    .auth-error {
      margin-top: 1rem;
      padding: 0.65rem 0.85rem;
      background: var(--bg-ochre-soft);
      border: 1px solid rgba(224, 166, 75, 0.4);
      border-radius: var(--radius-sm);
      color: var(--accent-ochre);
      font-size: 0.84rem;
      display: flex;
      gap: 0.5rem;
      align-items: flex-start;
    }
    .privacy-note {
      margin: 1.25rem 0 0;
      font-size: 0.78rem;
      color: var(--ink-muted);
      display: flex;
      gap: 0.45rem;
      align-items: flex-start;
    }
    @media (max-width: 560px) {
      .auth-card { padding: 1.5rem; }
      .pillar-grid { grid-template-columns: 1fr; }
    }
  `]
})
export class AuthScreenComponent {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly i18n = inject(I18nService);
}
