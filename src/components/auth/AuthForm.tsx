import React, { useEffect, useRef, useState } from 'react';
import AuthService from '../../services/auth/AuthService';
import Button from '../common/Button';
import ReadAloud from '../common/ReadAloud';
import { friendlyAuthError as friendlyError } from '../../services/auth/authErrors';
import {
  DeviceProfile,
  forgetDeviceProfile,
  getDeviceProfiles,
} from '../../services/auth/deviceProfiles';
import './AuthModal.css';

interface AuthFormProps {
  /** Called after a successful sign-in or sign-up. */
  onDone?: () => void;
  /** 'page' is the sign-in page every child sees first; 'modal' the pop-up. */
  variant?: 'page' | 'modal';
}

const TEXT = {
  page: {
    login: { title: 'Sign in', subtitle: 'Type your login name and your password.' },
    signUp: { title: 'Create a family account', subtitle: 'For grown-ups: use your email. Your child’s nickname is enough.' },
  },
  modal: {
    login: { title: 'Grown-up sign in', subtitle: 'Grown-ups: sign in to save learning progress across devices.' },
    signUp: {
      title: 'Save your child’s progress',
      subtitle: 'Use a grown-up email. A child’s nickname is enough. Guest progress stays in this browser until you sign in.',
    },
  },
};

