import React from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuthStatus } from '../../services/auth/authStatus';
import AuthForm from './AuthForm';
import './SignInGate.css';

const DEV_GUEST = 'dev_guest';

/**
 * In local development only, `?guest` opens the app without signing in, for
 * the rest of the tab's life. The live site never allows it.
 */
export const devGuestAllowed = (): boolean => {
  if (!import.meta.env.DEV) return false;
  try {
    if (new URLSearchParams(window.location.search).has('guest')) sessionStorage.setItem(DEV_GUEST, '1');
    return sessionStorage.getItem(DEV_GUEST) === '1';
  } catch {
    return false;
  }
};

/** The page everyone sees until they sign in. */
export const SignInPage: React.FC = () => {
  const { world } = useTheme();
  return (
    <div className="signin-page">
      <div className="signin-hero">
        <div className="signin-mascot" aria-hidden>{world.mascot}</div>
        <h1>Welcome to BrightHive!</h1>
        <p>Sign in so your stars, words and prizes are saved just for you.</p>
      </div>
      <div className="signin-card auth-modal-content">
        <AuthForm variant="page" />
      </div>
      <p className="signin-help">
        New child? A grown-up can make them a login in <strong>Settings → For grown-ups → Add a child</strong>.
      </p>
    </div>
  );
};

/** A quiet moment while Firebase says who is signed in. */
export const SignInChecking: React.FC = () => {
  const { world } = useTheme();
  return (
    <div className="signin-page signin-checking" role="status" aria-label="Loading">
      <div className="signin-mascot" aria-hidden>{world.mascot}</div>
      <p className="signin-help">Getting things ready…</p>
    </div>
  );
};

/**
 * Nothing in the app opens until someone is signed in, so every child's
 * learning is saved to their own account and tracked there.
 */
const SignInGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const status = useAuthStatus((s) => s.status);
  if (status === 'signedIn' || devGuestAllowed()) return <>{children}</>;
  if (status === 'checking') return <SignInChecking />;
  return <SignInPage />;
};

export default SignInGate;
