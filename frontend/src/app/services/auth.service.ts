import { Injectable, signal } from '@angular/core';
import { AuthUser } from '../models/review.models';
import { environment } from '../../environments/environment';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';

const STORAGE_KEY = 'yearlens_session_v1';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<AuthUser | null>(this.restoreSession());
  readonly authError = signal<string>('');
  readonly loading = signal<boolean>(false);

  private firebaseApp: FirebaseApp | null = null;

  get isFirebaseConfigured(): boolean {
    const cfg = environment.firebase;
    return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId);
  }

  async signInWithGoogle(): Promise<void> {
    this.authError.set('');
    this.loading.set(true);
    try {
      if (!this.isFirebaseConfigured) {
        this.authError.set(
          'Google Sign-In requires Firebase web config in environment.ts. Use "Continue as Guest" to explore immediately.'
        );
        return;
      }
      if (!this.firebaseApp) {
        this.firebaseApp = getApps().length ? getApps()[0] : initializeApp(environment.firebase);
      }
      const auth = getAuth(this.firebaseApp);
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();
      const nextUser: AuthUser = {
        accessType: 'Google',
        uid: result.user.uid,
        displayName: result.user.displayName || 'Google User',
        email: result.user.email || '',
        photoURL: result.user.photoURL || undefined,
        idToken
      };
      this.setSession(nextUser);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed. Please retry or continue as Guest.';
      this.authError.set(msg);
    } finally {
      this.loading.set(false);
    }
  }

  continueAsGuest(): void {
    this.authError.set('');
    const guestId = 'g_' + Math.random().toString(36).slice(2, 10);
    const guestUser: AuthUser = {
      accessType: 'Guest',
      uid: guestId,
      displayName: 'Guest Explorer',
      email: ''
    };
    this.setSession(guestUser);
  }

  async logout(): Promise<void> {
    try {
      if (this.firebaseApp && this.user()?.accessType === 'Google') {
        await signOut(getAuth(this.firebaseApp));
      }
    } catch {
      // ignore sign-out error on stale session
    }
    this.user.set(null);
    localStorage.removeItem(STORAGE_KEY);
  }

  private setSession(user: AuthUser): void {
    this.user.set(user);
    const safeToStore: AuthUser = { ...user, idToken: undefined };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safeToStore));
  }

  private restoreSession(): AuthUser | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AuthUser;
      return parsed?.uid ? parsed : null;
    } catch {
      return null;
    }
  }
}
