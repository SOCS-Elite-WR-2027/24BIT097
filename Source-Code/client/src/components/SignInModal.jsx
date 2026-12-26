import { useState } from 'react';
import {
  loginUser,
  requestPasswordReset,
  resetPassword,
} from '../api.js';
import { Button, Input, Modal, StatusBanner } from './ui';

export default function SignInModal({ open, onClose, onSignedIn }) {
  const [view, setView] = useState('login'); // 'login' | 'forgot' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);

  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  function switchView(nextView) {
    setView(nextView);
    setError('');
    setInfo('');
  }

  function handleClose() {
    if (loading) return;
    setError('');
    setInfo('');
    setView('login');
    onClose?.();
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }

    setLoading(true);
    setError('');
    setInfo('');
    try {
      const data = await loginUser({
        email: email.trim(),
        password,
        remember,
      });
      setPassword('');
      onSignedIn?.(data.user);
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(event) {
    event.preventDefault();
    if (!email.trim()) {
      setError('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    setError('');
    setInfo('');
    try {
      const data = await requestPasswordReset(email.trim());
      if (data.resetToken) {
        setResetToken(data.resetToken);
        setInfo(
          'Reset code generated (pre-filled below for local testing). Choose a new password to finish.'
        );
      } else {
        setInfo(data.message);
      }
      setView('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start reset.');
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(event) {
    event.preventDefault();
    if (!resetToken.trim()) {
      setError('Please enter the reset code.');
      return;
    }
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');
    setInfo('');
    try {
      const data = await resetPassword({
        token: resetToken.trim(),
        newPassword,
      });
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setPassword('');
      setView('login');
      setInfo(data.message || 'Password updated. Please sign in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  }

  const title =
    view === 'login'
      ? 'Sign in to CareConnect'
      : view === 'forgot'
      ? 'Reset your password'
      : 'Choose a new password';

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      footer={
        view === 'login' ? (
          <>
            <Button variant="ghost" disabled={loading} onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="signin-form"
              loading={loading}
            >
              Sign In
            </Button>
          </>
        ) : view === 'forgot' ? (
          <>
            <Button
              variant="ghost"
              disabled={loading}
              onClick={() => switchView('login')}
            >
              Back to Sign In
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="forgot-form"
              loading={loading}
            >
              Send Reset Code
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              disabled={loading}
              onClick={() => switchView('login')}
            >
              Back to Sign In
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="reset-form"
              loading={loading}
            >
              Update Password
            </Button>
          </>
        )
      }
    >
      {error && <StatusBanner tone="error">{error}</StatusBanner>}
      {info && <StatusBanner tone="info">{info}</StatusBanner>}

      {view === 'login' && (
        <form
          id="signin-form"
          className="ds-reg-form"
          onSubmit={handleLogin}
          noValidate
        >
          <Input
            label="Email address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            autoComplete="email"
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            required
            autoComplete="current-password"
          />
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem',
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.875rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Remember me for 30 days
            </label>
            <button
              type="button"
              className="ds-btn ds-btn--ghost ds-btn--sm"
              onClick={() => switchView('forgot')}
            >
              Forgot password?
            </button>
          </div>
          <p className="ds-field__hint">
            Demo admin login: <code>admin@careconnect.org</code> / <code>Admin!2026</code>
          </p>
        </form>
      )}

      {view === 'forgot' && (
        <form
          id="forgot-form"
          className="ds-reg-form"
          onSubmit={handleForgot}
          noValidate
        >
          <p className="ds-subtitle">
            Enter your account email and we will generate a single-use reset code
            valid for 15 minutes.
          </p>
          <Input
            label="Email address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </form>
      )}

      {view === 'reset' && (
        <form
          id="reset-form"
          className="ds-reg-form"
          onSubmit={handleReset}
          noValidate
        >
          <Input
            label="Reset code"
            value={resetToken}
            onChange={(e) => setResetToken(e.target.value)}
            placeholder="Paste reset code"
            required
          />
          <Input
            label="New password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="At least 8 characters"
            required
            autoComplete="new-password"
          />
          <Input
            label="Confirm new password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Repeat new password"
            required
            autoComplete="new-password"
          />
        </form>
      )}
    </Modal>
  );
}
