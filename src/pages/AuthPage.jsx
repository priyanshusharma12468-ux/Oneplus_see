import { motion, useReducedMotion } from 'framer-motion';
import { Eye, Lock, Mail, User } from 'lucide-react';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { OseeLogo } from '../components/OseeLogo.jsx';
import { useAuth } from '../context/authContextValue.js';
import { useNotifications } from '../hooks/useNotifications.js';
import { pageVariants } from '../utils/motion.js';

export default function AuthPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const { signIn, signUp, isSupabaseConfigured, enableGuestPreview } = useAuth();
  const { notify } = useNotifications();

  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const destination = location.state?.from || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signIn({ email, password });
        notify({ title: 'Welcome back', type: 'success' });
        navigate(destination, { replace: true });
      } else {
        const res = await signUp({ email, password, fullName });
        if (res?.requiresEmailConfirmation) {
          notify({
            title: 'Check your email',
            message: 'Confirm your email address before signing in.',
            type: 'info',
          });
          setMode('login');
        } else {
          notify({ title: 'Account created', type: 'success' });
          navigate(destination, { replace: true });
        }
      }
    } catch (err) {
      const msg = err?.message || 'Authentication failed.';
      if (msg.toLowerCase().includes('failed to fetch')) {
        setError(
          'Could not reach the authentication server. Check that your Supabase URL in .env.local or your backend server (http://localhost:4000) is running.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreview = () => {
    enableGuestPreview();
    navigate(destination, { replace: true });
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        background: 'var(--bg-page)',
      }}
    >
      <motion.div
        className="card"
        style={{ width: '100%', maxWidth: 420, padding: 26, display: 'flex', flexDirection: 'column', gap: 18 }}
        variants={prefersReducedMotion ? undefined : pageVariants}
        initial={prefersReducedMotion ? false : 'initial'}
        animate="animate"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <OseeLogo size={32} />
          <h1 style={{ fontSize: 22, fontWeight: 650, marginTop: 4 }}>
            {mode === 'login' ? 'Sign in to Luminous AI' : 'Create your Luminous AI account'}
          </h1>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Access private visual scans, multi-agent analysis, and persistent conversation history.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className={`btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`btn ${mode === 'register' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('register')}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-fullname" style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Full Name
              </label>
              <div style={{ position: 'relative' }}>
                <User size={15} color="var(--text-tertiary)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  id="auth-fullname"
                  type="text"
                  className="input-field"
                  style={{ paddingLeft: 36 }}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Mercer"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="auth-email" style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Email
            </label>
            <div style={{ position: 'relative' }}>
              <Mail size={15} color="var(--text-tertiary)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                id="auth-email"
                type="email"
                required
                className="input-field"
                style={{ paddingLeft: 36 }}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
          </div>

          <div>
            <label htmlFor="auth-password" style={{ fontSize: 12.5, fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={15} color="var(--text-tertiary)" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                className="input-field"
                style={{ paddingLeft: 36 }}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
          </div>

          {error && (
            <p role="alert" style={{ fontSize: 13, color: 'var(--accent-danger)' }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: 4 }}>
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
          </button>
        </form>

        {!isSupabaseConfigured && (
          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <p style={{ fontSize: 12.5, color: 'var(--text-tertiary)' }}>
              Supabase client environment variables are not set yet. You can inspect the UI locally
              without fabricated AI analysis.
            </p>
            <button type="button" className="btn btn-secondary" onClick={handlePreview}>
              <Eye size={15} />
              <span>Explore Local UI Preview</span>
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
