import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './services/auth.service';
import { ReviewApiService } from './services/review-api.service';
import { PdfExportService } from './services/pdf-export.service';
import { AuthScreenComponent } from './components/auth-screen.component';
import { FeedbackDialogComponent } from './components/feedback-dialog.component';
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
  imports: [CommonModule, FormsModule, AuthScreenComponent, FeedbackDialogComponent],
  template: `
    @if (!auth.user()) {
      <app-auth-screen />
    } @else {
      <div class="app-shell">
        <header class="topbar">
          <div class="topbar-inner">
            <div class="brand">
              <div class="brand-mark"><i class="pi pi-compass"></i></div>
              <div>
                <div class="brand-name serif">YearLens</div>
                <div class="brand-tag">Honest Year-in-Review Analyst</div>
              </div>
            </div>

            <nav class="tab-nav" aria-label="Workspace sections">
              <button type="button" [class.active]="activeTab() === 'vault'" (click)="switchTab('vault')">
                <i class="pi pi-inbox"></i> <span>1. Evidence</span>
                @if (evidence().length) {
                  <span class="nav-count">{{ evidence().length }}</span>
                }
              </button>
              <button type="button" [class.active]="activeTab() === 'review'" [disabled]="!review()" (click)="switchTab('review')">
                <i class="pi pi-chart-bar"></i> <span>2. Review</span>
              </button>
              <button type="button" [class.active]="activeTab() === 'ask'" [disabled]="!review()" (click)="switchTab('ask')">
                <i class="pi pi-comments"></i> <span>3. Ask &amp; Plan</span>
              </button>
              <button type="button" [class.active]="activeTab() === 'story'" [disabled]="!review()" (click)="openStoryTab()">
                <i class="pi pi-share-alt"></i> <span>4. Story</span>
              </button>
            </nav>

            <div class="header-actions">
              <button type="button" class="hdr-link" (click)="openFeedback('issue')" title="Report an Issue">
                <i class="pi pi-flag"></i> <span class="hide-sm">Report Issue</span>
              </button>
              <button type="button" class="hdr-link" (click)="openFeedback('feedback')" title="Send Feedback">
                <i class="pi pi-envelope"></i> <span class="hide-sm">Feedback</span>
              </button>
              <button type="button" class="user-pill" (click)="auth.logout()" title="Sign out" aria-label="Sign out of YearLens">
                <i class="pi" [class.pi-google]="auth.user()?.accessType === 'Google'" [class.pi-user]="auth.user()?.accessType === 'Guest'"></i>
                <span class="hide-sm">{{ auth.user()?.displayName }}</span>
                <span class="signout-label hide-sm">· Sign out</span>
                <i class="pi pi-sign-out"></i>
              </button>
            </div>
          </div>
        </header>

        <main class="container">
          @if (globalError()) {
            <div class="banner banner-error" role="alert">
              <i class="pi pi-exclamation-triangle"></i>
              <span>{{ globalError() }}</span>
              <button type="button" class="banner-close" (click)="globalError.set('')"><i class="pi pi-times"></i></button>
            </div>
          }

          @if (toastMessage()) {
            <div class="banner banner-ok" role="status">
              <i class="pi pi-check-circle"></i>
              <span>{{ toastMessage() }}</span>
            </div>
          }

          <!-- TAB 1: EVIDENCE VAULT -->
          @if (activeTab() === 'vault') {
            <section class="fade-in">
              <div class="section-head">
                <div>
                  <h1 class="serif">Evidence Vault</h1>
                  <p class="muted">
                    Bring any mix of journal notes, calendar exports (<code>.ics</code>), expense or activity CSVs,
                    project logs, and retros. Mark sensitive items private before generating your shareable story.
                  </p>
                </div>
                <div class="head-cta">
                  <button type="button" class="btn-secondary btn" [disabled]="loadingSample()" (click)="loadSample()">
                    <i class="pi" [class.pi-spin]="loadingSample()" [class.pi-spinner]="loadingSample()" [class.pi-sparkles]="!loadingSample()"></i>
                    Load Sample Year
                  </button>
                  <button type="button" class="btn-primary btn" [disabled]="!evidence().length || analyzing()" (click)="runAnalysis()" [title]="!evidence().length ? 'Add records or load the sample year first' : 'Analyze your year with 3-tier AI'">
                    <i class="pi" [class.pi-spin]="analyzing()" [class.pi-spinner]="analyzing()" [class.pi-bolt]="!analyzing()"></i>
                    {{ analyzing() ? 'Analyzing…' : 'Analyze My Year' }}
                  </button>
                </div>
              </div>

              <div class="vault-grid">
                <div class="warm-card">
                  <h2 class="serif card-title">Add Records</h2>
                  <div class="field-row">
                    <label class="field">
                      <span>Source Format</span>
                      <select [(ngModel)]="sourceType">
                        <option value="MIXED">Auto-detect (Recommended)</option>
                        <option value="JOURNAL">Journal / Notes</option>
                        <option value="CALENDAR">Calendar (.ics)</option>
                        <option value="EXPENSE_CSV">Expense CSV</option>
                        <option value="ACTIVITY_CSV">Activity CSV</option>
                        <option value="PROJECT_LOG">Project Log</option>
                        <option value="RETROSPECTIVE">Retrospective</option>
                      </select>
                    </label>
                    <label class="field">
                      <span>Source Label</span>
                      <input type="text" [(ngModel)]="sourceName" placeholder="e.g., Q1-Q4 Notes" />
                    </label>
                  </div>

                  <textarea
                    class="paste-box"
                    rows="7"
                    [(ngModel)]="rawInput"
                    placeholder="Paste dated journal notes, CSV rows, .ics calendar events, or team retros here…"></textarea>

                  <div class="import-actions">
                    <label class="file-btn btn-secondary">
                      <i class="pi pi-upload"></i> Upload File (.txt, .md, .csv, .ics)
                      <input type="file" accept=".txt,.md,.csv,.ics,.json" (change)="onFileUpload($event)" hidden />
                    </label>
                    <button type="button" class="btn-primary btn" [disabled]="!rawInput.trim() || parsing()" (click)="parseInput()" [title]="!rawInput.trim() ? 'Paste notes or upload a file first' : 'Parse and add to your Evidence Vault'">
                      <i class="pi pi-plus"></i> {{ parsing() ? 'Parsing…' : 'Add to Vault' }}
                    </button>
                  </div>
                </div>

                <div class="warm-card">
                  <h2 class="serif card-title">Review Context &amp; Privacy Guard</h2>
                  <div class="field-row">
                    <label class="field">
                      <span>Review Title</span>
                      <input type="text" [(ngModel)]="reviewTitle" placeholder="2026 Year in Review" />
                    </label>
                    <label class="field">
                      <span>Scope</span>
                      <select [(ngModel)]="reviewScope">
                        <option value="Personal">Personal</option>
                        <option value="Team">Team</option>
                      </select>
                    </label>
                  </div>
                  <label class="field">
                    <span>Stated Goals (used to spot goal-to-evidence gaps)</span>
                    <input type="text" [(ngModel)]="userGoals" placeholder="e.g., Protect deep focus, run consistently, read 12 books" />
                  </label>
                  <label class="field">
                    <span>Private Keywords (comma-separated — always redacted from shared story)</span>
                    <input type="text" [(ngModel)]="privateKeywordsInput" placeholder="e.g., therapy, salary, medical, client-name" />
                  </label>

                  @if (tierLoading()) {
                    <div class="tier-strip">
                      <span class="tier-dot"></span>
                      <span>Checking AI tier availability…</span>
                    </div>
                  } @else if (tierStatus()) {
                    <div class="tier-strip">
                      <span class="tier-dot" [class.on]="tierStatus()!.geminiConfigured"></span>
                      <span>Gemini Tier 1: {{ tierStatus()!.geminiConfigured ? 'Ready' : 'Off' }}</span>
                      <span class="tier-dot" [class.on]="tierStatus()!.groqConfigured"></span>
                      <span>Groq Tier 2: {{ tierStatus()!.groqConfigured ? 'Ready' : 'Off' }}</span>
                      <span class="tier-dot on"></span>
                      <span>Deterministic Tier 3: Ready</span>
                    </div>
                  } @else {
                    <div class="tier-strip tier-offline">
                      <span class="tier-dot"></span>
                      <span>Analysis service is currently connecting. If you just deployed, link your live backend URL.</span>
                    </div>
                  }
                </div>
              </div>

              @if (evidence().length) {
                <div class="warm-card mt-1">
                  <div class="list-head">
                    <div>
                      <h3 class="serif card-title" style="margin-bottom:0.15rem">
                        Indexed Evidence ({{ evidence().length }} items · {{ privateCount() }} private)
                      </h3>
                      <p class="muted small">
                        @if (isSampleLoaded()) {
                          <span class="badge badge-moderate">Sample Dataset</span>
                        }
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
                          [title]="ev.privateItem ? 'Private (excluded from story)' : 'Click to mark private'">
                          <i class="pi" [class.pi-lock]="ev.privateItem" [class.pi-lock-open]="!ev.privateItem"></i>
                        </button>
                      </div>
                    }
                  </div>
                </div>
              } @else {
                <div class="empty-state warm-card mt-1">
                  <i class="pi pi-folder-open"></i>
                  <h2 class="serif">Your Evidence Vault is empty</h2>
                  <p class="muted">Paste your notes above, upload a CSV/ICS file, or load the realistic sample year to test the full workflow in seconds.</p>
                  <button type="button" class="btn-primary btn" style="margin-top:0.9rem" [disabled]="loadingSample()" (click)="loadSample()">
                    <i class="pi pi-sparkles"></i> Try Sample Year Now
                  </button>
                </div>
              }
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
              </div>

              <!-- Monthly Energy / Drain Timeline -->
              <div class="warm-card mt-1">
                <div class="list-head">
                  <div>
                    <h3 class="serif card-title" style="margin-bottom:0.15rem">Monthly Drain Index (Click a month to inspect evidence)</h3>
                    <p class="muted small">Taller terracotta bars indicate higher draining pressure. Hollow bars indicate zero logged evidence (never guessed).</p>
                  </div>
                  @if (selectedMonthFilter()) {
                    <button type="button" class="link-btn" (click)="selectedMonthFilter.set(null)">
                      Clear filter ({{ selectedMonthFilter() }})
                    </button>
                  }
                </div>

                <div class="month-bars">
                  @for (m of review()!.monthlyMetrics; track m.monthNumber) {
                    <button
                      type="button"
                      class="bar-col"
                      [class.selected]="selectedMonthFilter() === m.monthLabel"
                      [disabled]="m.entryCount === 0"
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
                <h2 class="serif">Ask Anything About Your Year</h2>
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
                    <h4><i class="pi pi-check-circle"></i> Keep</h4>
                    <ul>@for (item of review()!.yearAheadPlan.keepList; track $index) { <li>{{ item }}</li> }</ul>
                  </div>
                  <div class="ksa-col stop">
                    <h4><i class="pi pi-ban"></i> Stop</h4>
                    <ul>@for (item of review()!.yearAheadPlan.stopList; track $index) { <li>{{ item }}</li> }</ul>
                  </div>
                  <div class="ksa-col adjust">
                    <h4><i class="pi pi-sliders-h"></i> Adjust</h4>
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
                    <h2 class="serif" style="margin-bottom:0.2rem">Shareable Year-in-Review Story</h2>
                    <p class="muted small">
                      Private items ({{ privateCount() }} locked) are stripped on the server <em>before</em> story generation and verified clean.
                    </p>
                  </div>
                  <div class="tone-row">
                    <select [(ngModel)]="storyTone" class="tone-select">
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

        <!-- Evidence Inspector Modal -->
        @if (inspectedEvidence()) {
          <div class="overlay" (click)="inspectedEvidence.set(null)">
            <div class="ev-modal fade-in" (click)="$event.stopPropagation()">
              <div class="ev-modal-head">
                <span class="evidence-chip">{{ inspectedEvidence()!.id }}</span>
                <strong>{{ inspectedEvidence()!.dateLabel }} · {{ inspectedEvidence()!.sourceName }}</strong>
                <button type="button" class="banner-close" (click)="inspectedEvidence.set(null)"><i class="pi pi-times"></i></button>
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
    .app-shell { min-height: 100vh; display: flex; flex-direction: column; }
    .topbar {
      position: sticky; top: 0; z-index: 50;
      background: rgba(250, 247, 242, 0.92);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border-warm);
    }
    .topbar-inner {
      max-width: 1220px; margin: 0 auto; padding: 0.65rem 1.25rem;
      display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: nowrap;
    }
    .brand { display: flex; align-items: center; gap: 0.6rem; }
    .brand-mark {
      width: 34px; height: 34px; border-radius: 9px;
      background: var(--accent-terra); color: #fff;
      display: grid; place-items: center;
    }
    .brand-name { font-size: 1.15rem; font-weight: 700; line-height: 1.1; }
    .brand-tag { font-size: 0.72rem; color: var(--ink-muted); }
    .tab-nav { display: flex; gap: 0.25rem; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none; }
    .tab-nav::-webkit-scrollbar { display: none; }
    .signout-label { color: var(--ink-muted); font-weight: 500; }
    .tier-offline { background: var(--bg-ochre-soft); color: #6b470b; }
    .tab-nav button {
      border: 1px solid transparent; background: transparent; color: var(--ink-secondary);
      padding: 0.44rem 0.68rem; border-radius: 999px; font-weight: 600; font-size: 0.81rem;
      display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer; white-space: nowrap;
      font-family: var(--font-sans);
    }
    .tab-nav button:hover:not(:disabled) { background: var(--bg-subtle); color: var(--ink-primary); }
    .tab-nav button.active { background: var(--bg-surface); border-color: var(--border-strong); color: var(--accent-terra); }
    .tab-nav button:disabled { opacity: 0.42; cursor: not-allowed; }
    .nav-count {
      background: var(--accent-terra); color: #fff; font-size: 0.68rem;
      padding: 0.08rem 0.42rem; border-radius: 999px;
    }
    .header-actions { display: flex; align-items: center; gap: 0.45rem; }
    .hdr-link, .user-pill {
      background: transparent; border: 1px solid var(--border-warm); color: var(--ink-secondary);
      padding: 0.42rem 0.68rem; border-radius: 8px; font-size: 0.78rem; font-weight: 600;
      display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer;
      font-family: var(--font-sans);
    }
    .hdr-link:hover, .user-pill:hover { background: var(--bg-subtle); color: var(--ink-primary); }
    .container { max-width: 1180px; width: 100%; margin: 0 auto; padding: 1.5rem 1.25rem 3rem; }
    .banner {
      display: flex; align-items: center; gap: 0.6rem; padding: 0.75rem 1rem;
      border-radius: var(--radius-sm); margin-bottom: 1rem; font-size: 0.88rem;
    }
    .banner-error { background: #f8ecea; color: var(--accent-rust); border: 1px solid #e7b8b3; }
    .banner-ok { background: var(--bg-sage-soft); color: var(--accent-sage); border: 1px solid #b9d5c8; }
    .banner-close { margin-left: auto; background: transparent; border: none; cursor: pointer; color: inherit; }
    .section-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; flex-wrap: wrap; margin-bottom: 1.25rem; }
    .section-head h1 { margin-bottom: 0.25rem; font-size: 1.85rem; }
    .muted { color: var(--ink-secondary); margin: 0; }
    .small { font-size: 0.82rem; }
    .head-cta { display: flex; gap: 0.6rem; flex-wrap: wrap; }
    .btn {
      padding: 0.6rem 1.05rem; font-size: 0.88rem; font-family: var(--font-sans);
      display: inline-flex; align-items: center; gap: 0.45rem; cursor: pointer;
      border-radius: var(--radius-sm); border: 1px solid transparent;
    }
    .btn:disabled { opacity: 0.62; cursor: not-allowed; filter: saturate(0.75); }
    .btn-sm { padding: 0.42rem 0.85rem; font-size: 0.82rem; }
    .vault-grid { display: grid; grid-template-columns: 1.25fr 1fr; gap: 1rem; }
    .card-title { font-size: 1.15rem; margin-bottom: 0.85rem; }
    .field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
    .field { display: flex; flex-direction: column; gap: 0.3rem; margin-bottom: 0.75rem; font-size: 0.8rem; font-weight: 600; color: var(--ink-secondary); }
    input, select, textarea {
      width: 100%; padding: 0.58rem 0.72rem; border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm); font-family: var(--font-sans); font-size: 0.88rem;
      background: var(--bg-surface); color: var(--ink-primary);
    }
    input:focus, select:focus, textarea:focus {
      outline: none; border-color: var(--accent-terra);
      box-shadow: 0 0 0 3px rgba(184, 92, 56, 0.14);
    }
    .paste-box { resize: vertical; margin-bottom: 0.75rem; }
    .import-actions { display: flex; justify-content: space-between; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
    .file-btn { padding: 0.55rem 0.9rem; font-size: 0.82rem; border-radius: var(--radius-sm); cursor: pointer; display: inline-flex; align-items: center; gap: 0.4rem; }
    .tier-strip {
      display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap;
      margin-top: 0.5rem; padding: 0.55rem 0.7rem; background: var(--bg-subtle);
      border-radius: var(--radius-sm); font-size: 0.76rem; color: var(--ink-secondary);
    }
    .tier-dot { width: 8px; height: 8px; border-radius: 50%; background: #c2b6a8; }
    .tier-dot.on { background: var(--accent-sage); }
    .mt-1 { margin-top: 1.15rem; }
    .list-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 0.85rem; }
    .link-btn { background: transparent; border: none; color: var(--ink-secondary); font-weight: 600; font-size: 0.82rem; text-decoration: underline; cursor: pointer; }
    .evidence-list { display: flex; flex-direction: column; gap: 0.5rem; max-height: 440px; overflow-y: auto; }
    .ev-row {
      display: flex; align-items: flex-start; gap: 0.7rem; padding: 0.7rem 0.85rem;
      border: 1px solid var(--border-warm); border-radius: var(--radius-sm); background: var(--bg-canvas);
    }
    .ev-row.ev-private { background: #fbf1ef; border-color: #e6c6c1; }
    .ev-body { flex: 1; min-width: 0; }
    .ev-meta { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; font-size: 0.76rem; color: var(--ink-muted); margin-bottom: 0.2rem; }
    .ev-text { font-size: 0.88rem; color: var(--ink-primary); }
    .amount { color: var(--accent-terra); font-weight: 700; }
    .lock-btn {
      background: var(--bg-surface); border: 1px solid var(--border-warm);
      width: 32px; height: 32px; border-radius: 8px; cursor: pointer; color: var(--ink-muted);
    }
    .lock-btn.locked { background: #f8ecea; color: var(--accent-rust); border-color: #e5b7b1; }
    .empty-state { text-align: center; padding: 2.5rem 1.5rem; }
    .empty-state i { font-size: 2rem; color: var(--accent-terra); margin-bottom: 0.5rem; }
    .hero-summary { border-top: 4px solid var(--accent-terra); }
    .summary-top { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    .kpi-strip { display: flex; gap: 1.25rem; align-items: center; }
    .kpi { text-align: right; }
    .kpi-val { display: block; font-size: 1.5rem; font-weight: 700; font-family: var(--font-serif); color: var(--ink-primary); }
    .kpi-lbl { font-size: 0.72rem; color: var(--ink-muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .exec-summary { font-size: 1.02rem; margin: 0.5rem 0; color: var(--ink-primary); }
    .verify-note { font-size: 0.8rem; color: var(--accent-sage); margin: 0; display: flex; align-items: center; gap: 0.4rem; }
    .month-bars { display: grid; grid-template-columns: repeat(12, 1fr); gap: 0.4rem; margin-top: 0.75rem; }
    .bar-col {
      background: transparent; border: 1px solid transparent; border-radius: 8px;
      padding: 0.35rem 0.2rem; display: flex; flex-direction: column; align-items: center; gap: 0.25rem; cursor: pointer;
    }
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
    .challenge-toggle {
      background: transparent; border: 1px solid var(--border-warm); color: var(--ink-secondary);
      border-radius: 6px; padding: 0.25rem 0.55rem; font-size: 0.76rem; font-weight: 600; cursor: pointer;
    }
    .challenge-toggle:hover { border-color: var(--accent-terra); color: var(--accent-terra); }
    .challenge-box { margin-top: 0.5rem; padding: 0.65rem; background: var(--bg-subtle); border-radius: var(--radius-sm); }
    .challenge-actions { display: flex; justify-content: flex-end; gap: 0.5rem; margin-top: 0.45rem; }
    .quick-prompts { display: flex; gap: 0.45rem; flex-wrap: wrap; margin: 0.75rem 0; }
    .prompt-chip {
      background: var(--bg-subtle); border: 1px solid var(--border-warm); color: var(--ink-primary);
      padding: 0.35rem 0.72rem; border-radius: 999px; font-size: 0.8rem; cursor: pointer; font-family: var(--font-sans);
    }
    .prompt-chip:hover { border-color: var(--accent-terra); color: var(--accent-terra); }
    .ask-bar { display: flex; gap: 0.6rem; margin-bottom: 1rem; }
    .ask-bar input { flex: 1; }
    .qa-list { display: flex; flex-direction: column; gap: 0.75rem; }
    .qa-card { padding: 0.9rem 1rem; border: 1px solid var(--border-warm); border-radius: var(--radius-sm); background: var(--bg-canvas); }
    .qa-q { font-weight: 700; margin-bottom: 0.35rem; color: var(--ink-primary); }
    .qa-a { white-space: pre-line; font-size: 0.9rem; color: var(--ink-secondary); }
    .qa-foot { display: flex; justify-content: space-between; align-items: center; margin-top: 0.6rem; flex-wrap: wrap; gap: 0.4rem; }
    .ksa-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.85rem; margin: 1rem 0; }
    .ksa-col { padding: 0.85rem; border-radius: var(--radius-sm); border: 1px solid var(--border-warm); background: var(--bg-canvas); font-size: 0.86rem; }
    .ksa-col h4 { margin: 0 0 0.45rem; display: flex; align-items: center; gap: 0.35rem; }
    .ksa-col.keep h4 { color: var(--accent-sage); }
    .ksa-col.stop h4 { color: var(--accent-rust); }
    .ksa-col.adjust h4 { color: var(--accent-ochre); }
    .ksa-col ul { margin: 0; padding-left: 1.15rem; color: var(--ink-secondary); }
    .roadmap-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 0.8rem; }
    .roadmap-card { padding: 0.9rem; border: 1px solid var(--border-warm); border-radius: var(--radius-sm); background: var(--bg-surface); }
    .rm-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.4rem; }
    .rm-q { font-weight: 800; color: var(--accent-terra); font-family: var(--font-serif); }
    .roadmap-card h4 { margin: 0 0 0.3rem; font-size: 0.96rem; }
    .roadmap-card p { margin: 0 0 0.45rem; font-size: 0.84rem; color: var(--ink-secondary); }
    .rm-metric { font-size: 0.78rem; color: var(--accent-sage); font-weight: 600; }
    .tone-row { display: flex; gap: 0.55rem; align-items: center; flex-wrap: wrap; }
    .tone-select { width: auto; min-width: 155px; }
    .audit-banner {
      display: flex; align-items: center; gap: 0.55rem; padding: 0.7rem 0.95rem;
      border-radius: var(--radius-sm); margin-bottom: 0.9rem; font-size: 0.86rem;
    }
    .audit-banner.clean { background: var(--bg-sage-soft); color: var(--accent-sage); border: 1px solid #b9d5c8; }
    .audit-banner.warn { background: var(--bg-ochre-soft); color: #6b470b; border: 1px solid #ecd5a7; }
    .story-paper {
      background: #fffdf9; border: 1px solid var(--border-warm); border-radius: var(--radius-md);
      padding: 1.5rem; margin-bottom: 1rem;
    }
    .story-text { font-family: var(--font-sans); font-size: 0.94rem; line-height: 1.68; margin: 0; color: var(--ink-primary); }
    .story-text :first-child { margin-top: 0; }
    .story-text h3, .story-text h4 { font-family: var(--font-serif); margin: 1rem 0 0.4rem; color: var(--ink-primary); }
    .story-text p { margin: 0.45rem 0; }
    .story-text ul { margin: 0.35rem 0 0.6rem; padding-left: 1.25rem; }
    .story-actions { display: flex; gap: 0.65rem; flex-wrap: wrap; }
    .overlay {
      position: fixed; inset: 0; background: rgba(38, 33, 29, 0.42);
      display: flex; align-items: center; justify-content: center; padding: 1rem; z-index: 900;
    }
    .ev-modal {
      background: var(--bg-surface); border: 1px solid var(--border-warm);
      border-radius: var(--radius-md); max-width: 520px; width: 100%; padding: 1.25rem;
      box-shadow: var(--shadow-elevated);
    }
    .ev-modal-head { display: flex; align-items: center; gap: 0.6rem; margin-bottom: 0.7rem; font-size: 0.86rem; }
    .ev-modal-content { margin: 0 0 1rem; font-size: 0.94rem; line-height: 1.6; }
    .ev-modal-foot { display: flex; justify-content: space-between; align-items: center; }

    @media (max-width: 980px) {
      .topbar-inner { flex-wrap: wrap; }
      .vault-grid, .ksa-grid { grid-template-columns: 1fr; }
      .month-bars { grid-template-columns: repeat(6, 1fr); }
    }
    @media (max-width: 600px) {
      .field-row { grid-template-columns: 1fr; }
      .hide-sm { display: none; }
      .ask-bar { flex-direction: column; }
      .tab-nav { width: 100%; order: 3; }
    }
  `]
})
export class AppComponent implements OnInit {
  readonly auth = inject(AuthService);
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
  readonly isSampleLoaded = signal<boolean>(false);

