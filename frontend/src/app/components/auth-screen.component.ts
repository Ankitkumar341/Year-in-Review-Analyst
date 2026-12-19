import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-auth-screen',
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="auth-shell">
      <div class="auth-card fade-in">
        <div class="brand-row">
          <div class="brand-mark"><i class="pi pi-compass"></i></div>
          <span class="brand-name serif">YearLens</span>
        </div>

        <h1 class="serif">Turn a messy year into an honest, evidence-backed reflection.</h1>
        <p class="subtitle">
          Bring journal notes, calendar exports, expense CSVs, or team retros.
          Every insight cites real evidence, admits when data is thin, lets you challenge
          conclusions, and keeps private entries out of your shareable story.
        </p>

        <div class="pillar-grid">
          <div class="pillar">
            <i class="pi pi-verified"></i>
            <span>Zero-hallucination evidence links</span>
          </div>
          <div class="pillar">
            <i class="pi pi-comments"></i>
            <span>Challenge &amp; reshape conclusions</span>
          </div>
          <div class="pillar">
            <i class="pi pi-shield"></i>
            <span>Hard privacy-stripped story export</span>
          </div>
        </div>

        <div class="auth-actions">
          <button
            type="button"
            class="google-btn"
            [disabled]="auth.loading()"
            (click)="auth.signInWithGoogle()">
            <i class="pi pi-google"></i>
            <span>{{ auth.loading() ? 'Connecting…' : 'Continue with Google' }}</span>
          </button>

          <div class="divider"><span>or</span></div>

          <button
            type="button"
            class="guest-btn"
            (click)="auth.continueAsGuest()">
            <i class="pi pi-user"></i>
            <span>Continue as Guest</span>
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
          Guest mode runs seamlessly without storing personal credentials.
          Your private entries are stripped on the server before story generation.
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
      background:
        radial-gradient(circle at 12% 18%, rgba(184, 92, 56, 0.08), transparent 42%),
        radial-gradient(circle at 88% 82%, rgba(56, 102, 82, 0.08), transparent 44%),
        var(--bg-canvas);
    }
    .auth-card {
      max-width: 540px;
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
      border-radius: 10px;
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
      line-height: 1.2;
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
      border: 1px solid #ecd5a7;
      border-radius: var(--radius-sm);
      color: #6b470b;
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
}
