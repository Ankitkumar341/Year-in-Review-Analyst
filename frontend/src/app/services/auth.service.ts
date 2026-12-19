import { Injectable, signal } from '@angular/core';
import { AuthUser } from '../models/review.models';
import { environment } from '../../environments/environment';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';

const STORAGE_KEY = 'yearlens_session_v1';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<AuthUser | null>(this.restoreSession());
  readonly authError = signal<string>('');
  readonly loading = signal<boolean>(false);

  private firebaseApp: FirebaseApp | null = null;

  constructor() {
    this.initAuthListener();
  }

  get isFirebaseConfigured(): boolean {
    const cfg = environment.firebase;
    return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId);
  }

  private ensureFirebaseApp(): FirebaseApp {
    if (!this.firebaseApp) {
      this.firebaseApp = getApps().length ? getApps()[0] : initializeApp(environment.firebase);
    }
    return this.firebaseApp;
  }

  private initAuthListener(): void {
    if (!this.isFirebaseConfigured) return;
    try {
      const auth = getAuth(this.ensureFirebaseApp());
      onAuthStateChanged(auth, async (fbUser) => {
        if (!fbUser) return;
        try {
          const idToken = await fbUser.getIdToken();
          const refreshed: AuthUser = {
            accessType: 'Google',
            uid: fbUser.uid,
            displayName: fbUser.displayName || 'Google User',
            email: fbUser.email || '',
            photoURL: fbUser.photoURL || undefined,
            idToken
          };
          this.setSession(refreshed);
        } catch {
          // keep restored session state if token refresh fails transiently
        }
      });
    } catch {
      // ignore initialization failure in offline/test environments
    }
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
      const auth = getAuth(this.ensureFirebaseApp());
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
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
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        this.authError.set(
          `Domain "${host}" is not authorized in Firebase Console. Add it under Authentication → Settings → Authorized domains, or continue as Guest.`
        );
      } else if (code === 'auth/popup-blocked') {
        this.authError.set('Sign-in popup was blocked by your browser. Allow popups for this site and retry.');
      } else if (code === 'auth/popup-closed-by-user') {
        this.authError.set('Sign-in popup was closed before completing login.');
      } else if (code === 'auth/operation-not-allowed') {
        this.authError.set('Google Sign-In provider is disabled in Firebase Console. Enable it under Authentication → Sign-in method.');
      } else {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed. Please retry or continue as Guest.';
        this.authError.set(msg);
      }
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