  readonly loadingSample = signal<boolean>(false);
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

  readonly quickQuestions = [
    'Which months drained me most, and why?',
    'What was my most energizing period?',
    'Where did my goals not match my logs?'
  ];

  readonly privateCount = computed(() => this.evidence().filter(e => e.privateItem).length);
  readonly filteredMonthEvidence = computed(() => {
    const m = this.selectedMonthFilter();
    const rev = this.review();
    if (!m || !rev) return [];
    return rev.evidence.filter(e => e.month === m);
  });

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
      if (t.startsWith('## ')) {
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

  async loadSample(): Promise<void> {
    this.globalError.set('');
    this.loadingSample.set(true);
    try {
      const sample = await firstValueFrom(this.api.loadSampleData());
      this.evidence.set(sample.items);
      this.reviewTitle = sample.title;
      this.reviewScope = sample.scope;
      this.userGoals = sample.userGoals;
      this.privateKeywordsInput = sample.privateKeywords.join(', ');
      this.isSampleLoaded.set(true);
      this.notify('Sample year loaded. Click "Analyze My Year" to see the full workflow.');
    } catch {
      this.setError('Could not load sample dataset. Make sure the backend API is running on port 8080.');
    } finally {
      this.loadingSample.set(false);
    }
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
      this.setError('Failed to parse content. Please verify the backend is running.');
    } finally {
      this.parsing.set(false);
    }
  }

  onFileUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.sourceName = file.name;
    const reader = new FileReader();
    reader.onload = () => {
      this.rawInput = String(reader.result || '');
      if (file.name.endsWith('.ics')) this.sourceType = 'CALENDAR';
      else if (file.name.endsWith('.csv')) this.sourceType = 'EXPENSE_CSV';
      else this.sourceType = 'MIXED';
    };
    reader.readAsText(file);
    input.value = '';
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
    this.isSampleLoaded.set(false);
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
      this.activeTab.set('review');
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
      this.globalError.set('Could not reshape insight. Please retry.');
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
      this.globalError.set('Could not answer your question right now. Please retry.');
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
      this.globalError.set('Could not generate shareable story. Please retry.');
    } finally {
      this.generatingStory.set(false);
    }
  }

  copyStory(): void {
    const s = this.story();
    if (!s) return;
    navigator.clipboard?.writeText(s.storyMarkdown);
    this.notify('Shareable story copied to clipboard.');
  }

  exportPdf(): void {
    const s = this.story();
    const rev = this.review();
    if (!s || !rev) return;
    this.pdf.exportStoryPdf(s, rev.yearAheadPlan);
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
