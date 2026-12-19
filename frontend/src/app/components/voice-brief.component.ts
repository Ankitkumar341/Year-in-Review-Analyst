import { Component, Input, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ReviewApiService } from '../services/review-api.service';

export interface BriefLanguage {
  code: 'en' | 'hi' | 'bn' | 'mr' | 'te' | 'ta' | 'gu' | 'kn' | 'ml' | 'pa' | 'ur' | 'ne';
  label: string;
  speechLang: string;
  intro: string;
  outro: string;
}

// Exact 12 languages from VayuMitra-AI audio-languages.ts
export const BRIEF_LANGUAGES: BriefLanguage[] = [
  { code: 'en', label: 'English', speechLang: 'en-IN', intro: 'Hello, here is your YearLens reflection brief.', outro: 'End of brief.' },
  { code: 'hi', label: 'हिन्दी (Hindi)', speechLang: 'hi-IN', intro: 'नमस्कार! यह रहा आपका ईयर-लेंस रिफ्लेक्शन ब्रीफ।', outro: 'धन्यवाद!' },
  { code: 'bn', label: 'বাংলা (Bengali)', speechLang: 'bn-IN', intro: 'নমস্কার! আপনার ইয়ার-লেন্স পর্যালোচনা সংক্ষেপ।', outro: 'ধন্যবাদ!' },
  { code: 'mr', label: 'मराठी (Marathi)', speechLang: 'mr-IN', intro: 'नमस्कार! हा तुमचा इयर-लेन्स वर्षाचा आढावा आहे.', outro: 'धन्यवाद!' },
  { code: 'te', label: 'తెలుగు (Telugu)', speechLang: 'te-IN', intro: 'నమస్కారం! ఇది మీ ఇయర్-లెన్స్ సమీక్ష సంక్షిప్తం.', outro: 'ధన్యవాదాలు!' },
  { code: 'ta', label: 'தமிழ் (Tamil)', speechLang: 'ta-IN', intro: 'வணக்கம்! உங்கள் இயர்-லென்ஸ் சுருக்கம் இதோ.', outro: 'நன்றி!' },
  { code: 'gu', label: 'ગુજરાતી (Gujarati)', speechLang: 'gu-IN', intro: 'નમસ્કાર! આ તમારો ઈયર-લેન્સ સારાંશ છે.', outro: 'આભાર!' },
  { code: 'kn', label: 'ಕನ್ನಡ (Kannada)', speechLang: 'kn-IN', intro: 'ನಮಸ್ಕಾರ! ಇದು ನಿಮ್ಮ ಇಯರ್-ಲೆನ್ಸ್ ಸಾರಾಂಶ.', outro: 'ಧನ್ಯವಾದಗಳು!' },
  { code: 'ml', label: 'മലയാളം (Malayalam)', speechLang: 'ml-IN', intro: 'നമസ്കാരം! ഇതാണ് നിങ്ങളുടെ ഇയർ-ലെൻസ് ചുരുക്കം.', outro: 'നന്ദി!' },
  { code: 'pa', label: 'ਪੰਜਾਬੀ (Punjabi)', speechLang: 'pa-IN', intro: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਇਹ ਤੁਹਾਡਾ ਈਅਰ-ਲੈਂਸ ਸਾਰ ਹੈ।', outro: 'ਧੰਨਵਾਦ!' },
  { code: 'ur', label: 'اردو (Urdu)', speechLang: 'ur-IN', intro: 'آداب! یہ آپ کا ایئر لینس خلاصہ ہے۔', outro: 'شکریہ!' },
  { code: 'ne', label: 'नेपाली (Nepali)', speechLang: 'ne-NP', intro: 'नमस्कार! यो तपाईंको इयर-लेन्स सारांश हो।', outro: 'धन्यवाद!' }
];

@Component({
  selector: 'app-voice-brief',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="vb-bar" role="region" aria-label="Bilingual Voice Brief">
      <div class="vb-left">
        <div class="vb-icon" [class.speaking]="speaking()">
          <i class="pi" [class.pi-volume-up]="speaking()" [class.pi-spin]="loading()" [class.pi-spinner]="loading()" [class.pi-microphone]="!speaking() && !loading()"></i>
        </div>
        <div>
          <strong class="vb-title">Bilingual Voice Brief</strong>
          <span class="vb-sub">Natural neural MP3 voice · 12 languages</span>
        </div>
      </div>

      <div class="vb-controls">
        <select [(ngModel)]="selectedCode" (ngModelChange)="stop()" aria-label="Select brief language" class="vb-select">
          @for (lang of languages; track lang.code) {
            <option [value]="lang.code">{{ lang.label }}</option>
          }
        </select>

        <select [(ngModel)]="rate" (ngModelChange)="applyRate()" aria-label="Playback speed" class="vb-rate">
          <option [ngValue]="0.95">0.95×</option>
          <option [ngValue]="1.0">1.0×</option>
          <option [ngValue]="1.15">1.15×</option>
          <option [ngValue]="1.25">1.25×</option>
          <option [ngValue]="1.35">1.35×</option>
        </select>

        @if (!speaking() && !loading()) {
          <button type="button" class="btn-primary vb-btn" (click)="play()">
            <i class="pi pi-play"></i> Listen
          </button>
        } @else if (loading()) {
          <button type="button" class="btn-secondary vb-btn" disabled>
            <i class="pi pi-spin pi-spinner"></i> Generating…
          </button>
        } @else {
          <button type="button" class="btn-secondary vb-btn" (click)="togglePause()">
            <i class="pi" [class.pi-play]="paused()" [class.pi-pause]="!paused()"></i>
            {{ paused() ? 'Resume' : 'Pause' }}
          </button>
          <button type="button" class="btn-secondary vb-btn" (click)="stop()" aria-label="Stop voice brief">
            <i class="pi pi-stop"></i>
          </button>
        }
      </div>

      @if (speaking() || statusNote()) {
        <div class="vb-progress-wrap">
          @if (speaking()) {
            <div class="vb-progress">
              <div class="vb-progress-fill" [style.width.%]="progressPct()"></div>
            </div>
          }
          <span class="vb-status">{{ statusNote() }}</span>
        </div>
      }
    </div>
  `,
  styles: [`
    .vb-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.85rem 1rem;
      background: linear-gradient(135deg, var(--bg-surface), var(--bg-subtle));
      border: 1px solid var(--border-warm);
      border-radius: var(--radius-md);
      margin-top: 0.9rem;
    }
    .vb-left { display: flex; align-items: center; gap: 0.65rem; }
    .vb-icon {
      width: 36px; height: 36px; border-radius: 50%;
      background: var(--bg-terra-soft); color: var(--accent-terra);
      display: grid; place-items: center; flex-shrink: 0;
    }
    .vb-icon.speaking {
      background: var(--accent-terra); color: #fff;
      box-shadow: 0 0 0 4px rgba(184, 92, 56, 0.18);
    }
    .vb-title { display: block; font-size: 0.88rem; color: var(--ink-primary); }
    .vb-sub { display: block; font-size: 0.74rem; color: var(--ink-muted); }
    .vb-controls { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; }
    .vb-select, .vb-rate {
      padding: 0.42rem 0.6rem; font-size: 0.8rem; border: 1px solid var(--border-strong);
      border-radius: 8px; background: var(--bg-surface); color: var(--ink-primary);
      font-family: var(--font-sans); width: auto;
    }
    .vb-btn {
      padding: 0.44rem 0.82rem; font-size: 0.8rem; border-radius: 8px;
      display: inline-flex; align-items: center; gap: 0.35rem; cursor: pointer;
      font-family: var(--font-sans); font-weight: 600;
    }
    .vb-progress-wrap {
      width: 100%; display: flex; align-items: center; gap: 0.65rem;
      padding-top: 0.2rem;
    }
    .vb-progress {
      flex: 1; height: 5px; background: var(--border-warm); border-radius: 999px; overflow: hidden;
    }
    .vb-progress-fill {
      height: 100%; background: var(--accent-terra); transition: width 0.2s linear;
    }
    .vb-status { font-size: 0.74rem; color: var(--ink-muted); white-space: nowrap; }
  `]
})
export class VoiceBriefComponent implements OnDestroy {
  @Input() briefText = '';

  private readonly api = inject(ReviewApiService);

  readonly languages = BRIEF_LANGUAGES;
  selectedCode: BriefLanguage['code'] = 'en';
  rate = 1.15;

  readonly loading = signal(false);
  readonly speaking = signal(false);
  readonly paused = signal(false);
  readonly progressPct = signal(0);
  readonly statusNote = signal('');

  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private stoppedByUser = false;

  async play(): Promise<void> {
    const cleanText = this.stripMarkdown(this.briefText);
    if (!cleanText) {
      this.statusNote.set('Generate a review or story first to hear the brief.');
      return;
    }

    this.stop();
    this.stoppedByUser = false;
    const lang = this.languages.find(l => l.code === this.selectedCode) || this.languages[0];

    this.loading.set(true);
    let spokenText = cleanText;

    try {
      // Translate & rewrite into natural native spoken script when non-English is selected
      if (lang.code !== 'en') {
        this.statusNote.set(`Adapting natural ${lang.label} script…`);
        const localized = await firstValueFrom(this.api.localizeBrief(lang.code, cleanText));
        if (localized?.script) {
          spokenText = localized.script;
        }
      }
      const spoken = spokenText.slice(0, 760);
      this.statusNote.set(`Generating natural ${lang.label} audio…`);

      const blob = await firstValueFrom(this.api.synthesizeVoiceBrief(lang.code, spoken));
      this.objectUrl = URL.createObjectURL(blob);
      const audio = new Audio(this.objectUrl);
      audio.playbackRate = this.rate;

      audio.ontimeupdate = () => {
        if (audio.duration > 0) {
          this.progressPct.set(Math.min(100, Math.round((audio.currentTime / audio.duration) * 100)));
        }
      };
      audio.onended = () => {
        this.cleanupAudio();
        this.speaking.set(false);
        this.paused.set(false);
        this.progressPct.set(100);
        this.statusNote.set(`Finished brief (${lang.label}).`);
      };
      audio.onerror = () => {
        if (this.stoppedByUser) return;
        this.cleanupAudio();
        this.fallbackBrowserSpeech(lang, spokenText);
      };

      if (this.stoppedByUser) {
        this.cleanupAudio();
        this.loading.set(false);
        return;
      }

      this.audio = audio;
      this.loading.set(false);
      this.speaking.set(true);
      this.paused.set(false);
      this.statusNote.set(`Playing natural ${lang.label} brief (${this.rate}×)…`);
      await audio.play();
    } catch {
      this.loading.set(false);
      if (this.stoppedByUser) return;
      this.fallbackBrowserSpeech(lang, spokenText);
    }
  }

  applyRate(): void {
    if (this.audio) {
      this.audio.playbackRate = this.rate;
    }
  }

  togglePause(): void {
    if (this.audio) {
      if (this.paused()) {
        this.audio.play();
        this.paused.set(false);
        this.statusNote.set('Playing…');
      } else {
        this.audio.pause();
        this.paused.set(true);
        this.statusNote.set('Paused.');
      }
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (this.paused()) {
        window.speechSynthesis.resume();
        this.paused.set(false);
      } else {
        window.speechSynthesis.pause();
        this.paused.set(true);
      }
    }
  }

  stop(): void {
    this.stoppedByUser = true;
    this.cleanupAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.loading.set(false);
    this.speaking.set(false);
    this.paused.set(false);
    this.progressPct.set(0);
    this.statusNote.set('');
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private fallbackBrowserSpeech(lang: BriefLanguage, text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.speaking.set(false);
      this.statusNote.set('Audio brief unavailable right now.');
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang.speechLang;
    utter.rate = this.rate;
    utter.onend = () => {
      this.speaking.set(false);
      this.paused.set(false);
      this.progressPct.set(100);
      this.statusNote.set(`Finished brief (${lang.label}).`);
    };
    this.speaking.set(true);
    this.statusNote.set(`Playing fallback voice (${lang.label})…`);
    window.speechSynthesis.speak(utter);
  }

  private cleanupAudio(): void {
    if (this.audio) {
      this.audio.onended = null;
      this.audio.onerror = null;
      this.audio.ontimeupdate = null;
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
      this.audio = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }

  private stripMarkdown(raw: string): string {
    return (raw || '')
      .replace(/^#+\s*/gm, '')
      .replace(/\*\*/g, '')
      .replace(/`/g, '')
      .replace(/\[EV-\d+\]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
}