/** A password box with a big Show / Hide button, so a child can check what they typed. */
const PasswordField: React.FC<{
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
  hint?: string;
}> = ({ id, label, value, onChange, autoComplete, autoFocus, hint }) => {
  const [shown, setShown] = useState(false);
  return (
    <div className="form-group">
      <label htmlFor={id}>{label}</label>
      <div className="password-wrap">
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
        />
        <button
          type="button"
          className="password-toggle"
          aria-pressed={shown}
          aria-label={shown ? 'Hide password' : 'Show password'}
          onClick={() => setShown(!shown)}
        >
          {shown ? '🙈 Hide' : '👀 Show'}
        </button>
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
};

type Step = 'pick' | 'password' | 'form' | 'forgot';

/** Sign in with a login name or email, or create an account. */
const AuthForm: React.FC<AuthFormProps> = ({ onDone, variant = 'modal' }) => {
  // On the sign-in page, children who have used this device before just tap their picture.
  const [profiles, setProfiles] = useState<DeviceProfile[]>(() => (variant === 'page' ? getDeviceProfiles() : []));
  const [step, setStep] = useState<Step>(profiles.length > 0 ? 'pick' : 'form');
  const [chosen, setChosen] = useState<DeviceProfile | null>(null);
  const [removing, setRemoving] = useState(false);
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const text = TEXT[variant][isLogin ? 'login' : 'signUp'];

  useEffect(() => {
    if (variant !== 'page') return;
    const refresh = () => setProfiles(getDeviceProfiles());
    window.addEventListener('deviceProfilesUpdated', refresh);
    return () => window.removeEventListener('deviceProfilesUpdated', refresh);
  }, [variant]);

  const go = (next: Step) => {
    setStep(next);
    setError('');
    setNotice('');
    setPassword('');
    setConfirm('');
  };

  const pick = (profile: DeviceProfile) => {
    setChosen(profile);
    setEmail(profile.login);
    go('password');
  };

  const someoneElse = () => {
    setChosen(null);
    setEmail('');
    setIsLogin(true);
    go('form');
  };

  const backToPictures = () => {
    setChosen(null);
    setEmail('');
    setRemoving(false);
    go(profiles.length > 0 ? 'pick' : 'form');
  };

  const remove = (profile: DeviceProfile) => {
    forgetDeviceProfile(profile.login);
    const left = getDeviceProfiles();
    setProfiles(left);
    if (left.length === 0) {
      setRemoving(false);
      go('form');
    }
  };

  const forgot = () => {
    setResetEmail(email.includes('@') ? email.trim() : '');
    go('forgot');
  };

  const switchMode = () => {
    setIsLogin(!isLogin);
    setError('');
    setNotice('');
    setConfirm('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Client-side checks give instant, friendly feedback before hitting Firebase.
    if (!isLogin) {
      if (password.length < 6) {
        setError('Please pick a password with at least 6 characters.');
        return;
      }
      if (password !== confirm) {
        setError('The two passwords don\'t match. Please try again.');
        return;
      }
    }

    setLoading(true);
    try {
      if (isLogin) {
        await AuthService.login(email, password);
      } else {
        await AuthService.signUp(email, password, name);
      }
      onDone?.();
    } catch (err: any) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const sendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await AuthService.sendPasswordReset(resetEmail);
      setNotice(`We sent a link to ${resetEmail.trim()}. Open it to choose a new password, then come back and sign in.`);
    } catch (err: any) {
      setError(friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [error]);

  const errorBox = error && (
    <div className="auth-error" role="alert" ref={errorRef}>
      {error}
    </div>
  );

  const submitLabel = loading ? 'Signing in… 🐝' : 'Log In';

  if (step === 'pick') {
    return (
      <div className="auth-step">
        <h2>Who’s learning today?</h2>
        <p className="auth-subtitle">
          {removing ? 'Tap ✕ to take a name off this device. Their account and stars stay safe.' : 'Tap your picture.'}
        </p>
        <ReadAloud text="Who's learning today? Tap your picture." label="Hear this" />
        <ul className="profile-grid">
          {profiles.map((p) => (
            <li key={p.login}>
              {removing ? (
                <button
                  type="button"
                  className="profile-tile profile-removing"
                  onClick={() => remove(p)}
                  aria-label={`Take ${p.name} off this device`}
                >
                  <span className="profile-avatar" aria-hidden>{p.avatar}</span>
                  <span className="profile-name">{p.name}</span>
                  <span className="profile-x" aria-hidden>✕</span>
                </button>
              ) : (
                <button type="button" className="profile-tile" onClick={() => pick(p)}>
                  <span className="profile-avatar" aria-hidden>{p.avatar}</span>
                  <span className="profile-name">{p.name}</span>
                </button>
              )}
            </li>
          ))}
          {!removing && (
            <li>
              <button type="button" className="profile-tile profile-new" onClick={someoneElse}>
                <span className="profile-avatar" aria-hidden>➕</span>
                <span className="profile-name">Someone else</span>
              </button>
            </li>
          )}
        </ul>
        <div className="auth-switch">
          <button type="button" onClick={() => setRemoving(!removing)}>
            {removing ? 'Done' : 'Remove a name'}
          </button>
        </div>
      </div>
    );
  }

  if (step === 'password' && chosen) {
    return (
      <div className="auth-step">
        <div className="profile-hello">
          <span className="profile-avatar profile-avatar-big" aria-hidden>{chosen.avatar}</span>
          <h2>Hi {chosen.name}!</h2>
          <p className="auth-subtitle">Type your password, then tap Log In.</p>
        </div>
        <form onSubmit={handleSubmit}>
          <PasswordField
            id="auth-password"
            label="Your password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            autoFocus
          />
          {errorBox}
          <Button type="submit" variant="primary" fullWidth disabled={loading || !password}>
            {submitLabel}
          </Button>
        </form>
        <div className="auth-links">
          <button type="button" onClick={backToPictures}>← Not {chosen.name}?</button>
          <button type="button" onClick={forgot}>Forgot your password?</button>
        </div>
      </div>
    );
  }

  if (step === 'forgot') {
    return (
      <div className="auth-step">
        <h2>Forgot your password?</h2>
        <div className="forgot-box">
          <p>
            <strong>🧒 Children:</strong> ask the grown-up who made your login. They were given your password when
            they made it.
          </p>
        </div>
        <form onSubmit={sendReset}>
          <p className="auth-subtitle">
            <strong>Grown-ups:</strong> we can email you a link to choose a new password.
          </p>
          <div className="form-group">
            <label htmlFor="auth-reset-email">Grown-up email</label>
            <input
              id="auth-reset-email"
              type="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              required
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>
          {errorBox}
          {notice && <div className="auth-notice" role="status">{notice}</div>}
          <Button type="submit" variant="secondary" fullWidth disabled={loading}>
            {loading ? 'Sending…' : 'Email me a link'}
          </Button>
        </form>
        <div className="auth-links">
          <button type="button" onClick={chosen ? () => go('password') : () => go('form')}>← Back to sign in</button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-step">
      <h2>{text.title}</h2>
      <p className="auth-subtitle">{text.subtitle}</p>

      <form onSubmit={handleSubmit}>
        {!isLogin && (
          <div className="form-group">
            <label htmlFor="auth-name">Child’s nickname</label>
            <input
              id="auth-name" type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. Ava"
              autoFocus
            />
          </div>
        )}

        <div className="form-group">
          <label htmlFor="auth-email">{isLogin ? 'Login name or email' : 'Grown-up email'}</label>
          <input
            id="auth-email" type={isLogin ? 'text' : 'email'}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder={isLogin ? 'e.g. josiah' : 'you@example.com'}
            autoComplete={isLogin ? 'username' : 'email'}
          />
          {isLogin && <span className="field-hint">Grown-ups can type their email here.</span>}
        </div>

        <PasswordField
          id="auth-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete={isLogin ? 'current-password' : 'new-password'}
          hint={isLogin ? undefined : 'At least 6 characters'}
        />

        {!isLogin && (
          <PasswordField
            id="auth-confirm"
            label="Enter password again"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
          />
        )}

        {errorBox}

        <Button type="submit" variant="primary" fullWidth disabled={loading}>
          {isLogin ? submitLabel : loading ? 'Please wait…' : 'Create Account'}
        </Button>
      </form>

      {isLogin && (
        <div className="auth-links">
          {profiles.length > 0 && variant === 'page' && (
            <button type="button" onClick={backToPictures}>← Back to pictures</button>
          )}
          <button type="button" onClick={forgot}>Forgot your password?</button>
        </div>
      )}

      <div className="auth-switch">
        <p>
          {isLogin ? 'New family?' : 'Already have an account?'}
          <button type="button" onClick={switchMode}>
            {isLogin ? 'Create an account' : 'Log in'}
          </button>
        </p>
      </div>
    </div>
  );
};

export default AuthForm;
