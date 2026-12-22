import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, KeyRound, Lock, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { LanguageSelector } from '../components/LanguageSelector';

export function ForgotPasswordPage() {
  const { notify } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState('request'); // request | reset | done
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [serverMsg, setServerMsg] = useState('');
  const [demoToken, setDemoToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleRequest = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.forgotPassword(email);
      setServerMsg(res.message);
      if (res.demo_reset_token) {
        setDemoToken(res.demo_reset_token);
        setToken(res.demo_reset_token);
      }
      setStep('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.resetPassword(token, newPassword);
      notify(res.message, 'success');
      setStep('done');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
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
          <LanguageSelector compact />
        </div>
      </header>

      <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '32px 16px' }}>
        <div className="card" style={{ width: '100%', maxWidth: 460, padding: 28 }}>
          <Link to="/login" className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }}>
            <ArrowLeft size={14} /> Back to Login
          </Link>

          {step === 'request' && (
            <form onSubmit={handleRequest} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h1 style={{ fontSize: 23 }}>Forgot Password</h1>
              <p className="text-sm text-secondary">Enter your registered email address to generate a time-limited password reset token.</p>
              {error && <div style={{ display: 'flex', gap: 8, background: 'var(--danger-soft)', color: 'var(--danger)', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}><AlertCircle size={16} /><span>{error}</span></div>}
              <div className="form-group">
                <label className="form-label" htmlFor="fp-email">Email Address</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} color="#697780" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                  <input id="fp-email" type="email" required className="input" style={{ paddingLeft: 34 }} placeholder="you@college.edu" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>
              <button type="submit" className="btn btn-auth btn-lg" disabled={busy}>
                {busy ? 'Generating token...' : 'Send Reset Token'}
              </button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={handleReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h1 style={{ fontSize: 23 }}>Reset Your Password</h1>
              <div className="sample-banner" style={{ marginBottom: 0 }}>
                <span>{serverMsg}{demoToken ? ` Token: ${demoToken}` : ''}</span>
              </div>
              {error && <div style={{ display: 'flex', gap: 8, background: 'var(--danger-soft)', color: 'var(--danger)', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}><AlertCircle size={16} /><span>{error}</span></div>}
              <div className="form-group">
                <label className="form-label">Reset Token</label>
                <div style={{ position: 'relative' }}>
                  <KeyRound size={15} color="#697780" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                  <input required className="input mono" style={{ paddingLeft: 34 }} value={token} onChange={(e) => setToken(e.target.value)} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">New Password (min 6 chars)</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} color="#697780" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                  <input type="password" required minLength={6} className="input" style={{ paddingLeft: 34 }} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
              </div>
              <button type="submit" className="btn btn-auth btn-lg" disabled={busy}>
                {busy ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}

          {step === 'done' && (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center', padding: '12px 0' }}>
              <CheckCircle2 size={38} color="#218653" />
              <h1 style={{ fontSize: 22 }}>Password Updated!</h1>
              <p className="text-sm text-secondary">You can now sign in with your new password.</p>
              <button type="button" className="btn btn-auth" onClick={() => navigate('/login')}>Go to Login</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
