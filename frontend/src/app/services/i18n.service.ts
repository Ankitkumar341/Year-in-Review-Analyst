import { Injectable, signal } from '@angular/core';

export type UiLang = 'en' | 'hi';
const LANG_KEY = 'yearlens_ui_lang_v1';

const DICT = {
  en: {
    brandTag: 'Honest Year-in-Review Analyst',
    tabEvidence: '1. Evidence',
    tabReview: '2. Review',
    tabAsk: '3. Ask & Plan',
    tabStory: '4. Story',
    feedback: 'Feedback',
    signOut: 'Sign out',
    authTitle: 'Turn a messy year into an honest, evidence-backed reflection.',
    authSub: 'Bring journal notes, calendar exports, expense CSVs, or team retros. Every insight cites real evidence, admits when data is thin, lets you challenge conclusions, and keeps private entries out of your shareable story.',
    authPillar1: 'Zero-hallucination evidence links',
    authPillar2: 'Challenge & reshape conclusions',
    authPillar3: 'Hard privacy-stripped story export',
    continueGoogle: 'Continue with Google',
    continueGuest: 'Continue as Guest',
    authPrivacy: 'Guest mode runs seamlessly without storing personal credentials. Your private entries are stripped on the server before story generation.',
    heroTitle: 'Your honest 2026 Year in Review',
    heroHighlight: 'no fluff, just evidence.',
    heroSub: 'Drop in your journal notes, calendar (.ics), or expense CSVs. We uncover real patterns, goal gaps, and craft a privacy-safe story.',
    uploadData: 'Upload My Data',
    pasteData: 'Paste Records Below',
    trustLine: 'Private items stripped server-side before story generation. No data sold.',
    step1Title: '1. Drop Files (100% Private)',
    step1Desc: 'Journal notes, calendar exports, or CSV activity logs.',
    step2Title: '2. Spot Real Patterns',
    step2Desc: 'Evidence-backed patterns, goal-to-habit gaps, and turning points.',
    step3Title: '3. Get Shareable Story',
    step3Desc: 'A privacy-safe review to share or export as a polished PDF.',
    addRecords: 'Add Records',
    contextTitle: 'Review Context & Privacy Guard',
    reviewTitleLbl: 'Review Title',
    scopeLbl: 'Scope',
    goalsLbl: 'Stated Goals',
    keywordsLbl: 'Private Keywords',
    addToVault: 'Add to Vault',
    analyzeBtn: 'Analyze My Year',
    analyzingBtn: 'Analyzing…',
    vaultBarLabel: 'Evidence Vault',
    vaultHint: 'Add journal notes, .ics calendar exports, or .csv logs to begin.',
    reportIssue: 'Report Issue',
    clearVault: 'Clear vault',
    patterns: 'Recurring Patterns',
    turningPoints: 'Turning Points',
    blindSpots: 'Blind Spots & Gaps',
    askTitle: 'Ask Anything About Your Year',
    askSub: 'Every answer cites exact vault records and plainly admits when evidence is thin or missing.',
    planTitle: 'Realistic Plan for the Year Ahead',
    storyTitle: 'Shareable Year-in-Review Story',
    generateStory: 'Generate Story',
    copyText: 'Copy Shareable Text',
    exportPdf: 'Export PDF'
  },
  hi: {
    brandTag: 'ईमानदार ईयर-इन-रिव्यू एनालिस्ट',
    tabEvidence: '1. सबूत',
    tabReview: '2. समीक्षा',
    tabAsk: '3. पूछें व योजना',
    tabStory: '4. स्टोरी',
    feedback: 'फीडबैक',
    signOut: 'साइन आउट',
    authTitle: 'पूरे साल की उलझन को ईमानदार, सबूत-आधारित समीक्षा में बदलें।',
    authSub: 'जर्नल नोट्स, कैलेंडर (.ics), खर्च CSV या टीम रेट्रो अपलोड करें। हर इनसाइट असली सबूत से जुड़ी है, कम डेटा होने पर सच बताती है, और निजी बातें शेयर की जाने वाली स्टोरी से बाहर रखती है।',
    authPillar1: 'असली सबूत से जुड़े इनसाइट्स',
    authPillar2: 'निष्कर्षों को चुनौती दें व बदलें',
    authPillar3: 'प्राइवेसी-सुरक्षित स्टोरी एक्सपोर्ट',
    continueGoogle: 'Google से जारी रखें',
    continueGuest: 'Guest के रूप में जारी रखें',
    authPrivacy: 'Guest मोड बिना निजी क्रेडेंशियल सेव किए चलता है। स्टोरी बनाने से पहले निजी प्रविष्टियाँ सर्वर पर हटा दी जाती हैं।',
    heroTitle: 'आपका ईमानदार 2026 ईयर इन रिव्यू',
    heroHighlight: 'बिना बनावट, सिर्फ असली सबूत।',
    heroSub: 'अपने जर्नल नोट्स, कैलेंडर (.ics), या खर्च CSV डालें। हम असली पैटर्न, लक्ष्य के अंतर, और एक प्राइवेसी-सुरक्षित स्टोरी तैयार करते हैं।',
    uploadData: 'मेरा डेटा अपलोड करें',
    pasteData: 'नीचे नोट्स पेस्ट करें',
    trustLine: 'स्टोरी बनाने से पहले निजी आइटम सर्वर से हटा दिए जाते हैं। आपका डेटा सुरक्षित है।',
    step1Title: '1. फ़ाइलें डालें (100% निजी)',
    step1Desc: 'जर्नल नोट्स, कैलेंडर एक्सपोर्ट या CSV लॉग।',
    step2Title: '2. असली पैटर्न पहचानें',
    step2Desc: 'सबूत-आधारित पैटर्न, लक्ष्य अंतर और टर्निंग पॉइंट्स।',
    step3Title: '3. शेयर करने योग्य स्टोरी',
    step3Desc: 'प्राइवेसी-सुरक्षित समीक्षा जिसे आप PDF में डाउनलोड कर सकते हैं।',
    addRecords: 'रिकॉर्ड जोड़ें',
    contextTitle: 'समीक्षा संदर्भ व प्राइवेसी गार्ड',
    reviewTitleLbl: 'समीक्षा शीर्षक',
    scopeLbl: 'दायरा',
    goalsLbl: 'आपके लक्ष्य',
    keywordsLbl: 'निजी शब्द (Keywords)',
    addToVault: 'वॉल्ट में जोड़ें',
    analyzeBtn: 'मेरे साल का विश्लेषण करें',
    analyzingBtn: 'विश्लेषण जारी…',
    vaultBarLabel: 'एविडेंस वॉल्ट',
    vaultHint: 'शुरू करने के लिए जर्नल नोट्स, .ics कैलेंडर या .csv लॉग जोड़ें।',
    reportIssue: 'समस्या बताएं',
    clearVault: 'वॉल्ट खाली करें',
    patterns: 'दोहराए जाने वाले पैटर्न',
    turningPoints: 'महत्वपूर्ण मोड़ (Turning Points)',
    blindSpots: 'अंधे बिंदु व कमियाँ',
    askTitle: 'अपने साल के बारे में कुछ भी पूछें',
    askSub: 'हर उत्तर सटीक सबूत देता है और डेटा कम होने पर साफ़ बताता है।',
    planTitle: 'आने वाले साल की व्यावहारिक योजना',
    storyTitle: 'शेयर करने योग्य ईयर-इन-रिव्यू स्टोरी',
    generateStory: 'स्टोरी बनाएं',
    copyText: 'टेक्स्ट कॉपी करें',
    exportPdf: 'PDF डाउनलोड करें'
  }
} as const;

export type I18nKey = keyof typeof DICT.en;

@Injectable({ providedIn: 'root' })
export class I18nService {
  readonly lang = signal<UiLang>(this.readInitial());

  toggle(): void {
    const next: UiLang = this.lang() === 'en' ? 'hi' : 'en';
    this.lang.set(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }

  t(key: I18nKey): string {
    return DICT[this.lang()][key] ?? DICT.en[key];
  }

  private readInitial(): UiLang {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved === 'en' || saved === 'hi') return saved;
    } catch {
      // ignore
    }
    return 'en';
  }
}
