
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';

type Mode = 'forgot' | 'reset' | 'verify';

export function AccountRecoveryPage({ mode }: { mode: Mode }) {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const title = mode === 'forgot'
    ? 'Forgot Password'
    : mode === 'reset'
      ? 'Reset Password'
      : 'Verify Email';

  const submit = async (requestCode = false) => {
    setMessage('');
    setBusy(true);

    try {
      if (mode === 'forgot') {
        const result = await apiFetch(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email: email.trim() })
          }
        );
        setMessage(result.message);
        setDone(true);
      } else if (mode === 'reset') {
        if (password !== confirm) {
          throw new Error('Passwords do not match.');
        }

        if (password.length < 12 ||
            new TextEncoder().encode(password).length > 72) {
          throw new Error('Use at least 12 characters and at most 72 UTF-8 bytes.');
        }

        await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            token: token.trim(),
            new_password: password
          })
        });

        setToken('');
        setPassword('');
        setConfirm('');
        sessionStorage.removeItem('kaval_auth_token');
        setMessage('Password reset successfully. Sign in again.');
        setDone(true);
      } else if (requestCode) {
        await apiFetch('/api/auth/email-verification/request', {
          method: 'POST'
        });
        setMessage('Verification email accepted by SMTP.');
      } else {
        await apiFetch('/api/auth/email-verification/confirm', {
          method: 'POST',
          body: JSON.stringify({ token: token.trim() })
        });
        setToken('');
        setMessage('Email verified successfully.');
        setDone(true);
      }
    } catch (error: any) {
      setMessage(error.message || 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full rounded-lg border border-[#70505A] bg-[#21171B] px-4 py-3 text-[#FFF8E7]';
  const button = 'w-full rounded-lg bg-[#A50021] px-4 py-3 font-semibold text-white disabled:opacity-50';

  return (
    <main className="min-h-screen grid place-items-center bg-[#100B0D] p-5 text-[#FFF8E7]">
      <section className="w-full max-w-md rounded-2xl border border-[#590014] bg-[#21171B] p-7 shadow-xl">

        <img
          src="/brand/kaval-icon.png"
          alt="KAVAL AI"
          className="mx-auto mb-4 h-20 w-20 object-contain"
        />

        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-widest text-[#FFD700]">
            K A V A L  A I
          </h1>
          <p className="mt-2 text-xs tracking-wider">
            INTELLIGENCE ? SECURITY ? JUSTICE
          </p>
          <h2 className="my-6 text-xl font-bold">{title}</h2>
        </div>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {mode === 'forgot' && (
            <label className="block space-y-2">
              <span>Registered email</span>
              <input
                className={field}
                type="email"
                required
                maxLength={128}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </label>
          )}

          {mode === 'verify' && !done && (
            <button
              type="button"
              disabled={busy}
              className="w-full rounded-lg bg-[#FFD700] p-3 font-semibold text-[#100B0D]"
              onClick={() => void submit(true)}
            >
              Send Verification Code
            </button>
          )}

          {mode !== 'forgot' && !done && (
            <label className="block space-y-2">
              <span>Code received by email</span>
              <input
                className={field}
                required
                minLength={32}
                maxLength={128}
                autoComplete="one-time-code"
                value={token}
                onChange={(e) => setToken(e.target.value)}
              />
            </label>
          )}

          {mode === 'reset' && !done && (
            <>
              <label className="block space-y-2">
                <span>New password</span>
                <input
                  className={field}
                  type="password"
                  required
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              <label className="block space-y-2">
                <span>Confirm password</span>
                <input
                  className={field}
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            </>
          )}

          {!done && (
            <button className={button} disabled={busy} type="submit">
              {busy ? 'Processing...' : mode === 'forgot'
                ? 'Send Recovery Code'
                : mode === 'reset'
                  ? 'Reset Password'
                  : 'Confirm Verification'}
            </button>
          )}

          {message && (
            <p role="status" className="rounded-lg border border-[#70505A] p-3 text-sm">
              {message}
            </p>
          )}
        </form>

        <div className="mt-6 space-y-3 text-center text-sm text-[#FFD700]">
          {mode === 'forgot' && (
            <Link className="block" to="/reset-password">
              Already have a recovery code?
            </Link>
          )}
          <a className="block" href={mode === 'verify' ? '/profile' : '/login'}>
            {mode === 'verify' ? 'Back to Profile' : 'Back to Login'}
          </a>
        </div>
      </section>
    </main>
  );
}
