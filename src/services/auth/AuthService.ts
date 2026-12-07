import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  User as FirebaseUser
} from 'firebase/auth';
import { auth } from '../../config/firebase';
import { useUserStore } from '../../stores/userStore';
import FirebaseSync from '../persistence/FirebaseSync';
import { clearUserData, forgetDeviceUser } from '../persistence/userKeys';
import { refreshPrivateLists } from '../wordLists';
import { loginEmail, loginLabel, KID_LOGIN_DOMAIN } from './childLogin';
import { rememberDeviceProfile } from './deviceProfiles';
import { useAuthStatus, AUTH_CHECK_TIMEOUT_MS } from './authStatus';

/**
 * A friendly first name from an email address, for accounts that never set a
 * display name: "sam.smith@x.com" -> "Sam".
 */
const nameFromEmail = (email?: string | null): string | undefined => {
  const local = (email || '').split('@')[0];
  const first = local.split(/[._\-+0-9]/).filter(Boolean)[0];
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : undefined;
};

export class AuthService {
  static init() {
    // Firebase always reports once, signed in or not. If it somehow doesn't
    // (no connection at all), show the sign-in page rather than a loading
    // screen forever.
    window.setTimeout(() => {
      if (useAuthStatus.getState().status === 'checking') useAuthStatus.getState().setStatus('signedOut');
    }, AUTH_CHECK_TIMEOUT_MS);

    // Keep this device's "Who's learning today?" picture current when a child
    // changes their name or avatar (or their saved one arrives from the server).
    useUserStore.subscribe((state) => {
      const u = state.user;
      if (u && !u.isGuest && u.email) {
        rememberDeviceProfile({ login: loginLabel(u.email), name: u.name, avatar: u.avatar }, { touch: false });
      }
    });

    onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // Read the "admin" custom claim from the ID token. This is the source
        // of truth for admin status — set server-side via scripts/set-admin.mjs
        // and enforced in Firestore security rules.
        let isAdmin = false;
        try {
          const token = await firebaseUser.getIdTokenResult();
          isAdmin = token.claims.admin === true;
        } catch (e) {
          console.error('Could not read auth claims:', e);
        }

        // User is signed in, update store.
        const previous = useUserStore.getState().user;
        // Only carry details forward when they already belong to THIS account.
        // The old code fell back to `user?.name`, which was the guest default —
        // so signing in as anyone kept showing the guest's name ("Ava") unless
        // the Firebase account happened to have a displayName set.
        const sameAccount = !!previous && !previous.isGuest && previous.id === firebaseUser.uid;

        useUserStore.getState().setUser({
          id: firebaseUser.uid,
          name:
            firebaseUser.displayName?.trim() ||
            (sameAccount ? previous!.name : undefined) ||
            nameFromEmail(firebaseUser.email) ||
            'Explorer',
          email: firebaseUser.email || undefined,
          age: sameAccount ? previous!.age : 6,
          avatar: sameAccount ? previous!.avatar : '🧒',
          dailyGoal: sameAccount ? previous!.dailyGoal : 5,
          isGuest: false,
          isAdmin
        });
        // Put them on this device's sign-in page, so next time they just tap their picture.
        if (firebaseUser.email) {
          const signedIn = useUserStore.getState().user;
          rememberDeviceProfile({ login: loginLabel(firebaseUser.email), name: signedIn?.name || '', avatar: signedIn?.avatar });
        }
        // Open the app only once the store holds this child, so nothing renders as a guest.
        useAuthStatus.getState().setStatus('signedIn');
        // Pull the saved progress down FIRST. Uploads are blocked until this
        // finishes, so a fresh login can never overwrite the studied words.
        FirebaseSync.syncFromServer();
        // Word lists that only signed-in children may see (the 2026 School Bee list).
        refreshPrivateLists();
      } else {
        // Nobody is signed in: the app shows the sign-in page (see SignInGate).
        useAuthStatus.getState().setStatus('signedOut');
      }
    });
  }

  static async login(email: string, pass: string) {
    try {
      // A child's login name ("josiah") is turned into the address it was made with.
      const result = await signInWithEmailAndPassword(auth, loginEmail(email), pass);
      return result.user;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  }

  /**
   * Email a grown-up a link to choose a new password. Children's logins have
   * no real mailbox, so a login name is refused here: their grown-up helps.
   */
  static async sendPasswordReset(email: string) {
    const value = email.trim();
    if (!value.includes('@') || value.toLowerCase().endsWith(`@${KID_LOGIN_DOMAIN}`)) {
      throw { code: 'auth/child-login-reset' };
    }
    await sendPasswordResetEmail(auth, value);
  }

  /**
   * Rename the signed-in account so the new name survives a re-login (the
   * store alone would be overwritten from the Firebase profile next time).
   * Safe to call when signed out — it just does nothing.
   */
  static async updateDisplayName(name: string): Promise<void> {
    const current = auth.currentUser;
    if (!current || !name.trim()) return;
    await updateProfile(current, { displayName: name.trim() });
  }

  static async signUp(email: string, pass: string, name?: string) {
    try {
      const result = await createUserWithEmailAndPassword(auth, email, pass);
      // Save the chosen name so it shows up as the display name everywhere.
      if (name && name.trim()) {
        await updateProfile(result.user, { displayName: name.trim() });
        useUserStore.getState().setUser({
          ...(useUserStore.getState().user as any),
          id: result.user.uid,
          name: name.trim(),
          email: result.user.email || undefined,
          isGuest: false,
        });
      }
      // The auth listener can reach syncFromServer before updateProfile has
      // set the display name, so pass the chosen name in explicitly.
      await FirebaseSync.ensureUserDocument(name?.trim());
      return result.user;
    } catch (error) {
      console.error('Sign up error:', error);
      throw error;
    }
  }

  static async logout() {
    try {
      // Make sure the latest progress is safely on the server before we clear
      // the local copy, then forget hydration so the next login re-pulls it.
      await FirebaseSync.syncToServer().catch(() => {})
      await signOut(auth);
      FirebaseSync.resetHydration();
      useUserStore.getState().logout();
      // Everything that was this child's leaves with them. The list lives in
      // one place (userKeys.ts) so a new feature cannot be forgotten here —
      // that is how the buddy came to greet the next child to sign in.
      clearUserData();
      forgetDeviceUser();

      // Force reload to reset all providers and states
      window.location.href = '/';
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  }

  static getCurrentUser(): FirebaseUser | null {
    return auth.currentUser;
  }
}

export default AuthService;
