import { Component, HostListener, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './services/auth.service';
import { ReviewApiService } from './services/review-api.service';
import { PdfExportService } from './services/pdf-export.service';
import { AuthScreenComponent } from './components/auth-screen.component';
import { FeedbackDialogComponent } from './components/feedback-dialog.component';
import { VoiceBriefComponent } from './components/voice-brief.component';
import { FuzzyTextComponent } from './components/fuzzy-text.component';
import { FluidCursorComponent } from './components/fluid-cursor.component';
import { ThemeService } from './services/theme.service';
import { I18nService } from './services/i18n.service';
import {
  AskResponse,
  EvidenceItem,
  Insight,
  MonthlyMetric,
  SourceType,
  StoryResponse,
  TierStatus,
  YearReviewResponse
} from './models/review.models';

type WorkspaceTab = 'vault' | 'review' | 'ask' | 'story';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, AuthScreenComponent, FeedbackDialogComponent, VoiceBriefComponent, FuzzyTextComponent, FluidCursorComponent],
  template: `
    <app-fluid-cursor />
    @if (!auth.user()) {
      <app-auth-screen />
    } @else {
      <div class="app-shell">
        <a class="skip-link" href="#main-content">Skip to main content</a>
        <header class="topbar">
          <div class="topbar-inner">
            <div class="brand">
              <div class="brand-mark"><i class="pi pi-compass"></i></div>
              <div>
                <div class="brand-name serif">YearLens</div>
                <div class="brand-tag">{{ i18n.t('brandTag') }}</div>
              </div>
            </div>

            <nav class="tab-nav" aria-label="Workspace sections">
              <button type="button" [class.active]="activeTab() === 'vault'" (click)="switchTab('vault')">
                <i class="pi" [class.pi-check]="evidence().length && activeTab() === 'vault'" [class.pi-inbox]="!evidence().length || activeTab() !== 'vault'"></i>
                <span>{{ i18n.t('tabEvidence') }}</span>
                @if (evidence().length) {
                  <span class="nav-count">{{ evidence().length }}</span>
                }
              </button>
              <button type="button" [class.active]="activeTab() === 'review'" [disabled]="!review()" (click)="switchTab('review')">
                <span>{{ i18n.t('tabReview') }}</span>
              </button>
              <button type="button" [class.active]="activeTab() === 'ask'" [disabled]="!review()" (click)="switchTab('ask')">
                <span>{{ i18n.t('tabAsk') }}</span>
              </button>
              <button type="button" [class.active]="activeTab() === 'story'" [disabled]="!review()" (click)="openStoryTab()">
                <span>{{ i18n.t('tabStory') }}</span>
              </button>
            </nav>

            <div class="header-actions">
              <button type="button" class="hdr-link" (click)="i18n.toggle()" title="Switch UI language" aria-label="Switch UI language">
                <i class="pi pi-globe"></i> <span class="hide-sm">{{ i18n.lang() === 'en' ? 'हिं' : 'EN' }}</span>
              </button>
              <button type="button" class="hdr-link" (click)="theme.toggle()" title="Toggle dark/light mode" aria-label="Toggle dark or light mode">
                <i class="pi" [class.pi-moon]="theme.mode() === 'light'" [class.pi-sun]="theme.mode() === 'dark'"></i>
              </button>
              <button type="button" class="hdr-link" (click)="openFeedback('issue')" title="Report an Issue or Send Feedback" aria-label="Report an Issue or Send Feedback">
                <i class="pi pi-flag"></i> <span class="hide-sm">{{ i18n.t('feedback') }}</span>
              </button>
              <button type="button" class="user-pill" (click)="auth.logout()" title="Sign out" aria-label="Sign out of YearLens">
                <i class="pi" [class.pi-google]="auth.user()?.accessType === 'Google'" [class.pi-user]="auth.user()?.accessType === 'Guest'"></i>
                <div class="user-meta hide-sm">
                  <span class="user-name">{{ auth.user()?.displayName }}</span>
                  <span class="user-sub">{{ i18n.t('signOut') }}</span>
                </div>
                <i class="pi pi-sign-out"></i>
              </button>
            </div>
          </div>
        </header>

        <main class="container" id="main-content" tabindex="-1">
          @if (globalError()) {
            <div class="banner banner-error" role="alert">
              <i class="pi pi-exclamation-triangle"></i>
              <span>{{ globalError() }}</span>
              <button type="button" class="banner-close" (click)="globalError.set('')" aria-label="Dismiss error"><i class="pi pi-times"></i></button>
            </div>
          }

          @if (toastMessage()) {
            <div class="banner banner-ok" role="status" aria-live="polite">
              <i class="pi pi-check-circle"></i>
              <span>{{ toastMessage() }}</span>
            </div>
          }

          <!-- TAB 1: EVIDENCE VAULT -->
          @if (activeTab() === 'vault') {
            <section class="fade-in">
              <!-- Editorial Hero (Zero mock data — real user inputs only) -->
              <div class="vault-hero">
                <h1 class="serif hero-title">
                  {{ i18n.t('heroTitle') }} —<br />
                  <app-fuzzy-text [text]="i18n.t('heroHighlight')" [accent]="true" />
                </h1>
                <p class="hero-sub">{{ i18n.t('heroSub') }}</p>
                <div class="hero-ctas">
                  <label class="btn-primary btn btn-hero" tabindex="0">
                    <i class="pi pi-upload"></i> {{ i18n.t('uploadData') }}
                    <input type="file" accept=".txt,.md,.csv,.ics,.json" (change)="onFileUpload($event)" hidden />
                  </label>
                  <button type="button" class="btn-outline btn btn-hero" (click)="scrollToPaste()">
                    <i class="pi pi-pencil"></i> {{ i18n.t('pasteData') }}
                  </button>
                </div>
                <p class="hero-trust"><i class="pi pi-shield"></i> {{ i18n.t('trustLine') }}</p>
              </div>

              <!-- 3-Step Horizontal Overview -->
              <div class="steps-strip">
                <div class="step-card">
                  <div class="step-icon"><i class="pi pi-file"></i></div>
                  <div>
                    <strong>{{ i18n.t('step1Title') }}</strong>
                    <p>{{ i18n.t('step1Desc') }}</p>
                  </div>
                </div>
                <div class="step-card">
                  <div class="step-icon"><i class="pi pi-chart-line"></i></div>
                  <div>
                    <strong>{{ i18n.t('step2Title') }}</strong>
                    <p>{{ i18n.t('step2Desc') }}</p>
                  </div>
                </div>
                <div class="step-card">
                  <div class="step-icon"><i class="pi pi-book"></i></div>
                  <div>
                    <strong>{{ i18n.t('step3Title') }}</strong>
                    <p>{{ i18n.t('step3Desc') }}</p>
                  </div>
                </div>
              </div>

              <!-- Main Dual Cards -->
              <div class="vault-grid">
                <div class="warm-card add-card">
                  <h2 class="serif card-title">{{ i18n.t('addRecords') }}</h2>

                  <div
                    class="dropzone"
                    [class.drag-over]="isDragging()"
                    (dragover)="onDragOver($event)"
                    (dragleave)="isDragging.set(false)"
                    (drop)="onFileDrop($event)">
                    <i class="pi pi-upload drop-icon"></i>
                    <p class="drop-title">
                      Drag &amp; drop files here or
                      <label class="browse-link">
                        browse
                        <input type="file" accept=".txt,.md,.csv,.ics,.json" (change)="onFileUpload($event)" hidden />
                      </label>
                      (<code>.txt</code>, <code>.md</code>, <code>.csv</code>, <code>.ics</code>)
                    </p>
                    <div class="format-pills" role="group" aria-label="Source format">
                      @for (fmt of formatOptions; track fmt.value) {
                        <button
                          type="button"
                          class="fmt-pill"
                          [class.active]="sourceType === fmt.value"
                          [attr.aria-pressed]="sourceType === fmt.value"
                          (click)="sourceType = fmt.value">
                          <i class="pi" [class]="fmt.icon"></i> {{ fmt.label }}
                        </button>
                      }
                    </div>
                  </div>

                  <textarea
                    class="paste-box"
                    rows="4"
                    [(ngModel)]="rawInput"
                    placeholder="Or paste dated notes, thoughts, CSV rows, or retros here…"></textarea>

                  <div class="import-actions">
                    <input type="text" class="label-inline" [(ngModel)]="sourceName" placeholder="Source label (e.g., Q1–Q4 Notes)" aria-label="Source label" />
                    <button
                      type="button"
                      class="btn-secondary btn"
                      [disabled]="!rawInput.trim() || parsing()"
                      (click)="parseInput()"
                      [title]="!rawInput.trim() ? 'Paste notes or upload a file first' : 'Parse and add to your Evidence Vault'">
                      <i class="pi pi-plus"></i> {{ parsing() ? 'Parsing…' : i18n.t('addToVault') }}
                    </button>
                  </div>
                </div>

                <div class="warm-card context-card">
                  <h2 class="serif card-title">{{ i18n.t('contextTitle') }}</h2>
                  <div class="field-row-asym">
                    <label class="field">
                      <span>{{ i18n.t('reviewTitleLbl') }}</span>
                      <input type="text" [(ngModel)]="reviewTitle" placeholder="2026 Year in Review" />
                    </label>
                    <label class="field">
                      <span>{{ i18n.t('scopeLbl') }}</span>
                      <select [(ngModel)]="reviewScope">
                        <option value="Personal">Personal</option>
                        <option value="Team">Team</option>
                      </select>
                    </label>
                  </div>
                  <label class="field">
                    <span>{{ i18n.t('goalsLbl') }}</span>
                    <input type="text" [(ngModel)]="userGoals" placeholder="e.g., Protect deep focus, run consistently, read 12 books" />
                  </label>
                  <label class="field">
                    <span>{{ i18n.t('keywordsLbl') }}</span>
                    <input type="text" [(ngModel)]="privateKeywordsInput" placeholder="e.g., therapy, salary, medical, client-name" />
                  </label>

                  @if (tierLoading()) {
                    <div class="tier-strip">
                      <span class="tier-dot"></span>
                      <span>Checking AI analysis pipeline…</span>
                    </div>
                  } @else if (tierStatus()) {
                    <div class="tier-strip tier-ready">
                      <span class="tier-dot on"></span>
                      <span>
                        AI Analysis Ready ·
                        T1 Gemini: {{ tierStatus()!.geminiConfigured ? 'On' : 'Off' }} ·
                        T2 Groq: {{ tierStatus()!.groqConfigured ? 'On' : 'Off' }} ·
                        T3 Verified Engine: On
                      </span>
                    </div>
                  } @else {
                    <div class="tier-strip tier-offline">
                      <span class="tier-dot"></span>
                      <span>Analysis service is connecting — link your live backend URL if just deployed.</span>
                    </div>
                  }
                </div>
              </div>

              <!-- Indexed Evidence List (shown once records are loaded) -->
              @if (evidence().length) {
                <div class="warm-card mt-1">
                  <div class="list-head">
                    <div>
                      <h2 class="serif card-title" style="margin-bottom:0.15rem">
                        Indexed Evidence ({{ evidence().length }} items · {{ privateCount() }} private)
                      </h2>
                      <p class="muted small">
                        Click the lock icon on any row to exclude it from your shareable story.
                      </p>
                    </div>
                    <button type="button" class="link-btn" (click)="clearVault()">Clear vault</button>
                  </div>

                  <div class="evidence-list">
                    @for (ev of evidence(); track ev.id) {
                      <div class="ev-row" [class.ev-private]="ev.privateItem">
                        <span class="evidence-chip">{{ ev.id }}</span>
                        <div class="ev-body">
                          <div class="ev-meta">
                            <strong>{{ ev.dateLabel }}</strong>
                            <span>{{ ev.sourceType.replace('_', ' ') }}</span>
                            @if (ev.amount > 0) {
                              <span class="amount">\${{ ev.amount | number:'1.0-0' }}</span>
                            }
                            @if (ev.energySignal <= -1) {
                              <span class="badge badge-thin">Drain {{ ev.energySignal }}</span>
                            } @else if (ev.energySignal >= 1) {
                              <span class="badge badge-strong">Energy +{{ ev.energySignal }}</span>
                            }
                          </div>
                          <div class="ev-text">{{ ev.content }}</div>
                        </div>
                        <button
                          type="button"
                          class="lock-btn"
                          [class.locked]="ev.privateItem"
                          (click)="togglePrivacy(ev)"
                          [title]="ev.privateItem ? 'Private (excluded from story)' : 'Click to mark private'"
                          [attr.aria-label]="ev.privateItem ? 'Unmark private' : 'Mark private'">
                          <i class="pi" [class.pi-lock]="ev.privateItem" [class.pi-lock-open]="!ev.privateItem"></i>
                        </button>
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- Bottom Evidence Action Bar (No mock buttons in production) -->
              <div class="bottom-vault-bar">
                <div class="bar-left">
                  <span class="bar-label">{{ i18n.t('vaultBarLabel') }}</span>
                  <div class="sample-pills">
                    <span class="muted small">{{ evidence().length ? evidence().length + ' real record(s) indexed (' + privateCount() + ' private)' : i18n.t('vaultHint') }}</span>
                    <button type="button" class="sample-pill" (click)="openFeedback('issue')">
                      <i class="pi pi-flag"></i> {{ i18n.t('reportIssue') }}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  class="btn-primary btn btn-analyze"
                  [disabled]="!evidence().length || analyzing()"
                  (click)="runAnalysis()"
                  [title]="!evidence().length ? 'Upload or paste your records first' : 'Analyze your year with 3-tier AI'">
                  @if (analyzing()) {
                    <i class="pi pi-spin pi-spinner"></i> {{ i18n.t('analyzingBtn') }}
                  } @else {
                    {{ i18n.t('analyzeBtn') }} <i class="pi pi-arrow-right"></i>
                  }
                </button>
              </div>
            </section>
          }

          <!-- TAB 2: HONEST REVIEW -->
          @if (activeTab() === 'review' && review()) {
            <section class="fade-in">
              <div class="warm-card hero-summary">
                <div class="summary-top">
                  <div>
                    <span class="badge badge-strong"><i class="pi pi-verified"></i> {{ review()!.tierUsed }}</span>
                    @if (review()!.fallbackUsed) {
                      <span class="badge badge-thin" style="margin-left:0.4rem">Failover Active</span>
                    }
                    <h1 class="serif" style="margin:0.5rem 0 0.35rem">{{ review()!.title }}</h1>
                  </div>
                  <div class="kpi-strip">
                    <div class="kpi">
                      <span class="kpi-val">{{ review()!.evidenceCount }}</span>
                      <span class="kpi-lbl">Evidence</span>
                    </div>
                    <div class="kpi">
                      <span class="kpi-val">{{ 12 - review()!.missingMonths.length }}/12</span>
                      <span class="kpi-lbl">Months</span>
                    </div>
                    <div class="kpi">
                      <span class="kpi-val">{{ review()!.privateCount }}</span>
                      <span class="kpi-lbl">Private</span>
                    </div>
                  </div>
                </div>
                <p class="exec-summary">{{ review()!.executiveSummary }}</p>
                <p class="verify-note"><i class="pi pi-shield"></i> {{ review()!.verificationNote }}</p>
                <app-voice-brief [briefText]="reviewBriefText()" />
              </div>

              <!-- Monthly Energy / Drain Timeline -->
              <div class="warm-card mt-1">
                <div class="list-head">
                  <div>
                    <h2 class="serif card-title" style="margin-bottom:0.15rem">Monthly Drain Index (Click a month to inspect evidence)</h2>
                    <p class="muted small">Taller terracotta bars indicate higher draining pressure. Hollow bars indicate zero logged evidence (never guessed).</p>
                  </div>
                  @if (selectedMonthFilter()) {
                    <button type="button" class="link-btn" (click)="selectedMonthFilter.set(null)">
                      Clear filter ({{ selectedMonthFilter() }})
                    </button>
                  }
                </div>

                <div class="month-bars" role="group" aria-label="Monthly Drain Index chart">
                  @for (m of review()!.monthlyMetrics; track m.monthNumber) {
                    <button
                      type="button"
                      class="bar-col"
                      [class.selected]="selectedMonthFilter() === m.monthLabel"
                      [disabled]="m.entryCount === 0"
                      [attr.aria-pressed]="selectedMonthFilter() === m.monthLabel"
                      [attr.aria-label]="m.entryCount > 0 ? m.monthLabel + ': drain index ' + Math.round(m.drainIndex) + ' out of 100 across ' + m.entryCount + ' entries' : m.monthLabel + ': no evidence logged'"
                      (click)="selectMonth(m)">
                      <div class="bar-track">
                        @if (m.entryCount > 0) {
                          <div
                            class="bar-fill"
                            [class.high-drain]="m.drainIndex >= 60"
                            [class.low-drain]="m.drainIndex < 40"
                            [style.height.%]="Math.max(12, m.drainIndex)">
                          </div>
                        } @else {
                          <div class="bar-missing"></div>
                        }
                      </div>
                      <span class="bar-lbl">{{ m.monthLabel }}</span>
                      <span class="bar-count">{{ m.entryCount ? m.entryCount : '—' }}</span>
                    </button>
                  }
                </div>

                @if (selectedMonthFilter()) {
                  <div class="month-evidence-box">
                    <strong>Evidence from {{ selectedMonthFilter() }}:</strong>
                    @for (ev of filteredMonthEvidence(); track ev.id) {
                      <div class="mini-ev">
                        <button type="button" class="evidence-chip" (click)="inspectEvidence(ev.id)">{{ ev.id }}</button>
                        <span>{{ ev.content }}</span>
                      </div>
                    }
                  </div>
                }
              </div>

              <!-- Insights Sections -->
              <div class="insights-section mt-1">
                <h2 class="serif section-subhead"><i class="pi pi-sync"></i> Recurring Patterns</h2>
                <div class="cards-grid">
                  @for (ins of review()!.patterns; track ins.id) {
                    <ng-container *ngTemplateOutlet="insightCard; context: { $implicit: ins }"></ng-container>
                  }
                </div>
              </div>

              <div class="insights-section mt-1">
                <h2 class="serif section-subhead"><i class="pi pi-compass"></i> Turning Points</h2>
                <div class="cards-grid">
                  @for (ins of review()!.turningPoints; track ins.id) {
                    <ng-container *ngTemplateOutlet="insightCard; context: { $implicit: ins }"></ng-container>
                  }
                </div>
              </div>

              <div class="insights-section mt-1">
                <h2 class="serif section-subhead"><i class="pi pi-eye-slash"></i> Blind Spots &amp; Gaps</h2>
                <div class="cards-grid">
                  @for (ins of review()!.blindSpots; track ins.id) {
                    <ng-container *ngTemplateOutlet="insightCard; context: { $implicit: ins }"></ng-container>
                  }
                </div>
              </div>
            </section>
          }

          <!-- Reusable Insight Card Template -->
          <ng-template #insightCard let-ins>
            <article class="warm-card insight-card">
              <div class="insight-head">
                <span class="badge"
                  [class.badge-strong]="ins.evidenceStrength === 'STRONG'"
                  [class.badge-moderate]="ins.evidenceStrength === 'MODERATE'"
                  [class.badge-thin]="ins.evidenceStrength === 'THIN'">
                  {{ ins.evidenceStrength }} · {{ ins.confidenceScore }}%
                </span>
                @if (ins.reshapedByUser) {
                  <span class="badge badge-reshaped"><i class="pi pi-pencil"></i> Reshaped by you</span>
                }
              </div>

              <h3 class="serif insight-title">{{ ins.title }}</h3>
              <p class="insight-claim">{{ ins.claim }}</p>
              <p class="insight-why"><strong>Why it matters:</strong> {{ ins.whyItMatters }}</p>

              @if (ins.thinEvidenceNote) {
                <div class="thin-callout">
                  <i class="pi pi-info-circle"></i> {{ ins.thinEvidenceNote }}
                </div>
              }

              <div class="insight-foot">
                <div class="chip-row">
                  @for (id of ins.evidenceIds; track id) {
                    <button type="button" class="evidence-chip" (click)="inspectEvidence(id)">{{ id }}</button>
                  }
                  @if (!ins.evidenceIds.length) {
                    <span class="muted small">No direct record cited</span>
                  }
                </div>
                <button type="button" class="challenge-toggle" (click)="startChallenge(ins)">
                  <i class="pi pi-comments"></i> Challenge
                </button>
              </div>

              @if (challengingId() === ins.id) {
                <div class="challenge-box fade-in">
                  <textarea
                    rows="3"
                    [(ngModel)]="challengeDraft"
                    placeholder="Push back or add context (e.g., 'April was stressful because I moved houses, not work burnout')…"></textarea>
                  <div class="challenge-actions">
                    <button type="button" class="link-btn" (click)="challengingId.set(null)">Cancel</button>
                    <button type="button" class="btn-primary btn btn-sm" [disabled]="!challengeDraft.trim() || challenging()" (click)="submitChallenge(ins)">
                      {{ challenging() ? 'Reshaping…' : 'Reshape Conclusion' }}
                    </button>
                  </div>
                </div>
              }
            </article>
          </ng-template>

          <!-- TAB 3: ASK & PLAN -->
          @if (activeTab() === 'ask' && review()) {
            <section class="fade-in">
              <div class="warm-card">
                <h1 class="serif card-title-lg">Ask Anything About Your Year</h1>
                <p class="muted small">Every answer cites exact vault records and plainly admits when evidence is thin or missing.</p>

                <div class="quick-prompts">
                  @for (q of quickQuestions; track q) {
                    <button type="button" class="prompt-chip" (click)="askPreset(q)">{{ q }}</button>
                  }
                </div>

                <div class="ask-bar">
                  <input
                    type="text"
                    [(ngModel)]="questionInput"
                    (keyup.enter)="submitQuestion()"
                    placeholder="e.g., Which months drained me most, and why?" />
                  <button type="button" class="btn-primary btn" [disabled]="!questionInput.trim() || asking()" (click)="submitQuestion()">
                    <i class="pi" [class.pi-spin]="asking()" [class.pi-spinner]="asking()" [class.pi-send]="!asking()"></i>
                    Ask
                  </button>
                </div>

                @if (askHistory().length) {
                  <div class="qa-list">
                    @for (qa of askHistory(); track $index) {
                      <div class="qa-card">
                        <div class="qa-q"><i class="pi pi-question-circle"></i> {{ qa.question }}</div>
                        <div class="qa-a" [innerHTML]="formatRichText(qa.answer)"></div>
                        @if (qa.thinEvidenceAdmission) {
                          <div class="thin-callout"><i class="pi pi-info-circle"></i> {{ qa.thinEvidenceAdmission }}</div>
                        }
                        <div class="qa-foot">
                          <div class="chip-row">
                            @for (id of qa.citedEvidenceIds; track id) {
                              <button type="button" class="evidence-chip" (click)="inspectEvidence(id)">{{ id }}</button>
                            }
                          </div>
                          <span class="muted small">{{ qa.tierUsed }}</span>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>

              <!-- Year-Ahead Plan -->
              <div class="warm-card mt-1">
                <h2 class="serif">Realistic Plan for the Year Ahead</h2>
                <p class="muted">{{ review()!.yearAheadPlan.headline }}</p>

                <div class="ksa-grid">
                  <div class="ksa-col keep">
                    <h3><i class="pi pi-check-circle"></i> Keep</h3>
                    <ul>@for (item of review()!.yearAheadPlan.keepList; track $index) { <li>{{ item }}</li> }</ul>
                  </div>
                  <div class="ksa-col stop">
                    <h3><i class="pi pi-ban"></i> Stop</h3>
                    <ul>@for (item of review()!.yearAheadPlan.stopList; track $index) { <li>{{ item }}</li> }</ul>
                  </div>
                  <div class="ksa-col adjust">
                    <h3><i class="pi pi-sliders-h"></i> Adjust</h3>
                    <ul>@for (item of review()!.yearAheadPlan.adjustList; track $index) { <li>{{ item }}</li> }</ul>
                  </div>
                </div>

                <div class="roadmap-grid">
                  @for (act of review()!.yearAheadPlan.quarterlyRoadmap; track act.id) {
                    <div class="roadmap-card">
                      <div class="rm-top">
                        <span class="rm-q">{{ act.horizon }}</span>
                        <span class="badge badge-moderate">{{ act.actionType }} · {{ act.effortLevel }} Effort</span>
                      </div>
                      <h4>{{ act.title }}</h4>
                      <p>{{ act.description }}</p>
                      <div class="rm-metric"><i class="pi pi-flag"></i> {{ act.successMetric }}</div>
                    </div>
                  }
                </div>
              </div>
            </section>
          }

          <!-- TAB 4: PRIVACY-SAFE SHAREABLE STORY -->
          @if (activeTab() === 'story' && review()) {
            <section class="fade-in">
              <div class="warm-card">
                <div class="section-head" style="margin-bottom:0.85rem">
                  <div>
                    <h1 class="serif card-title-lg" style="margin-bottom:0.2rem">Shareable Year-in-Review Story</h1>
                    <p class="muted small">
                      Private items ({{ privateCount() }} locked) are stripped on the server <em>before</em> story generation and verified clean.
                    </p>
                  </div>
                  <div class="tone-row">
                    <select [(ngModel)]="storyTone" class="tone-select" aria-label="Story tone">
                      <option value="PERSONAL">Personal Tone</option>
                      <option value="TEAM">Team Tone</option>
                      <option value="PUBLIC">Public / LinkedIn</option>
                    </select>
                    <button type="button" class="btn-primary btn" [disabled]="generatingStory()" (click)="buildStory()">
                      <i class="pi" [class.pi-spin]="generatingStory()" [class.pi-spinner]="generatingStory()" [class.pi-shield]="!generatingStory()"></i>
                      {{ generatingStory() ? 'Auditing…' : 'Generate Story' }}
                    </button>
                  </div>
                </div>

                @if (story()) {
                  <div class="audit-banner" [class.clean]="story()!.privacyAuditPassed" [class.warn]="!story()!.privacyAuditPassed">
                    <i class="pi" [class.pi-verified]="story()!.privacyAuditPassed" [class.pi-exclamation-triangle]="!story()!.privacyAuditPassed"></i>
                    <div>
                      <strong>Privacy Audit {{ story()!.privacyAuditPassed ? 'Passed' : 'Needs Review' }}</strong>
                      <span> — {{ story()!.privacyAuditMessage }}</span>
                    </div>
                  </div>

                  <div class="story-paper">
                    <div class="story-text" [innerHTML]="formatRichText(story()!.storyMarkdown)"></div>
                  </div>
                  <app-voice-brief [briefText]="story()!.storyMarkdown" />

                  <div class="story-actions">
                    <button type="button" class="btn-secondary btn" (click)="copyStory()">
                      <i class="pi pi-copy"></i> Copy Shareable Text
                    </button>
                    <button type="button" class="btn-primary btn" (click)="exportPdf()">
                      <i class="pi pi-file-pdf"></i> Export PDF
                    </button>
                  </div>
                }
              </div>
            </section>
          }
        </main>

        <!-- Creator Footer (Warm-Earth Light / Dark Theme) -->
        <footer class="yl-footer">
          <div class="yl-footer-inner">
            <div class="yl-footer-grid">
              <div class="yl-creator-col">
                <div class="yl-creator-row">
                  <div class="yl-avatar" aria-hidden="true">AK</div>
                  <div>
                    <strong>Ankit Kumar</strong>
                    <span>Creator &amp; Developer · YearLens</span>
                  </div>
                </div>
                <p class="yl-creator-bio">
                  Honest, evidence-grounded year-in-review reflection assistant with 3-tier AI, hard server-side privacy filtering, and 12-language natural voice briefs.
                </p>
              </div>

              <div class="yl-footer-col">
                <h4>Explore YearLens</h4>
                <ul class="yl-footer-links">
                  <li><button type="button" (click)="switchTab('vault')">Evidence Vault</button></li>
                  <li><button type="button" [disabled]="!review()" (click)="switchTab('review')">Honest Review</button></li>
                  <li><button type="button" [disabled]="!review()" (click)="switchTab('ask')">Ask &amp; Year-Ahead Plan</button></li>
                  <li><button type="button" [disabled]="!review()" (click)="openStoryTab()">Privacy-Safe Story</button></li>
                  <li><button type="button" (click)="openFeedback('feedback')">Report Issue / Feedback</button></li>
                </ul>
              </div>

              <div class="yl-footer-col">
                <h4>Connect with me</h4>
                <ul class="yl-social-list">
                  <li>
                    <a href="https://www.linkedin.com/in/ankitkumar341/" target="_blank" rel="noopener noreferrer">
                      <span class="yl-soc-box">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z"/>
                        </svg>
                      </span>
                      <span>LinkedIn</span>
                    </a>
                  </li>
                  <li>
                    <a href="https://www.instagram.com/ankit_korba" target="_blank" rel="noopener noreferrer">
                      <span class="yl-soc-box">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                          <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3Z"/>
                        </svg>
                      </span>
                      <span>Instagram</span>
                    </a>
                  </li>
                  <li>
                    <a href="https://github.com/Ankitkumar341" target="_blank" rel="noopener noreferrer">
                      <span class="yl-soc-box">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
                          <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33c.85 0 1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z"/>
                        </svg>
                      </span>
                      <span>GitHub</span>
                    </a>
                  </li>
                  <li>
                    <a href="https://x.com" target="_blank" rel="noopener noreferrer" aria-label="Twitter / X">
                      <span class="yl-soc-box">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                        </svg>
                      </span>
                      <span>Twitter / X</span>
                    </a>
                  </li>
                </ul>
              </div>
            </div>

            <div class="yl-footer-bottom">
              <span>&copy; 2026 YearLens · Built by Ankit Kumar</span>
              <span>No fluff, just evidence · Reflect honestly. Plan realistically.</span>
            </div>
          </div>
        </footer>

        <!-- Evidence Inspector Modal -->
        @if (inspectedEvidence()) {
          <div class="overlay" (click)="inspectedEvidence.set(null)">
            <div class="ev-modal fade-in" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
              <div class="ev-modal-head">
                <span class="evidence-chip">{{ inspectedEvidence()!.id }}</span>
                <strong>{{ inspectedEvidence()!.dateLabel }} · {{ inspectedEvidence()!.sourceName }}</strong>
                <button type="button" class="banner-close" (click)="inspectedEvidence.set(null)" aria-label="Close"><i class="pi pi-times"></i></button>
              </div>
              <p class="ev-modal-content">{{ inspectedEvidence()!.content }}</p>
              <div class="ev-modal-foot">
                <span class="badge" [class.badge-private]="inspectedEvidence()!.privateItem" [class.badge-moderate]="!inspectedEvidence()!.privateItem">
                  {{ inspectedEvidence()!.privateItem ? 'Private (Excluded from Story)' : 'Public / Shareable' }}
                </span>
                <button type="button" class="link-btn" (click)="togglePrivacy(inspectedEvidence()!)">
                  {{ inspectedEvidence()!.privateItem ? 'Unmark private' : 'Mark private' }}
                </button>
              </div>
            </div>
          </div>
        }

        <!-- Community & Feedback Module -->
        <app-feedback-dialog
          [visible]="feedbackVisible()"
          [mode]="feedbackMode()"
          [user]="auth.user()"
          (closed)="feedbackVisible.set(false)" />
      </div>
    }
  `,
  styles: [`
    .app-shell {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      position: sticky; top: 0; z-index: 50;
      background: var(--bg-topbar);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border-warm);
    }
    .topbar-inner {
      max-width: 1180px; margin: 0 auto; padding: 0.72rem 1.25rem;
      display: flex; align-items: center; justify-content: space-between; gap: 0.9rem; flex-wrap: nowrap;
    }
    .brand { display: flex; align-items: center; gap: 0.65rem; flex-shrink: 0; }
    .brand-mark {
      width: 36px; height: 36px; border-radius: 50%;
      background: linear-gradient(135deg, #c66a45, #a94f2e); color: #fff;
      display: grid; place-items: center; font-size: 1.05rem;
      box-shadow: 0 2px 8px rgba(184, 92, 56, 0.25);
    }
    .brand-name { font-size: 1.18rem; font-weight: 700; line-height: 1.1; color: var(--ink-primary); }
    .brand-tag { font-size: 0.71rem; color: var(--ink-muted); }

    /* Pill Stepper matching editorial mockup */
    .tab-nav {
      display: inline-flex; align-items: center; gap: 0.2rem;
      background: var(--bg-surface); border: 1px solid var(--border-warm);
      padding: 0.24rem; border-radius: 999px;
      max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none;
    }
    .tab-nav::-webkit-scrollbar { display: none; }
    .tab-nav button {
      border: none; background: transparent; color: var(--ink-secondary);
      padding: 0.44rem 0.85rem; border-radius: 999px; font-weight: 600; font-size: 0.81rem;
      display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer; white-space: nowrap;
      font-family: var(--font-sans); transition: all 0.16s ease;
    }
    .tab-nav button:hover:not(:disabled):not(.active) { background: var(--bg-subtle); color: var(--ink-primary); }
    .tab-nav button.active { background: var(--accent-terra); color: #fff; box-shadow: 0 2px 6px rgba(184, 92, 56, 0.25); }
    .tab-nav button:disabled { opacity: 0.45; cursor: not-allowed; }
    .nav-count {
      background: rgba(255,255,255,0.28); color: inherit; font-size: 0.68rem;
      padding: 0.06rem 0.42rem; border-radius: 999px;
    }
    .tab-nav button:not(.active) .nav-count { background: var(--bg-terra-soft); color: var(--accent-terra); }

    .header-actions { display: flex; align-items: center; gap: 0.5rem; flex-shrink: 0; }
    .hdr-link {
      background: var(--bg-surface); border: 1px solid var(--border-warm); color: var(--ink-secondary);
      padding: 0.48rem 0.72rem; border-radius: 999px; font-size: 0.78rem; font-weight: 600;
      display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer; font-family: var(--font-sans);
    }
    .hdr-link:hover { background: var(--bg-subtle); color: var(--ink-primary); }
    .user-pill {
      background: var(--bg-surface); border: 1px solid var(--border-warm); color: var(--ink-primary);
      padding: 0.32rem 0.75rem 0.32rem 0.55rem; border-radius: 999px; font-size: 0.78rem;
      display: inline-flex; align-items: center; gap: 0.5rem; cursor: pointer; font-family: var(--font-sans);
    }
    .user-pill:hover { background: var(--bg-subtle); border-color: var(--border-strong); }
    .user-meta { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.15; }
    .user-name { font-weight: 600; font-size: 0.78rem; }
    .user-sub { font-size: 0.66rem; color: var(--ink-muted); }

    .container { max-width: 1120px; width: 100%; margin: 0 auto; padding: 1.5rem 1.25rem 2.5rem; }

    /* Hero Section */
    .vault-hero { text-align: center; padding: 1.4rem 0 1.65rem; max-width: 680px; margin: 0 auto; }
    .hero-title { font-size: 2.35rem; line-height: 1.14; font-weight: 700; color: var(--ink-primary); margin-bottom: 0.75rem; }
    .hero-sub { font-size: 1rem; color: var(--ink-secondary); margin: 0 0 1.35rem; line-height: 1.55; }
    .hero-sub code { background: var(--bg-subtle); padding: 0.08rem 0.35rem; border-radius: 5px; font-size: 0.88em; }
    .hero-ctas { display: flex; justify-content: center; gap: 0.75rem; flex-wrap: wrap; }
    .btn-hero { padding: 0.72rem 1.35rem; font-size: 0.92rem; border-radius: 10px; font-weight: 600; }
    .btn-outline {
      background: var(--bg-surface); border: 1.5px solid var(--accent-terra);
      color: var(--accent-terra); cursor: pointer; display: inline-flex; align-items: center; gap: 0.45rem;
    }
    .btn-outline:hover { background: var(--bg-terra-soft); }
    .hero-trust { font-size: 0.78rem; color: var(--ink-muted); margin: 0.85rem 0 0; display: inline-flex; align-items: center; gap: 0.35rem; }

    /* 3-Step Strip */
    .steps-strip { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.85rem; margin-bottom: 1.15rem; }
    .step-card {
      background: var(--bg-surface); border: 1px solid var(--border-warm);
      border-radius: var(--radius-md); padding: 0.9rem 1rem;
      display: flex; align-items: flex-start; gap: 0.75rem; box-shadow: var(--shadow-card);
    }
    .step-icon {
      width: 34px; height: 34px; border-radius: 9px; flex-shrink: 0;
      background: var(--bg-terra-soft); color: var(--accent-terra);
      display: grid; place-items: center; font-size: 0.95rem;
    }
    .step-card strong { display: block; font-size: 0.86rem; color: var(--ink-primary); margin-bottom: 0.15rem; }
    .step-card p { margin: 0; font-size: 0.78rem; color: var(--ink-muted); line-height: 1.4; }

    /* Dropzone */
    .vault-grid { display: grid; grid-template-columns: 1.12fr 1fr; gap: 1rem; }
    .card-title { font-size: 1.18rem; margin-bottom: 0.85rem; }
    .card-title-lg { font-size: 1.55rem; margin-bottom: 0.25rem; }
    .dropzone {
      border: 1.5px dashed var(--border-strong); background: var(--bg-subtle);
      border-radius: var(--radius-md); padding: 1.15rem 0.95rem; text-align: center;
      margin-bottom: 0.8rem; transition: all 0.15s ease;
    }
    .dropzone.drag-over { border-color: var(--accent-terra); background: var(--bg-terra-soft); }
    .drop-icon { font-size: 1.35rem; color: var(--ink-muted); margin-bottom: 0.35rem; }
    .drop-title { margin: 0 0 0.65rem; font-size: 0.86rem; color: var(--ink-secondary); }
    .browse-link { color: var(--accent-terra); font-weight: 700; text-decoration: underline; cursor: pointer; }
    .format-pills { display: flex; justify-content: center; gap: 0.35rem; flex-wrap: wrap; }
    .fmt-pill {
      background: var(--bg-surface); border: 1px solid var(--border-warm);
      color: var(--ink-secondary); padding: 0.28rem 0.62rem; border-radius: 7px;
      font-size: 0.74rem; font-weight: 600; cursor: pointer;
      display: inline-flex; align-items: center; gap: 0.3rem; font-family: var(--font-sans);
    }
    .fmt-pill.active { background: var(--bg-terra-soft); border-color: var(--accent-terra); color: var(--accent-terra); }
    .paste-box { resize: vertical; margin-bottom: 0.65rem; }
    .import-actions { display: flex; gap: 0.6rem; align-items: center; }
    .label-inline { flex: 1; font-size: 0.83rem; padding: 0.5rem 0.68rem; }

    /* Context Card */
    .field-row-asym { display: grid; grid-template-columns: 1.8fr 1fr; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; margin-bottom: 0.8rem; font-size: 0.8rem; font-weight: 600; color: var(--ink-secondary); }
    input, select, textarea {
      width: 100%; padding: 0.58rem 0.72rem; border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm); font-family: var(--font-sans); font-size: 0.88rem;
      background: var(--bg-surface); color: var(--ink-primary);
    }
    input:focus, select:focus, textarea:focus {
      outline: none; border-color: var(--accent-terra);
      box-shadow: 0 0 0 3px rgba(184, 92, 56, 0.14);
    }
    .tier-strip {
      display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;
      margin-top: 0.45rem; padding: 0.62rem 0.8rem; background: var(--bg-subtle);
      border-radius: var(--radius-sm); font-size: 0.78rem; color: var(--ink-secondary); font-weight: 500;
    }
    .tier-ready { background: var(--bg-sage-soft); color: var(--accent-sage); }
    .tier-offline { background: var(--bg-ochre-soft); color: #6b470b; }
    .tier-dot { width: 8px; height: 8px; border-radius: 50%; background: #c2b6a8; flex-shrink: 0; }
    .tier-dot.on { background: var(--accent-sage); }

    /* Bottom Action Bar */
    .bottom-vault-bar {
      margin-top: 1.15rem; padding: 0.9rem 1.1rem;
      background: var(--bg-surface); border: 1px solid var(--border-warm);
      border-radius: var(--radius-md); box-shadow: var(--shadow-card);
      display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap;
    }
    .bar-left { display: flex; flex-direction: column; gap: 0.35rem; }
    .bar-label { font-size: 0.74rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-muted); }
    .sample-pills { display: flex; gap: 0.45rem; flex-wrap: wrap; }
    .sample-pill {
      background: var(--bg-subtle); border: 1px solid var(--border-warm); color: var(--ink-secondary);
      padding: 0.32rem 0.68rem; border-radius: 7px; font-size: 0.76rem; font-weight: 600;
      cursor: pointer; display: inline-flex; align-items: center; gap: 0.35rem; font-family: var(--font-sans);
    }
    .sample-pill:hover:not(:disabled) { border-color: var(--accent-terra); color: var(--accent-terra); }
    .btn-analyze { padding: 0.72rem 1.35rem; font-size: 0.92rem; border-radius: 10px; }

    /* Shared Buttons / Banners / Cards */
    .banner { display: flex; align-items: center; gap: 0.6rem; padding: 0.75rem 1rem; border-radius: var(--radius-sm); margin-bottom: 1rem; font-size: 0.88rem; }
    .banner-error { background: #f8ecea; color: var(--accent-rust); border: 1px solid #e7b8b3; }
    .banner-ok {
      position: fixed;
      bottom: 1.5rem;
      left: 50%;
      transform: translateX(-50%);
      z-index: 1200;
      box-shadow: var(--shadow-elevated);
      background: var(--bg-sage-soft);
      color: var(--accent-sage);
      border: 1px solid var(--accent-sage);
      margin-bottom: 0;
    }
    .banner-close { margin-left: auto; background: transparent; border: none; cursor: pointer; color: inherit; }
    .section-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.1rem; }
    .muted { color: var(--ink-secondary); margin: 0; }
    .small { font-size: 0.82rem; }
    .btn {
      padding: 0.58rem 1rem; font-size: 0.86rem; font-family: var(--font-sans);
      display: inline-flex; align-items: center; gap: 0.42rem; cursor: pointer;
      border-radius: var(--radius-sm); border: 1px solid transparent; font-weight: 600;
    }
    .btn:disabled { opacity: 0.62; cursor: not-allowed; filter: saturate(0.75); }
    .btn-sm { padding: 0.42rem 0.85rem; font-size: 0.82rem; }
    .mt-1 { margin-top: 1.15rem; }
    .list-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 0.85rem; }
    .link-btn { background: transparent; border: none; color: var(--ink-secondary); font-weight: 600; font-size: 0.82rem; text-decoration: underline; cursor: pointer; }

    /* Evidence List */
    .evidence-list { display: flex; flex-direction: column; gap: 0.5rem; max-height: 420px; overflow-y: auto; }
    .ev-row { display: flex; align-items: flex-start; gap: 0.7rem; padding: 0.7rem 0.85rem; border: 1px solid var(--border-warm); border-radius: var(--radius-sm); background: var(--bg-canvas); }
    .ev-row.ev-private { background: var(--bg-terra-soft); border-color: rgba(217, 119, 87, 0.45); }
    .ev-body { flex: 1; min-width: 0; }
    .ev-meta { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; font-size: 0.76rem; color: var(--ink-muted); margin-bottom: 0.2rem; }
    .ev-text { font-size: 0.88rem; color: var(--ink-primary); }
    .amount { color: var(--accent-terra); font-weight: 700; }
    .lock-btn { background: var(--bg-surface); border: 1px solid var(--border-warm); width: 32px; height: 32px; border-radius: 8px; cursor: pointer; color: var(--ink-muted); flex-shrink: 0; }
    .lock-btn.locked { background: #f8ecea; color: var(--accent-rust); border-color: #e5b7b1; }

    /* Review Tab */
    .hero-summary { border-top: 4px solid var(--accent-terra); }
    .summary-top { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .kpi-strip { display: flex; gap: 1.25rem; align-items: center; }
    .kpi { text-align: right; }
    .kpi-val { display: block; font-size: 1.5rem; font-weight: 700; font-family: var(--font-serif); color: var(--ink-primary); }
    .kpi-lbl { font-size: 0.72rem; color: var(--ink-muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .exec-summary { font-size: 1.02rem; margin: 0.5rem 0; color: var(--ink-primary); }
    .verify-note { font-size: 0.8rem; color: var(--accent-sage); margin: 0; display: flex; align-items: center; gap: 0.4rem; }
    .month-bars { display: grid; grid-template-columns: repeat(12, 1fr); gap: 0.4rem; margin-top: 0.75rem; }
    .bar-col { background: transparent; border: 1px solid transparent; border-radius: 8px; padding: 0.35rem 0.2rem; display: flex; flex-direction: column; align-items: center; gap: 0.25rem; cursor: pointer; }
    .bar-col:hover:not(:disabled) { background: var(--bg-subtle); }
    .bar-col.selected { border-color: var(--accent-terra); background: var(--bg-terra-soft); }
    .bar-col:disabled { cursor: default; opacity: 0.55; }
    .bar-track { width: 100%; max-width: 34px; height: 90px; display: flex; align-items: flex-end; justify-content: center; background: var(--bg-subtle); border-radius: 6px; padding: 3px; }
    .bar-fill { width: 100%; border-radius: 4px; background: #cf9951; transition: height 0.25s ease; }
    .bar-fill.high-drain { background: var(--accent-terra); }
    .bar-fill.low-drain { background: var(--accent-sage); }
    .bar-missing { width: 100%; height: 4px; border: 1px dashed var(--border-strong); border-radius: 2px; }
    .bar-lbl { font-size: 0.72rem; font-weight: 600; color: var(--ink-secondary); }
    .bar-count { font-size: 0.68rem; color: var(--ink-muted); }
    .month-evidence-box { margin-top: 0.85rem; padding: 0.85rem; background: var(--bg-canvas); border: 1px solid var(--border-warm); border-radius: var(--radius-sm); display: flex; flex-direction: column; gap: 0.45rem; font-size: 0.86rem; }
    .mini-ev { display: flex; gap: 0.5rem; align-items: flex-start; }
    .section-subhead { display: flex; align-items: center; gap: 0.5rem; font-size: 1.25rem; margin-bottom: 0.7rem; }
    .cards-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(310px, 1fr)); gap: 0.9rem; }
    .insight-card { display: flex; flex-direction: column; gap: 0.45rem; }
    .insight-head { display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
    .insight-title { font-size: 1.08rem; margin: 0.1rem 0; }
    .insight-claim { font-size: 0.92rem; margin: 0; color: var(--ink-primary); }
    .insight-why { font-size: 0.84rem; margin: 0; color: var(--ink-secondary); }
    .insight-foot { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-top: auto; padding-top: 0.5rem; border-top: 1px solid var(--bg-subtle); flex-wrap: wrap; }
    .chip-row { display: flex; gap: 0.35rem; flex-wrap: wrap; }
    .challenge-toggle { background: transparent; border: 1px solid var(--border-warm); color: var(--ink-secondary); border-radius: 6px; padding: 0.25rem 0.55rem; font-size: 0.76rem; font-weight: 600; cursor: pointer; }
    .challenge-toggle:hover { border-color: var(--accent-terra); color: var(--accent-terra); }
    .challenge-box { margin-top: 0.5rem; padding: 0.65rem; background: var(--bg-subtle); border-radius: var(--radius-sm); }
    .challenge-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.45rem; }

    /* Ask & Plan */
    .quick-prompts { display: flex; gap: 0.45rem; flex-wrap: wrap; margin: 0.75rem 0; }
    .prompt-chip { background: var(--bg-subtle); border: 1px solid var(--border-warm); color: var(--ink-primary); padding: 0.35rem 0.72rem; border-radius: 999px; font-size: 0.8rem; cursor: pointer; font-family: var(--font-sans); }
    .prompt-chip:hover { border-color: var(--accent-terra); color: var(--accent-terra); }
    .ask-bar { display: flex; gap: 0.6rem; margin-bottom: 1rem; }
    .ask-bar input { flex: 1; }
    .qa-list { display: flex; flex-direction: column; gap: 0.75rem; }
    .qa-card { padding: 0.9rem 1rem; border: 1px solid var(--border-warm); border-radius: var(--radius-sm); background: var(--bg-canvas); }
    .qa-q { font-weight: 700; margin-bottom: 0.35rem; color: var(--ink-primary); }
    .qa-a { font-size: 0.9rem; color: var(--ink-secondary); }
    .qa-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 0.6rem; flex-wrap: wrap; gap: 0.4rem; }
    .ksa-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.85rem; margin: 1rem 0; }
    .ksa-col { padding: 0.85rem; border-radius: var(--radius-sm); border: 1px solid var(--border-warm); background: var(--bg-canvas); font-size: 0.86rem; }
    .ksa-col h3 { margin: 0 0 0.45rem; font-size: 0.95rem; display: flex; align-items: center; gap: 0.35rem; font-family: var(--font-sans); }
    .ksa-col.keep h3 { color: var(--accent-sage); }
    .ksa-col.stop h3 { color: var(--accent-rust); }
    .ksa-col.adjust h3 { color: var(--accent-ochre); }
    .ksa-col ul { margin: 0; padding-left: 1.15rem; color: var(--ink-secondary); }
    .roadmap-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.8rem; }
    .roadmap-card { padding: 0.9rem; border: 1px solid var(--border-warm); border-radius: var(--radius-sm); background: var(--bg-surface); }
    .rm-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.4rem; }
    .rm-q { font-weight: 800; color: var(--accent-terra); font-family: var(--font-serif); }
    .roadmap-card h4 { margin: 0 0 0.3rem; font-size: 0.96rem; }
    .roadmap-card p { margin: 0 0 0.45rem; font-size: 0.84rem; color: var(--ink-secondary); }
    .rm-metric { font-size: 0.78rem; color: var(--accent-sage); font-weight: 600; }

    /* Story */
    .tone-row { display: flex; gap: 0.55rem; align-items: center; flex-wrap: wrap; }
    .tone-select { width: auto; min-width: 155px; }
    .audit-banner { display: flex; align-items: center; gap: 0.55rem; padding: 0.7rem 0.95rem; border-radius: var(--radius-sm); margin-bottom: 0.9rem; font-size: 0.86rem; }
    .audit-banner.clean { background: var(--bg-sage-soft); color: var(--accent-sage); border: 1px solid #b9d5c8; }
    .audit-banner.warn { background: var(--bg-ochre-soft); color: #6b470b; border: 1px solid #ecd5a7; }
    .story-paper { background: var(--bg-surface); border: 1px solid var(--border-warm); border-radius: var(--radius-md); padding: 1.5rem; margin-bottom: 1rem; }
    .story-text { font-family: var(--font-sans); font-size: 0.94rem; line-height: 1.68; margin: 0; color: var(--ink-primary); }
    .story-text :first-child { margin-top: 0; }
    .story-text h3, .story-text h4 { font-family: var(--font-serif); margin: 1rem 0 0.4rem; color: var(--ink-primary); }
    .story-text p { margin: 0.45rem 0; }
    .story-text ul { margin: 0.35rem 0 0.6rem; padding-left: 1.25rem; }
    .story-actions { display: flex; gap: 0.65rem; flex-wrap: wrap; }

    /* Evidence Inspector */
    .overlay { position: fixed; inset: 0; background: rgba(38, 33, 29, 0.42); display: flex; align-items: center; justify-content: center; padding: 1rem; z-index: 900; }
    .ev-modal { background: var(--bg-surface); border: 1px solid var(--border-warm); border-radius: var(--radius-md); max-width: 520px; width: 100%; padding: 1.25rem; box-shadow: var(--shadow-elevated); }
    .ev-modal-head { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.7rem; font-size: 0.86rem; }
    .ev-modal-content { margin: 0 0 1rem; font-size: 0.94rem; line-height: 1.6; }
    .ev-modal-foot { display: flex; justify-content: space-between; align-items: center; }

    /* Footer */
    .yl-footer {
      margin-top: auto;
      border-top: 1px solid var(--border-warm);
      background: var(--bg-surface);
    }
    .yl-footer-inner {
      max-width: 1120px;
      margin: 0 auto;
      padding: 2rem 1.25rem 1.25rem;
    }
    .yl-footer-grid {
      display: grid;
      grid-template-columns: 1.5fr 1fr 1fr;
      gap: 2rem;
      padding-bottom: 1.5rem;
      border-bottom: 1px solid var(--border-warm);
    }
    .yl-creator-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 0.65rem;
    }
    .yl-avatar {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: linear-gradient(135deg, var(--accent-terra), var(--accent-sage));
      color: #fff;
      display: grid;
      place-items: center;
      font-weight: 700;
      font-family: var(--font-serif);
      font-size: 1rem;
      flex-shrink: 0;
    }
    .yl-creator-row strong { display: block; font-size: 0.98rem; color: var(--ink-primary); }
    .yl-creator-row span { display: block; font-size: 0.78rem; color: var(--ink-muted); }
    .yl-creator-bio { margin: 0; font-size: 0.84rem; color: var(--ink-secondary); max-width: 360px; line-height: 1.55; }
    .yl-footer-col h4 { margin: 0 0 0.75rem; font-size: 0.86rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink-primary); }
    .yl-footer-links, .yl-social-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.45rem; }
    .yl-footer-links button {
      background: transparent; border: none; padding: 0; font-family: var(--font-sans);
      font-size: 0.85rem; color: var(--ink-secondary); cursor: pointer; text-align: left;
    }
    .yl-footer-links button:hover:not(:disabled) { color: var(--accent-terra); }
    .yl-footer-links button:disabled { opacity: 0.45; cursor: not-allowed; }
    .yl-social-list a {
      display: inline-flex; align-items: center; gap: 0.55rem; text-decoration: none;
      color: var(--ink-secondary); font-size: 0.85rem; font-weight: 500;
    }
    .yl-social-list a:hover { color: var(--accent-terra); }
    .yl-soc-box {
      width: 28px; height: 28px; border-radius: 7px;
      background: var(--bg-subtle); border: 1px solid var(--border-warm);
      color: var(--accent-terra); display: grid; place-items: center;
    }
    .yl-footer-bottom {
      padding-top: 1rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
      font-size: 0.78rem;
      color: var(--ink-muted);
    }

    @media (max-width: 980px) {
      .topbar-inner { flex-wrap: wrap; }
      .vault-grid, .steps-strip, .ksa-grid, .yl-footer-grid { grid-template-columns: 1fr; }
      .month-bars { grid-template-columns: repeat(6, 1fr); }
    }
    @media (max-width: 600px) {
      .hero-title { font-size: 1.7rem; }
      .field-row-asym, .import-actions, .ask-bar { flex-direction: column; grid-template-columns: 1fr; }
      .hide-sm { display: none; }
      .tab-nav { width: 100%; order: 3; }
      .bottom-vault-bar { flex-direction: column; align-items: stretch; }
      .btn-analyze { justify-content: center; }
    }
  `]
})
export class AppComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly theme = inject(ThemeService);
  readonly i18n = inject(I18nService);
  private readonly api = inject(ReviewApiService);
  private readonly pdf = inject(PdfExportService);
  readonly Math = Math;

  readonly activeTab = signal<WorkspaceTab>('vault');
  readonly tierStatus = signal<TierStatus | null>(null);
  readonly tierLoading = signal<boolean>(true);
  readonly evidence = signal<EvidenceItem[]>([]);
  readonly review = signal<YearReviewResponse | null>(null);
  readonly story = signal<StoryResponse | null>(null);
  readonly askHistory = signal<AskResponse[]>([]);
  readonly isDragging = signal<boolean>(false);

  readonly parsing = signal<boolean>(false);
  readonly analyzing = signal<boolean>(false);
  readonly asking = signal<boolean>(false);
  readonly challenging = signal<boolean>(false);
  readonly generatingStory = signal<boolean>(false);

  readonly globalError = signal<string>('');
  readonly toastMessage = signal<string>('');

  readonly selectedMonthFilter = signal<string | null>(null);
  readonly inspectedEvidence = signal<EvidenceItem | null>(null);
  readonly challengingId = signal<string | null>(null);

  readonly feedbackVisible = signal<boolean>(false);
  readonly feedbackMode = signal<'issue' | 'feedback'>('feedback');

  rawInput = '';
  sourceName = 'My Notes';
  sourceType: SourceType = 'MIXED';
  reviewTitle = '2026 Year in Review';
  reviewScope = 'Personal';
  userGoals = '';
  privateKeywordsInput = '';
  questionInput = '';
  challengeDraft = '';
  storyTone: 'PERSONAL' | 'TEAM' | 'PUBLIC' = 'PERSONAL';

  readonly formatOptions: { label: string; value: SourceType; icon: string }[] = [
    { label: 'Auto-detect', value: 'MIXED', icon: 'pi-bolt' },
    { label: 'Journal', value: 'JOURNAL', icon: 'pi-book' },
    { label: 'Calendar', value: 'CALENDAR', icon: 'pi-calendar' },
    { label: 'Expense', value: 'EXPENSE_CSV', icon: 'pi-wallet' }
  ];

  readonly quickQuestions = [
    'Which months drained me most, and why?',
    'What was my most energizing period?',
    'Where did my goals not match my logs?'
  ];

  readonly privateCount = computed(() => this.evidence().filter(e => e.privateItem).length);
  readonly reviewBriefText = computed(() => {
    const rev = this.review();
    if (!rev) return '';
    const topPat = rev.patterns[0] ? `Key pattern: ${rev.patterns[0].title}. ${rev.patterns[0].claim}` : '';
    const topTurn = rev.turningPoints[0] ? `Turning point: ${rev.turningPoints[0].title}. ${rev.turningPoints[0].claim}` : '';
    const topBlind = rev.blindSpots[0] ? `Blind spot: ${rev.blindSpots[0].title}. ${rev.blindSpots[0].claim}` : '';
    return [rev.executiveSummary, topPat, topTurn, topBlind].filter(Boolean).join(' ');
  });
  readonly filteredMonthEvidence = computed(() => {
    const m = this.selectedMonthFilter();
    const rev = this.review();
    if (!m || !rev) return [];
    return rev.evidence.filter(e => e.month === m);
  });

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.inspectedEvidence()) {
      this.inspectedEvidence.set(null);
    } else if (this.challengingId()) {
      this.challengingId.set(null);
    }
  }

  ngOnInit(): void {
    this.api.getAiStatus().subscribe({
      next: (s) => {
        this.tierStatus.set(s);
        this.tierLoading.set(false);
      },
      error: () => {
        this.tierLoading.set(false);
      }
    });
  }

  switchTab(tab: WorkspaceTab): void {
    this.activeTab.set(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  scrollToPaste(): void {
    if (typeof document !== 'undefined') {
      const el = document.querySelector('.paste-box') as HTMLTextAreaElement | null;
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
    }
  }

  formatRichText(raw: string): string {
    if (!raw) return '';
    const esc = raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const lines = esc.split(/\r?\n/);
    const out: string[] = [];
    let inList = false;
    const inline = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    for (const line of lines) {
      const t = line.trim();
      if (!t) {
        if (inList) { out.push('</ul>'); inList = false; }
        continue;
      }
      if (t.startsWith('#### ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h4>${inline(t.slice(5))}</h4>`);
      } else if (t.startsWith('### ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h4>${inline(t.slice(4))}</h4>`);
      } else if (t.startsWith('## ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h4>${inline(t.slice(3))}</h4>`);
      } else if (t.startsWith('# ')) {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<h3>${inline(t.slice(2))}</h3>`);
      } else if (t.startsWith('- ')) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push(`<li>${inline(t.slice(2))}</li>`);
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(`<p>${inline(t)}</p>`);
      }
    }
    if (inList) out.push('</ul>');
    return out.join('');
  }

  openFeedback(mode: 'issue' | 'feedback'): void {
    this.feedbackMode.set(mode);
    this.feedbackVisible.set(true);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragging.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.readUploadedFile(file);
    }
  }

  onFileUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.readUploadedFile(file);
    input.value = '';
  }

  private readUploadedFile(file: File): void {
    this.sourceName = file.name;
    const reader = new FileReader();
    reader.onload = () => {
      this.rawInput = String(reader.result || '');
      if (file.name.endsWith('.ics')) this.sourceType = 'CALENDAR';
      else if (file.name.endsWith('.csv')) this.sourceType = 'EXPENSE_CSV';
      else this.sourceType = 'MIXED';
      this.notify(`Loaded "${file.name}" — click "Add to Vault" to index it.`);
    };
    reader.readAsText(file);
  }

  async parseInput(): Promise<void> {
    if (!this.rawInput.trim()) return;
    this.globalError.set('');
    this.parsing.set(true);
    try {
      const startIndex = this.evidence().length + 1;
      const resp = await firstValueFrom(
        this.api.parseContent(this.rawInput, this.sourceName, this.sourceType, startIndex)
      );
      this.evidence.update(curr => [...curr, ...resp.items]);
      this.rawInput = '';
      this.notify(`Added ${resp.totalEntries} indexed evidence item(s) across ${resp.monthsCovered} month(s).`);
    } catch {
      this.setError('Failed to parse content. Please verify the backend API is connected.');
    } finally {
      this.parsing.set(false);
    }
  }

  togglePrivacy(item: EvidenceItem): void {
    this.evidence.update(list =>
      list.map(e => e.id === item.id ? { ...e, privateItem: !e.privateItem } : e)
    );
    const rev = this.review();
    if (rev) {
      const updatedEvidence = rev.evidence.map(e => e.id === item.id ? { ...e, privateItem: !e.privateItem } : e);
      this.review.set({
        ...rev,
        evidence: updatedEvidence,
        privateCount: updatedEvidence.filter(e => e.privateItem).length
      });
    }
    if (this.inspectedEvidence()?.id === item.id) {
      this.inspectedEvidence.set({ ...item, privateItem: !item.privateItem });
    }
  }

  clearVault(): void {
    this.evidence.set([]);
    this.review.set(null);
    this.story.set(null);
    this.askHistory.set([]);
    this.selectedMonthFilter.set(null);
  }

  async runAnalysis(): Promise<void> {
    if (!this.evidence().length) return;
    this.globalError.set('');
    this.analyzing.set(true);
    try {
      const keywords = this.parseKeywords();
      const resp = await firstValueFrom(this.api.analyze({
        title: this.reviewTitle,
        scope: this.reviewScope,
        evidence: this.evidence(),
        privateKeywords: keywords,
        userGoals: this.userGoals
      }));
      this.review.set(resp);
      this.story.set(null);
      this.askHistory.set([]);
      this.switchTab('review');
      this.notify(`Analysis complete using ${resp.tierUsed}.`);
    } catch {
      this.setError('Analysis failed. Please verify the backend API is reachable.');
    } finally {
      this.analyzing.set(false);
    }
  }

  selectMonth(m: MonthlyMetric): void {
    if (m.entryCount === 0) return;
    this.selectedMonthFilter.update(curr => curr === m.monthLabel ? null : m.monthLabel);
  }

  inspectEvidence(id: string): void {
    const rev = this.review();
    const found = rev?.evidence.find(e => e.id === id) || this.evidence().find(e => e.id === id);
    if (found) this.inspectedEvidence.set(found);
  }

  startChallenge(ins: Insight): void {
    this.challengingId.set(this.challengingId() === ins.id ? null : ins.id);
    this.challengeDraft = '';
  }

  async submitChallenge(ins: Insight): Promise<void> {
    const rev = this.review();
    if (!rev || !this.challengeDraft.trim()) return;
    this.challenging.set(true);
    this.globalError.set('');
    try {
      const resp = await firstValueFrom(this.api.challenge(rev.reviewId, ins.id, this.challengeDraft.trim()));
      const replace = (list: Insight[]) => list.map(i => i.id === ins.id ? resp.updatedInsight : i);
      this.review.set({
        ...rev,
        patterns: replace(rev.patterns),
        turningPoints: replace(rev.turningPoints),
        blindSpots: replace(rev.blindSpots),
        yearAheadPlan: resp.updatedPlan
      });
      this.challengingId.set(null);
      this.challengeDraft = '';
      this.notify(resp.acknowledgment);
    } catch {
      this.setError('Could not reshape insight. Please retry.');
    } finally {
      this.challenging.set(false);
    }
  }

  askPreset(q: string): void {
    this.questionInput = q;
    this.submitQuestion();
  }

  async submitQuestion(): Promise<void> {
    const rev = this.review();
    if (!rev || !this.questionInput.trim()) return;
    const q = this.questionInput.trim();
    this.asking.set(true);
    this.globalError.set('');
    try {
      const resp = await firstValueFrom(this.api.ask(rev.reviewId, q));
      this.askHistory.update(list => [resp, ...list]);
      this.questionInput = '';
    } catch {
      this.setError('Could not answer your question right now. Please retry.');
    } finally {
      this.asking.set(false);
    }
  }

  openStoryTab(): void {
    this.switchTab('story');
    if (!this.story() && this.review()) {
      this.buildStory();
    }
  }

  async buildStory(): Promise<void> {
    const rev = this.review();
    if (!rev) return;
    this.generatingStory.set(true);
    this.globalError.set('');
    try {
      const extraPrivateIds = this.evidence().filter(e => e.privateItem).map(e => e.id);
      const resp = await firstValueFrom(this.api.generateStory({
        reviewId: rev.reviewId,
        tone: this.storyTone,
        extraPrivateIds,
        extraPrivateKeywords: this.parseKeywords()
      }));
      this.story.set(resp);
    } catch {
      this.setError('Could not generate shareable story. Please retry.');
    } finally {
      this.generatingStory.set(false);
    }
  }

  copyStory(): void {
    const s = this.story();
    if (!s) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(s.storyMarkdown)
        .then(() => this.notify('Shareable story copied to clipboard.'))
        .catch(() => {
          this.fallbackCopy(s.storyMarkdown);
          this.notify('Shareable story copied to clipboard.');
        });
    } else {
      this.fallbackCopy(s.storyMarkdown);
      this.notify('Shareable story copied to clipboard.');
    }
  }

  private fallbackCopy(text: string): void {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }

  async exportPdf(): Promise<void> {
    const s = this.story();
    const rev = this.review();
    if (!s || !rev) return;
    await this.pdf.exportStoryPdf(s, rev.yearAheadPlan);
    this.notify('PDF exported successfully.');
  }

  private parseKeywords(): string[] {
    return this.privateKeywordsInput
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
  }

  private setError(msg: string): void {
    this.globalError.set(msg);
    if (msg && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  private notify(msg: string): void {
    this.toastMessage.set(msg);
    setTimeout(() => {
      if (this.toastMessage() === msg) this.toastMessage.set('');
    }, 4000);
  }
}
