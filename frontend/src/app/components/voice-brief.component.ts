import { Component, Input, OnDestroy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface BriefLanguage {
  code: string;
  label: string;
  nativeLabel: string;
  bcp47: string;
  intro: string;
  outro: string;
}

export const BRIEF_LANGUAGES: BriefLanguage[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', bcp47: 'en-IN', intro: 'Here is your YearLens reflection brief.', outro: 'End of brief.' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', bcp47: 'hi-IN', intro: 'यहाँ आपकी ईयर-इन-रिव्यू रिपोर्ट का संक्षिप्त सारांश है।', outro: 'धन्यवाद, आपका दिन शुभ हो।' },
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Hinglish', bcp47: 'en-IN', intro: 'Namaste! Yeh raha aapke poore saal ka honest YearLens brief.', outro: 'Yeh tha aapka saal ka summary.' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', bcp47: 'bn-IN', intro: 'এখানে আপনার বছরের পর্যালোচনার সংক্ষিপ্ত বিবরণ রয়েছে।', outro: 'ব্রিফ এখানেই শেষ।' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', bcp47: 'mr-IN', intro: 'तुमच्या वर्षाच्या आढाव्याचा हा थोडक्यात सारांश आहे.', outro: 'धन्यवाद.' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', bcp47: 'ta-IN', intro: 'உங்கள் ஆண்டு மதிப்பாய்வின் சுருக்கம் இதோ.', outro: 'நன்றி.' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', bcp47: 'te-IN', intro: 'మీ సంవత్సర సమీక్ష సంక్షిప్త వివరణ ఇక్కడ ఉంది.', outro: 'ధన్యవాదాలు.' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી', bcp47: 'gu-IN', intro: 'અહીં તમારા વર્ષના સમીક્ષાનો ટૂંકો સારાંશ છે.', outro: 'આભાર.' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', bcp47: 'kn-IN', intro: 'ನಿಮ್ಮ ವರ್ಷದ ವಿಮರ್ಶೆಯ ಸಂಕ್ಷಿప్ತ ವಿವರಣೆ ಇಲ್ಲಿದೆ.', outro: 'ಧನ್ಯವಾದಗಳು.' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', bcp47: 'ml-IN', intro: 'നിങ്ങളുടെ വാർഷിക അവലോകനത്തിന്റെ ചുരുക്കം ഇതാ.', outro: 'നന്ദി.' },
  { code: 'pa', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', bcp47: 'pa-IN', intro: 'ਇੱਥੇ ਤੁਹਾਡੇ ਸਾਲ ਦੀ ਸਮੀਖਿਆ ਦਾ ਸੰਖੇਪ ਸਾਰ ਹੈ।', outro: 'ਧੰਨਵਾਦ।' },
  { code: 'ur', label: 'Urdu', nativeLabel: 'اردو', bcp47: 'ur-PK', intro: 'یہ آپ کے سال کے جائزے کا مختصر خلاصہ ہے۔', outro: 'شکریہ۔' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', bcp47: 'es-ES', intro: 'Aquí tienes el resumen de tu año en YearLens.', outro: 'Fin del resumen.' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', bcp47: 'fr-FR', intro: 'Voici le résumé de votre année sur YearLens.', outro: 'Fin du résumé.' }
];

