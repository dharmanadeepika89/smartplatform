import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, ArrowRight, AlertCircle, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { LanguageSelector } from '../components/LanguageSelector';
import { api } from '../services/api';

export function LoginPage() {
  const { login } = useAuth();
  const { t } = useLanguage();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const doLogin = async (loginEmail, loginPassword) => {
    setError('');
    setSubmitting(true);
    try {
      const user = await login(loginEmail, loginPassword);
      notify(`Welcome, ${user.name}!`, 'success');
      navigate(user.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    try {
      await api.googleSignIn();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--ivory)', display: 'flex', flexDirection: 'column' }}>
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark">PF</div>
            <strong style={{ fontFamily: 'var(--font-display)', fontSize: 17, color: 'var(--navy)' }}>PathFinder</strong>
          </Link>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <LanguageSelector compact />
            <Link to="/register" className="btn btn-auth btn-sm">{t('register')}</Link>
          </div>
        </div>
      </header>

      <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '32px 16px' }}>
        <div className="card" style={{ width: '100%', maxWidth: 460, padding: 28 }}>
          <h1 style={{ fontSize: 24 }}>{t('loginTitle')}</h1>
          <p className="text-sm text-secondary" style={{ marginTop: 4, marginBottom: 20 }}>
            Sign in with your student or administrator credentials.
          </p>

          {error && (
            <div style={{ display: 'flex', gap: 8, background: 'var(--danger-soft)', color: 'var(--danger)', border: '1px solid rgba(180,35,24,0.2)', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={(e) => { e.preventDefault(); doLogin(email, password); }} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-group">
              <label className="form-label" htmlFor="l-email">Email Address</label>
              <div style={{ position: 'relative' }}>
                <Mail size={15} color="#697780" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                <input id="l-email" type="email" required className="input" style={{ paddingLeft: 34 }} placeholder="you@college.edu" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="form-label" htmlFor="l-pass">Password</label>
                <Link to="/forgot-password" className="text-xs fw-600 text-orange">{t('forgotPassword')}</Link>
              </div>
              <div style={{ position: 'relative' }}>
                <Lock size={15} color="#697780" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                <input id="l-pass" type="password" required className="input" style={{ paddingLeft: 34 }} placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
            </div>
            <button type="submit" className="btn btn-auth btn-lg" disabled={submitting}>
              {submitting ? 'Signing in...' : t('signIn')} <ArrowRight size={16} />
            </button>
          </form>

          <button type="button" className="btn btn-outline" style={{ width: '100%', marginTop: 10 }} onClick={handleGoogle}>
            Continue with Google (Firebase Auth)
          </button>

          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="text-xs fw-700 text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Quick Demo Access
            </div>
            <button type="button" className="btn btn-navy btn-sm" onClick={() => doLogin('demo@opportunityhub.edu', 'Demo@1234')} disabled={submitting}>
              Demo Student Login (demo@opportunityhub.edu)
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => doLogin('admin@opportunityhub.edu', 'Admin@1234')} disabled={submitting}>
              <Shield size={14} /> Demo Admin Login (admin@opportunityhub.edu)
            </button>
          </div>

          <p className="text-sm text-secondary" style={{ textAlign: 'center', marginTop: 18 }}>
            New student? <Link to="/register" className="fw-700 text-orange">{t('register')}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
