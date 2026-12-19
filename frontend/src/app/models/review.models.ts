export type SourceType =
  | 'JOURNAL'
  | 'CALENDAR'
  | 'EXPENSE_CSV'
  | 'ACTIVITY_CSV'
  | 'PROJECT_LOG'
  | 'RETROSPECTIVE'
  | 'MIXED';

export type EvidenceStrength = 'STRONG' | 'MODERATE' | 'THIN';
export type InsightCategory = 'PATTERN' | 'TURNING_POINT' | 'BLIND_SPOT';

export interface EvidenceItem {
  id: string;
  sourceName: string;
  sourceType: SourceType;
  month: string;
  monthNumber: number;
  dateLabel: string;
  content: string;
  amount: number;
  sentimentScore: number;
  energySignal: number;
  privateItem: boolean;
  tags: string[];
}

export interface ParseResponse {
  items: EvidenceItem[];
  totalEntries: number;
  monthsCovered: number;
  detectedMissingMonths: string[];
}

export interface Insight {
  id: string;
  category: InsightCategory;
  title: string;
  claim: string;
  whyItMatters: string;
  evidenceIds: string[];
  evidenceStrength: EvidenceStrength;
  confidenceScore: number;
  thinEvidenceNote?: string;
  reshapedByUser: boolean;
  originalClaim?: string;
  userChallengeNote?: string;
}

export interface MonthlyMetric {
  monthNumber: number;
  monthLabel: string;
  entryCount: number;
  totalSpend: number;
  avgEnergy: number;
  drainIndex: number;
  sparseData: boolean;
  evidenceIds: string[];
}

export interface PlanAction {
  id: string;
  horizon: string;
  actionType: 'KEEP' | 'STOP' | 'ADJUST';
  title: string;
  description: string;
  successMetric: string;
  groundedInInsightId?: string;
  evidenceIds: string[];
  effortLevel: string;
}

export interface YearPlan {
  headline: string;
  keepList: string[];
  stopList: string[];
  adjustList: string[];
  quarterlyRoadmap: PlanAction[];
}

export interface YearReviewResponse {
  reviewId: string;
  title: string;
  scope: string;
  executiveSummary: string;
  tierUsed: string;
  fallbackUsed: boolean;
  verificationNote: string;
  evidenceCount: number;
  privateCount: number;
  missingMonths: string[];
  monthlyMetrics: MonthlyMetric[];
  patterns: Insight[];
  turningPoints: Insight[];
  blindSpots: Insight[];
  evidence: EvidenceItem[];
  privateKeywords: string[];
  yearAheadPlan: YearPlan;
  generatedAt: string;
}

export interface AskResponse {
  question: string;
  answer: string;
  citedEvidenceIds: string[];
  evidenceStrength: EvidenceStrength;
  thinEvidenceAdmission?: string;
  tierUsed: string;
  fallbackUsed: boolean;
}

export interface ChallengeResponse {
  updatedInsight: Insight;
  updatedPlan: YearPlan;
  acknowledgment: string;
  tierUsed: string;
}

export interface StoryResponse {
  title: string;
  tone: string;
  storyMarkdown: string;
  highlights: string[];
  chapterTitles: string[];
  excludedPrivateCount: number;
  privacyAuditPassed: boolean;
  privacyAuditMessage: string;
  tierUsed: string;
}

export interface TierStatus {
  geminiConfigured: boolean;
  geminiModel: string;
  groqConfigured: boolean;
  groqModel: string;
  deterministicReady: boolean;
  supabaseConfigured: boolean;
  firebaseConfigured: boolean;
  guestModeAllowed: boolean;
}

export interface AuthUser {
  accessType: 'Google' | 'Guest';
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  idToken?: string;
}