@Component({
  selector: 'app-voice-brief',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="vb-bar" role="region" aria-label="Bilingual Voice Brief">
      <div class="vb-left">
        <div class="vb-icon" [class.speaking]="speaking()">
          <i class="pi" [class.pi-volume-up]="speaking()" [class.pi-microphone]="!speaking()"></i>
        </div>
        <div>
          <strong class="vb-title">Bilingual Voice Brief</strong>
          <span class="vb-sub">Listen naturally in 14 languages (play, pause, speed control)</span>
        </div>
      </div>

      <div class="vb-controls">
        <select [(ngModel)]="selectedCode" (ngModelChange)="stop()" aria-label="Select brief language" class="vb-select">
          @for (lang of languages; track lang.code) {
            <option [value]="lang.code">{{ lang.label }} ({{ lang.nativeLabel }})</option>
          }
        </select>

        <select [(ngModel)]="rate" aria-label="Playback speed" class="vb-rate">
          <option [ngValue]="0.85">0.85×</option>
          <option [ngValue]="1.0">1.0×</option>
          <option [ngValue]="1.15">1.15×</option>
        </select>

        @if (!speaking()) {
          <button type="button" class="btn-primary vb-btn" [disabled]="!supported" (click)="play()">
            <i class="pi pi-play"></i> Listen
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
      background: linear-gradient(135deg, #fffdf9, #f7efe4);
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
      height: 100%; background: var(--accent-terra); transition: width 0.25s ease;
    }
    .vb-status { font-size: 0.74rem; color: var(--ink-muted); white-space: nowrap; }
  `]
})
export class VoiceBriefComponent implements OnDestroy {
  @Input() briefText = '';

  readonly languages = BRIEF_LANGUAGES;
  selectedCode = 'en';
  rate = 1.0;

  readonly speaking = signal(false);
  readonly paused = signal(false);
  readonly progressPct = signal(0);
  readonly statusNote = signal('');

  readonly supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  private queue: string[] = [];
  private totalChunks = 0;

  play(): void {
    if (!this.supported) {
      this.statusNote.set('Voice playback is not supported in this browser.');
      return;
    }
    const cleanText = this.stripMarkdown(this.briefText);
    if (!cleanText) {
      this.statusNote.set('Generate a review or story first to hear the brief.');
      return;
    }

    this.stop();
    const lang = this.languages.find(l => l.code === this.selectedCode) || this.languages[0];
    const fullScript = `${lang.intro} ${cleanText} ${lang.outro}`;
    this.queue = this.chunkText(fullScript);
    this.totalChunks = this.queue.length;
    this.speaking.set(true);
    this.paused.set(false);
    this.progressPct.set(0);
    this.statusNote.set(`Speaking in ${lang.label}…`);
    this.speakNext(lang);
  }

  togglePause(): void {
    if (!this.supported || !this.speaking()) return;
    if (this.paused()) {
      window.speechSynthesis.resume();
      this.paused.set(false);
      this.statusNote.set('Resumed.');
    } else {
      window.speechSynthesis.pause();
      this.paused.set(true);
      this.statusNote.set('Paused.');
    }
  }

  stop(): void {
    if (this.supported) {
      window.speechSynthesis.cancel();
    }
    this.queue = [];
    this.speaking.set(false);
    this.paused.set(false);
    this.progressPct.set(0);
    this.statusNote.set('');
  }

  ngOnDestroy(): void {
    this.stop();
  }

  private speakNext(lang: BriefLanguage): void {
    if (!this.queue.length) {
      this.speaking.set(false);
      this.paused.set(false);
      this.progressPct.set(100);
      this.statusNote.set(`Finished brief (${lang.label}).`);
      return;
    }

    const chunk = this.queue.shift()!;
    const utter = new SpeechSynthesisUtterance(chunk);
    utter.lang = lang.bcp47;
    utter.rate = this.rate;
    utter.pitch = 1.0;

    const voice = this.pickNaturalVoice(lang.bcp47);
    if (voice) {
      utter.voice = voice;
    }

    utter.onend = () => {
      if (!this.speaking()) return;
      const done = this.totalChunks - this.queue.length;
      this.progressPct.set(Math.round((done / Math.max(1, this.totalChunks)) * 100));
      this.speakNext(lang);
    };
    utter.onerror = () => {
      this.speaking.set(false);
      this.paused.set(false);
      this.statusNote.set('Voice playback interrupted.');
    };

    window.speechSynthesis.speak(utter);
  }

  private pickNaturalVoice(bcp47: string): SpeechSynthesisVoice | null {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    const base = bcp47.split('-')[0].toLowerCase();
    // Prefer natural/neural/Google/Microsoft voices matching exact locale, then base language
    return (
      voices.find(v => v.lang.toLowerCase() === bcp47.toLowerCase() && /natural|neural|google|microsoft/i.test(v.name)) ||
      voices.find(v => v.lang.toLowerCase() === bcp47.toLowerCase()) ||
      voices.find(v => v.lang.toLowerCase().startsWith(base) && /natural|neural|google|microsoft/i.test(v.name)) ||
      voices.find(v => v.lang.toLowerCase().startsWith(base)) ||
      null
    );
  }

  private chunkText(text: string): string[] {
    const sentences = text.match(/[^.!?।]+[.!?।]*/g) || [text];
    const chunks: string[] = [];
    let current = '';
    for (const s of sentences) {
      const trimmed = s.trim();
      if (!trimmed) continue;
      if ((current + ' ' + trimmed).length > 180 && current) {
        chunks.push(current.trim());
        current = trimmed;
      } else {
        current = current ? `${current} ${trimmed}` : trimmed;
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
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
