import { Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthUser } from '../models/review.models';
import { environment } from '../../environments/environment';

export const QUERY_CATEGORIES = [
  'Report a Bug',
  'Technical Issue',
  'Incorrect Information',
  'Feature Suggestion',
  'General Feedback',
  'Request Help',
  'Other'
] as const;

export type SubmissionState = 'idle' | 'submitting' | 'success' | 'error';

@Component({
  selector: 'app-feedback-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    @if (visible) {
      <div class="overlay" (click)="attemptClose()">
        <div class="dialog fade-in" role="dialog" aria-modal="true" aria-labelledby="fb-title" (click)="$event.stopPropagation()">
          <div class="dialog-header">
            <div>
              <h2 id="fb-title" class="serif">{{ mode === 'issue' ? 'Report an Issue' : 'Send Feedback' }}</h2>
              <p class="dialog-sub">Share bugs, suggestions, or questions directly with the team.</p>
            </div>
            <button type="button" class="icon-close" aria-label="Close dialog" (click)="attemptClose()">
              <i class="pi pi-times"></i>
            </button>
          </div>

          @if (confirmDiscard) {
            <div class="discard-bar" role="alert">
              <span>You have unsaved text. Discard and close?</span>
              <div class="discard-actions">
                <button type="button" class="link-btn" (click)="confirmDiscard = false">Keep editing</button>
                <button type="button" class="danger-btn" (click)="forceClose()">Discard</button>
              </div>
            </div>
          }

          @if (state === 'success') {
            <div class="status-box status-success" role="status">
              <i class="pi pi-check-circle"></i>
              <div>
                <strong>Thank you — your message was sent.</strong>
                <p>We received your {{ lastSubmittedCategory }} report and will review it shortly.</p>
              </div>
            </div>
            <div class="dialog-footer">
              <button type="button" class="btn-secondary action-btn" (click)="resetForAnother()">Send another</button>
              <button type="button" class="btn-primary action-btn" (click)="forceClose()">Done</button>
            </div>
          } @else {
            <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
              <div class="grid-2">
                <label class="field">
                  <span>Name *</span>
                  <input type="text" formControlName="name" placeholder="Your name" autocomplete="name" />
                  @if (showError('name')) {
                    <small class="err">Name is required.</small>
                  }
                </label>

                <label class="field">
                  <span>Email Address *</span>
                  <input type="email" formControlName="email" placeholder="you@example.com" autocomplete="email" />
                  @if (form.get('email')?.touched && form.get('email')?.hasError('required')) {
                    <small class="err">Email address is required.</small>
                  } @else if (form.get('email')?.touched && form.get('email')?.hasError('email')) {
                    <small class="err">Enter a valid email address.</small>
                  }
                </label>
              </div>

              <div class="grid-2">
                <label class="field">
                  <span>Query Category *</span>
                  <select formControlName="category">
                    <option value="">Select a category…</option>
                    @for (cat of categories; track cat) {
                      <option [value]="cat">{{ cat }}</option>
                    }
                  </select>
                  @if (showError('category')) {
                    <small class="err">Please choose a category.</small>
                  }
                </label>

                <label class="field">
                  <span>Affected Page / Feature (optional)</span>
                  <input type="text" formControlName="affectedPage" placeholder="e.g., Story Export, Evidence Vault" />
                </label>
              </div>

              <label class="field">
                <span>Subject *</span>
                <input type="text" formControlName="subject" placeholder="Short summary" />
                @if (showError('subject')) {
                  <small class="err">Subject is required.</small>
                }
              </label>

              <label class="field">
                <div class="label-row">
                  <span>Detailed Description *</span>
                  <small class="counter">{{ descLength }} / {{ maxDesc }}</small>
                </div>
                <textarea
                  rows="4"
                  formControlName="description"
                  [maxlength]="maxDesc"
                  placeholder="Describe what happened or what would help (minimum 15 characters)…"></textarea>
                @if (form.get('description')?.touched && form.get('description')?.hasError('required')) {
                  <small class="err">Description is required.</small>
                } @else if (form.get('description')?.touched && form.get('description')?.hasError('minlength')) {
                  <small class="err">Please enter at least 15 characters.</small>
                } @else if (form.get('description')?.touched && form.get('description')?.hasError('maxlength')) {
                  <small class="err">Maximum {{ maxDesc }} characters allowed.</small>
                }
              </label>

              <p class="context-note">
                <i class="pi pi-info-circle"></i>
                Context attached: {{ appName }} v{{ appVersion }} · {{ user?.accessType || 'Guest' }} access.
                No auth tokens or private vault contents are collected.
              </p>

              @if (state === 'error' && errorMessage) {
                <div class="status-box status-error" role="alert">
                  <i class="pi pi-exclamation-triangle"></i>
                  <span>{{ errorMessage }}</span>
                </div>
              }

              <div class="dialog-footer">
                <button type="button" class="link-btn" [disabled]="state === 'submitting'" (click)="clearForm()">Clear form</button>
                <div class="footer-right">
                  <button type="button" class="btn-secondary action-btn" [disabled]="state === 'submitting'" (click)="attemptClose()">Cancel</button>
                  <button type="submit" class="btn-primary action-btn" [disabled]="state === 'submitting'">
                    @if (state === 'submitting') {
                      <i class="pi pi-spin pi-spinner"></i> Sending…
                    } @else {
                      <i class="pi pi-send"></i> Submit
                    }
                  </button>
                </div>
              </div>
            </form>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    .overlay {
      position: fixed;
      inset: 0;
      background: rgba(38, 33, 29, 0.45);
      backdrop-filter: blur(2px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      z-index: 1000;
    }
    .dialog {
      width: 100%;
      max-width: 600px;
      max-height: 92vh;
      overflow-y: auto;
      background: var(--bg-surface);
      border: 1px solid var(--border-warm);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-elevated);
      padding: 1.5rem;
    }
    .dialog-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      margin-bottom: 1rem;
    }
    .dialog-header h2 { margin: 0 0 0.2rem; font-size: 1.4rem; }
    .dialog-sub { margin: 0; font-size: 0.86rem; color: var(--ink-muted); }
    .icon-close {
      background: transparent;
      border: 1px solid var(--border-warm);
      border-radius: 8px;
      width: 34px;
      height: 34px;
      cursor: pointer;
      color: var(--ink-secondary);
    }
    .icon-close:hover { background: var(--bg-subtle); }
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.85rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      margin-bottom: 0.85rem;
      font-size: 0.83rem;
      font-weight: 600;
      color: var(--ink-primary);
    }
    .label-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .counter { color: var(--ink-muted); font-weight: 500; }
    input, select, textarea {
      width: 100%;
      padding: 0.6rem 0.72rem;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      font-family: var(--font-sans);
      font-size: 0.88rem;
      color: var(--ink-primary);
      background: var(--bg-surface);
    }
    input:focus, select:focus, textarea:focus {
      outline: none;
      border-color: var(--accent-terra);
      box-shadow: 0 0 0 3px rgba(184, 92, 56, 0.14);
    }
    .err { color: var(--accent-rust); font-weight: 500; font-size: 0.76rem; }
    .context-note {
      font-size: 0.76rem;
      color: var(--ink-muted);
      display: flex;
      gap: 0.4rem;
      align-items: center;
      margin: 0.25rem 0 0.85rem;
    }
    .status-box {
      display: flex;
      gap: 0.6rem;
      align-items: flex-start;
      padding: 0.75rem 0.9rem;
      border-radius: var(--radius-sm);
      font-size: 0.85rem;
      margin-bottom: 0.85rem;
    }
    .status-success {
      background: var(--bg-sage-soft);
      color: var(--accent-sage);
      border: 1px solid #b9d5c8;
    }
    .status-success p { margin: 0.2rem 0 0; }
    .status-error {
      background: #f8ecea;
      color: var(--accent-rust);
      border: 1px solid #e7b8b3;
    }
    .discard-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      padding: 0.65rem 0.85rem;
      margin-bottom: 0.9rem;
      background: var(--bg-ochre-soft);
      border: 1px solid #ecd5a7;
      border-radius: var(--radius-sm);
      font-size: 0.84rem;
      color: #6b470b;
    }
    .discard-actions { display: flex; gap: 0.5rem; }
    .dialog-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      margin-top: 0.5rem;
    }
    .footer-right { display: flex; gap: 0.6rem; }
    .action-btn {
      padding: 0.58rem 1rem;
      font-size: 0.86rem;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
    }
    .link-btn {
      background: transparent;
      border: none;
      color: var(--ink-secondary);
      font-weight: 600;
      font-size: 0.82rem;
      cursor: pointer;
      text-decoration: underline;
    }
    .danger-btn {
      background: var(--accent-rust);
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 0.35rem 0.7rem;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
    }
    @media (max-width: 560px) {
      .grid-2 { grid-template-columns: 1fr; }
    }
  `]
})
export class FeedbackDialogComponent implements OnChanges {
  @Input() visible = false;
  @Input() mode: 'issue' | 'feedback' = 'feedback';
  @Input() user: AuthUser | null = null;
  @Output() closed = new EventEmitter<void>();

  private readonly fb = inject(FormBuilder);
  private readonly http = inject(HttpClient);

  readonly categories = QUERY_CATEGORIES;
  readonly maxDesc = 2000;
  readonly appName = environment.appName;
  readonly appVersion = environment.appVersion;

  state: SubmissionState = 'idle';
  errorMessage = '';
  confirmDiscard = false;
  lastSubmittedCategory = '';
  private inFlight = false;

  readonly form = this.fb.nonNullable.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    category: ['', Validators.required],
    subject: ['', Validators.required],
    description: ['', [Validators.required, Validators.minLength(15), Validators.maxLength(2000)]],
    affectedPage: ['']
  });

  get descLength(): number {
    return this.form.controls.description.value.length;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['visible'] && this.visible) {
      this.confirmDiscard = false;
      this.errorMessage = '';
      if (this.state !== 'submitting') {
        this.state = 'idle';
      }
      if (this.user?.accessType === 'Google') {
        if (!this.form.controls.name.value) {
          this.form.controls.name.setValue(this.user.displayName);
        }
        if (!this.form.controls.email.value && this.user.email) {
          this.form.controls.email.setValue(this.user.email);
        }
      }
      this.form.controls.category.setValue(this.mode === 'issue' ? 'Report a Bug' : 'General Feedback');
    }
  }

  showError(field: 'name' | 'category' | 'subject'): boolean {
    const ctrl = this.form.controls[field];
    return ctrl.touched && ctrl.invalid;
  }

  clearForm(): void {
    this.form.reset({
      name: this.user?.accessType === 'Google' ? this.user.displayName : '',
      email: this.user?.accessType === 'Google' ? this.user.email : '',
      category: '',
      subject: '',
      description: '',
      affectedPage: ''
    });
    this.errorMessage = '';
    this.state = 'idle';
  }

  resetForAnother(): void {
    this.clearForm();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible) {
      this.attemptClose();
    }
  }

  attemptClose(): void {
    if (this.state === 'submitting') return;
    if (this.state !== 'success' && this.form.dirty && this.descLength > 0) {
      this.confirmDiscard = true;
      return;
    }
    this.forceClose();
  }

  forceClose(): void {
    this.confirmDiscard = false;
    this.clearForm();
    this.closed.emit();
  }

  async submit(): Promise<void> {
    if (this.inFlight || this.state === 'submitting') return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const accessKey = environment.web3formsAccessKey?.trim();
    if (!accessKey) {
      this.state = 'error';
      this.errorMessage =
        'Web3Forms access key is not configured yet (set WEB3FORMS_ACCESS_KEY in your environment). Your text has been preserved.';
      return;
    }

    this.inFlight = true;
    this.state = 'submitting';
    this.errorMessage = '';

    const v = this.form.getRawValue();
    const emailSubject = `[${this.appName}] - [${v.category}] - [${v.subject}]`;
    const payload = {
      access_key: accessKey,
      subject: emailSubject,
      from_name: v.name,
      name: v.name,
      email: v.email,
      category: v.category,
      affected_page: v.affectedPage || 'Not specified',
      message: v.description,
      application_name: this.appName,
      application_version: this.appVersion,
      page_url: typeof window !== 'undefined' ? window.location.href : '',
      browser_info: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      user_access_type: this.user?.accessType || 'Guest',
      submission_timestamp: new Date().toISOString()
    };

    try {
      const resp = await firstValueFrom(
        this.http.post<{ success?: boolean; message?: string }>('https://api.web3forms.com/submit', payload)
      );
      if (resp?.success) {
        this.lastSubmittedCategory = v.category;
        this.state = 'success';
        this.form.reset();
      } else {
        this.state = 'error';
        this.errorMessage = resp?.message || 'Submission could not be verified by Web3Forms. Please retry.';
      }
    } catch {
      this.state = 'error';
      this.errorMessage = 'Network error while submitting. Your details are preserved — please retry.';
    } finally {
      this.inFlight = false;
    }
  }
}
