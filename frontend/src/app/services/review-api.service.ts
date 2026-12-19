import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AskResponse,
  ChallengeResponse,
  EvidenceItem,
  ParseResponse,
  SourceType,
  StoryResponse,
  TierStatus,
  YearReviewResponse
} from '../models/review.models';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class ReviewApiService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = environment.apiBaseUrl;
  private aiStatus$?: Observable<TierStatus>;

  private headers(): HttpHeaders {
    const u = this.auth.user();
    if (u?.accessType === 'Google' && u.idToken) {
      return new HttpHeaders({
        Authorization: `Bearer ${u.idToken}`
      });
    }
    return new HttpHeaders({
      'X-Guest-Mode': 'true',
      'X-Guest-Id': u?.uid || 'anonymous'
    });
  }

  getAiStatus(): Observable<TierStatus> {
    // Share a single in-flight/resolved status call across subscribers to avoid duplicate requests
    if (!this.aiStatus$) {
      this.aiStatus$ = this.http.get<TierStatus>(`${this.baseUrl}/ai-status`).pipe(
        shareReplay({ bufferSize: 1, refCount: false })
      );
    }
    return this.aiStatus$;
  }

  parseContent(rawText: string, sourceName: string, sourceType: SourceType, startIndex: number): Observable<ParseResponse> {
    return this.http.post<ParseResponse>(
      `${this.baseUrl}/parse?startIndex=${startIndex}`,
      { rawText, sourceName, sourceType },
      { headers: this.headers() }
    );
  }

  analyze(payload: {
    title: string;
    scope: string;
    evidence: EvidenceItem[];
    privateKeywords: string[];
    userGoals: string;
  }): Observable<YearReviewResponse> {
    return this.http.post<YearReviewResponse>(
      `${this.baseUrl}/analyze`,
      payload,
      { headers: this.headers() }
    );
  }

  ask(reviewId: string, question: string): Observable<AskResponse> {
    return this.http.post<AskResponse>(
      `${this.baseUrl}/ask`,
      { reviewId, question },
      { headers: this.headers() }
    );
  }

  challenge(reviewId: string, insightId: string, challengeText: string): Observable<ChallengeResponse> {
    return this.http.post<ChallengeResponse>(
      `${this.baseUrl}/challenge`,
      { reviewId, insightId, challengeText },
      { headers: this.headers() }
    );
  }

  generateStory(payload: {
    reviewId: string;
    tone: 'PERSONAL' | 'TEAM' | 'PUBLIC';
    extraPrivateIds: string[];
    extraPrivateKeywords: string[];
  }): Observable<StoryResponse> {
    return this.http.post<StoryResponse>(
      `${this.baseUrl}/story`,
      payload,
      { headers: this.headers() }
    );
  }

  localizeBrief(lang: string, text: string): Observable<{ lang: string; script: string; tierUsed: string }> {
    return this.http.post<{ lang: string; script: string; tierUsed: string }>(
      `${this.baseUrl}/brief`,
      { lang, text },
      { headers: this.headers() }
    );
  }

  synthesizeVoiceBrief(lang: string, text: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/tts`, {
      params: { lang, text },
      headers: this.headers(),
      responseType: 'blob'
    });
  }
}
