import React, { useState } from 'react';
import AuthService from '../../services/auth/AuthService';
import Button from '../common/Button';
import { friendlyAuthError as friendlyError } from '../../services/auth/authErrors';
import './AuthModal.css';

interface AuthFormProps {
  /** Called after a successful sign-in or sign-up. */
  onDone?: () => void;
  /** 'page' is the sign-in page every child sees first; 'modal' the pop-up. */
  variant?: 'page' | 'modal';
}

const TEXT = {
  page: {
    login: { title: 'Sign in', subtitle: 'Type your login name (or a grown-up’s email) and your password.' },
    signUp: { title: 'Create an account', subtitle: 'Grown-ups: use your email. A child’s nickname is enough.' },
  },
  modal: {
    login: { title: 'Grown-up sign in', subtitle: 'Grown-ups: sign in to save learning progress across devices.' },
    signUp: {
      title: 'Save your child’s progress',
      subtitle: 'Use a grown-up email. A child’s nickname is enough. Guest progress stays in this browser until you sign in.',
    },
  },
};

/** Sign in with a login name or email, or create an account. */
const AuthForm: React.FC<AuthFormProps> = ({ onDone, variant = 'modal' }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const text = TEXT[variant][isLogin ? 'login' : 'signUp'];

  const switchMode = () => {
    setIsLogin(!isLogin);
    setError('');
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

  return (
    <>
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
            placeholder={isLogin ? 'josiah or you@example.com' : 'you@example.com'}
            autoComplete={isLogin ? 'username' : 'email'}
          />
        </div>

        <div className="form-group">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password" type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="••••••••"
            autoComplete={isLogin ? 'current-password' : 'new-password'}
          />
          {!isLogin && <span className="field-hint">At least 6 characters</span>}
        </div>

        {!isLogin && (
          <div className="form-group">
            <label htmlFor="auth-confirm">Enter password again</label>
            <input
              id="auth-confirm" type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              placeholder="••••••••"
              autoComplete="new-password"
            />
          </div>
        )}

        {error && <div className="auth-error" role="alert">{error}</div>}

        <Button type="submit" variant="primary" fullWidth disabled={loading}>
          {loading ? 'Please wait…' : (isLogin ? 'Log In' : 'Create Account')}
        </Button>
      </form>

      <div className="auth-switch">
        <p>
          {isLogin ? 'New here?' : 'Already have an account?'}
          <button type="button" onClick={switchMode}>
            {isLogin ? 'Create an account' : 'Log in'}
          </button>
        </p>
      </div>
    </>
  );
};

export default AuthForm;
