import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Lock, Mail, User, GraduationCap, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TagInput } from '../components/TagInput';

const SKILL_SUGGESTIONS = ['Python', 'JavaScript', 'React', 'SQL', 'Git', 'Machine Learning', 'Flask', 'Figma', 'TypeScript', 'Docker', 'Data Structures', 'Communication'];
const INTEREST_SUGGESTIONS = ['AI', 'Web Development', 'Hackathons', 'Scholarships', 'Cloud', 'Data Science', 'UI/UX', 'Cybersecurity', 'IoT'];

export function AuthPage() {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const { login, register } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    password: '',
    college: '',
    degree: 'B.Tech',
    branch: 'Computer Science',
    academic_year: 3,
    graduation_year: 2027,
    cgpa: '7.8',
    location: 'Bengaluru',
    skills: ['Python', 'JavaScript', 'Git'],
    interests: ['Web Development', 'AI'],
  });

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(loginForm.email, loginForm.password);
      notify('Welcome back to PathFinder!', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setSubmitting(true);
    try {
      await login('demo@opportunityhub.edu', 'Demo@1234');
      notify('Signed in with the Demo Student account.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await register({
        ...regForm,
        academic_year: Number(regForm.academic_year),
        graduation_year: Number(regForm.graduation_year),
        cgpa: regForm.cgpa ? Number(regForm.cgpa) : null,
      });
      notify('Account created! Personalized recommendations are ready.', 'success');
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--ivory)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
      {/* Left Brand Panel */}
      <div style={{ background: 'var(--navy)', color: '#fff', padding: '48px 40px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 32 }}>
        <div>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark">PF</div>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 19, color: '#fff' }}>PathFinder</span>
          </Link>
          <h1 style={{ color: '#fff', fontSize: 34, marginTop: 42, lineHeight: 1.15 }}>
            Your personalized launchpad for internships, hackathons & scholarships.
          </h1>
          <p style={{ color: '#C7D2E0', marginTop: 14, fontSize: 15, maxWidth: '46ch' }}>
            Create your student profile once and unlock AI-ranked matches, exact eligibility checks,
            skill-gap insights, deadline alerts, and unified application tracking.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 32 }}>
            {[
              'Real Python TF-IDF ML recommendations tailored to your skills',
              'Transparent eligibility check with missing-requirement explanations',
              'Automated scam, expiry & duplicate detection on every listing',
            ].map((text) => (
              <div key={text} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', color: '#E7ECF2', fontSize: 14 }}>
                <CheckCircle2 size={17} color="#6DD3C5" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#FFB092' }}>
            Quick Evaluator Access
          </div>
          <p style={{ fontSize: 13, color: '#CFD8E3', marginTop: 6 }}>
            Want to test the complete journey immediately? Use the seeded Demo Student account:
            <span className="mono" style={{ display: 'block', color: '#fff', marginTop: 4, fontSize: 12.5 }}>
              demo@opportunityhub.edu / Demo@1234
            </span>
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ marginTop: 12 }}
            onClick={handleDemoLogin}
            disabled={submitting}
          >
            One-Click Demo Student Sign In <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Right Form Panel */}
      <div style={{ padding: '40px 28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="card" style={{ width: '100%', maxWidth: 520, padding: 28 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, background: 'var(--ivory)', padding: 5, borderRadius: 10, marginBottom: 22 }}>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'login' ? 'btn-navy' : 'btn-ghost'}`}
              onClick={() => { setMode('login'); setError(''); }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'register' ? 'btn-navy' : 'btn-ghost'}`}
              onClick={() => { setMode('register'); setError(''); }}
            >
              Register Student
            </button>
          </div>

          {error && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: 'var(--danger-soft)', color: 'var(--danger)', border: '1px solid rgba(180,35,24,0.2)', borderRadius: 8, padding: '10px 12px', fontSize: 13.5, marginBottom: 16 }}>
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
              <div>
                <h2 style={{ fontSize: 22 }}>Welcome back</h2>
                <p className="text-secondary text-sm" style={{ marginTop: 3 }}>Sign in to view your matches, deadlines, and applications.</p>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="login-email">Email Address</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} color="#667387" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    id="login-email"
                    type="email"
                    required
                    className="input"
                    style={{ paddingLeft: 35 }}
                    placeholder="you@college.edu"
                    value={loginForm.email}
                    onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="login-password">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} color="#667387" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    id="login-password"
                    type="password"
                    required
                    className="input"
                    style={{ paddingLeft: 35 }}
                    placeholder="Enter your password"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting} style={{ marginTop: 6 }}>
                {submitting ? 'Signing in...' : 'Sign In'} <ArrowRight size={16} />
              </button>
              <button type="button" className="btn btn-outline" onClick={handleDemoLogin} disabled={submitting}>
                Try Demo Student Account
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div>
                <h2 style={{ fontSize: 22 }}>Create Student Profile</h2>
                <p className="text-secondary text-sm" style={{ marginTop: 3 }}>These academic details immediately drive your AI recommendations & eligibility checks.</p>
              </div>
              <div className="grid-2" style={{ gap: 12 }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-name">Full Name *</label>
                  <div style={{ position: 'relative' }}>
                    <User size={15} color="#667387" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                    <input id="reg-name" required className="input" style={{ paddingLeft: 32 }} placeholder="Priya Nair" value={regForm.name} onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-email">Email *</label>
                  <input id="reg-email" type="email" required className="input" placeholder="priya@college.edu" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} />
                </div>
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-pw">Password *</label>
                  <input id="reg-pw" type="password" required minLength={6} className="input" placeholder="Min 6 characters" value={regForm.password} onChange={(e) => setRegForm({ ...regForm, password: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-loc">Preferred Location</label>
                  <input id="reg-loc" className="input" placeholder="e.g. Bengaluru, Remote" value={regForm.location} onChange={(e) => setRegForm({ ...regForm, location: e.target.value })} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="reg-college">College / University</label>
                <div style={{ position: 'relative' }}>
                  <GraduationCap size={15} color="#667387" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                  <input id="reg-college" className="input" style={{ paddingLeft: 32 }} placeholder="Enter your institution name" value={regForm.college} onChange={(e) => setRegForm({ ...regForm, college: e.target.value })} />
                </div>
              </div>

              <div className="grid-3" style={{ gap: 10 }}>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-deg">Degree</label>
                  <select id="reg-deg" className="select" value={regForm.degree} onChange={(e) => setRegForm({ ...regForm, degree: e.target.value })}>
                    {['B.Tech', 'B.E.', 'BCA', 'B.Sc', 'M.Tech', 'MCA', 'M.Sc', 'MBA', 'BBA', 'B.Des', 'PhD'].map((d) => <option key={d}>{d}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-branch">Branch</label>
                  <input id="reg-branch" className="input" value={regForm.branch} onChange={(e) => setRegForm({ ...regForm, branch: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label" htmlFor="reg-year">Year / CGPA</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select id="reg-year" className="select" value={regForm.academic_year} onChange={(e) => setRegForm({ ...regForm, academic_year: e.target.value })}>
                      {[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>Y{y}</option>)}
                    </select>
                    <input type="number" step="0.1" min="0" max="10" className="input" placeholder="CGPA" value={regForm.cgpa} onChange={(e) => setRegForm({ ...regForm, cgpa: e.target.value })} />
                  </div>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Skills</label>
                <TagInput values={regForm.skills} onChange={(skills) => setRegForm({ ...regForm, skills })} placeholder="Add skill & press Enter" suggestions={SKILL_SUGGESTIONS} />
              </div>

              <div className="form-group">
                <label className="form-label">Interests</label>
                <TagInput values={regForm.interests} onChange={(interests) => setRegForm({ ...regForm, interests })} placeholder="Add interest & press Enter" suggestions={INTEREST_SUGGESTIONS} />
              </div>

              <button type="submit" className="btn btn-primary btn-lg" disabled={submitting} style={{ marginTop: 4 }}>
                {submitting ? 'Creating account...' : 'Register & See My Matches'} <ArrowRight size={16} />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
