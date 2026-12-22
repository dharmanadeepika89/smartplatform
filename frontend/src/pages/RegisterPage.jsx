import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Lock, GraduationCap, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { LanguageSelector } from '../components/LanguageSelector';
import { TagInput } from '../components/TagInput';
import { ResumeUploader } from '../components/ResumeUploader';

const SKILL_SUGGESTIONS = ['Python', 'JavaScript', 'React', 'SQL', 'Git', 'Machine Learning', 'Flask', 'Figma', 'TypeScript', 'Docker', 'Communication'];
const INTEREST_SUGGESTIONS = ['AI', 'Web Development', 'Hackathons', 'Scholarships', 'Cloud', 'Data Science', 'UI/UX', 'Cybersecurity'];

export function RegisterPage() {
  const { setUser, refreshUnread } = useAuth();
  const { lang, t } = useLanguage();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [verificationState, setVerificationState] = useState(null);
  const [verifyTokenInput, setVerifyTokenInput] = useState('');

  // Optional resume during registration
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeProgress, setResumeProgress] = useState(null);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [uploadedResume, setUploadedResume] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    college: '',
    degree: 'B.Tech',
    branch: 'Computer Science',
    academic_year: 2,
    graduation_year: 2027,
    cgpa: '7.8',
    location: 'Bengaluru',
    skills: ['Python', 'JavaScript', 'Git'],
    interests: ['Web Development', 'AI'],
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.register({
        ...form,
        preferred_language: lang,
        academic_year: Number(form.academic_year),
        graduation_year: Number(form.graduation_year),
        cgpa: form.cgpa === '' ? null : Number(form.cgpa),
      });
      localStorage.setItem('oh_auth_token', res.token);
      setUser(res.user);
      refreshUnread();

      // Upload optional resume if student selected one
      let resumeUploadFailed = false;
      if (resumeFile) {
        setResumeUploading(true);
        setResumeError('');
        try {
          const rUp = await api.uploadResume(resumeFile, {
            scope: 'profile',
            onProgress: (pct) => setResumeProgress(pct),
          });
          setUploadedResume(rUp.resume);
          notify('Account created and resume uploaded securely!', 'success');
        } catch (upErr) {
          resumeUploadFailed = true;
          setResumeError(upErr.message);
          notify(`Account created, but resume upload failed: ${upErr.message}. You can retry below or in Profile.`, 'error');
        } finally {
          setResumeUploading(false);
        }
      }

      if (res.email_verification?.demo_token) {
        setVerificationState(res.email_verification);
        setVerifyTokenInput(res.email_verification.demo_token);
        if (!resumeFile) notify('Account created! Complete email verification below or skip to dashboard.', 'success');
      } else if (!resumeUploadFailed) {
        if (!resumeFile) notify('Account created! Check your email to verify.', 'success');
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyEmail = async () => {
    try {
      const res = await api.verifyEmail(verifyTokenInput);
      setUser(res.user);
      notify('Email verified successfully!', 'success');
      navigate('/dashboard');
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
            <Link to="/login" className="btn btn-outline btn-sm">{t('signIn')}</Link>
          </div>
        </div>
      </header>

      <div style={{ flex: 1, display: 'grid', placeItems: 'center', padding: '28px 16px' }}>
        <div className="card" style={{ width: '100%', maxWidth: 600, padding: 28 }}>
          {verificationState ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <CheckCircle2 size={28} color="#218653" />
                <div>
                  <h1 style={{ fontSize: 22 }}>Account Created — Verify Email</h1>
                  <p className="text-sm text-secondary">Student role assigned securely by the backend.</p>
                </div>
              </div>
              <div className="sample-banner" style={{ marginBottom: 0 }}>
                <span>SMTP email is not configured in local mode. Use this generated verification token to verify now: <strong className="mono">{verificationState.demo_token}</strong></span>
              </div>
              <div className="form-group">
                <label className="form-label">Email Verification Token</label>
                <input className="input mono" value={verifyTokenInput} onChange={(e) => setVerifyTokenInput(e.target.value)} />
              </div>
              {error && <div className="text-sm text-danger">{error}</div>}
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="btn btn-auth" onClick={handleVerifyEmail}>Verify Email & Continue</button>
                <button type="button" className="btn btn-outline" onClick={() => navigate('/dashboard')}>Skip to Dashboard</button>
              </div>
            </div>
          ) : (
            <>
              <h1 style={{ fontSize: 24 }}>{t('registerTitle')}</h1>
              <p className="text-sm text-secondary" style={{ marginTop: 4, marginBottom: 18 }}>
                New accounts are created as <strong>Student</strong> accounts. Admin privileges can only be assigned securely by the backend.
              </p>

              {error && (
                <div style={{ display: 'flex', gap: 8, background: 'var(--danger-soft)', color: 'var(--danger)', border: '1px solid rgba(180,35,24,0.2)', borderRadius: 8, padding: '10px 12px', fontSize: 13, marginBottom: 14 }}>
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Full Name *</label>
                    <div style={{ position: 'relative' }}>
                      <User size={15} color="#697780" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                      <input required className="input" style={{ paddingLeft: 32 }} placeholder="Your full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Email *</label>
                    <div style={{ position: 'relative' }}>
                      <Mail size={15} color="#697780" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                      <input type="email" required className="input" style={{ paddingLeft: 32 }} placeholder="student@college.edu" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                    </div>
                  </div>
                </div>

                <div className="grid-2" style={{ gap: 12 }}>
                  <div className="form-group">
                    <label className="form-label">Password *</label>
                    <div style={{ position: 'relative' }}>
                      <Lock size={15} color="#697780" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                      <input type="password" required minLength={6} className="input" style={{ paddingLeft: 32 }} placeholder="Min 6 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Location</label>
                    <input className="input" placeholder="e.g. Hyderabad, Bengaluru" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">College / University</label>
                  <div style={{ position: 'relative' }}>
                    <GraduationCap size={15} color="#697780" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                    <input className="input" style={{ paddingLeft: 32 }} placeholder="Your institution" value={form.college} onChange={(e) => setForm({ ...form, college: e.target.value })} />
                  </div>
                </div>

                <div className="grid-3" style={{ gap: 10 }}>
                  <div className="form-group">
                    <label className="form-label">Degree</label>
                    <select className="select" value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })}>
                      {['B.Tech', 'B.E.', 'BCA', 'B.Sc', 'M.Tech', 'MCA', 'M.Sc', 'MBA', 'BBA', 'B.Des', 'PhD'].map((d) => <option key={d}>{d}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Branch</label>
                    <input className="input" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Year & CGPA</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <select className="select" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })}>
                        {[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>Y{y}</option>)}
                      </select>
                      <input type="number" step="0.1" min="0" max="10" className="input" placeholder="CGPA" value={form.cgpa} onChange={(e) => setForm({ ...form, cgpa: e.target.value })} />
                    </div>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Skills</label>
                  <TagInput values={form.skills} onChange={(skills) => setForm({ ...form, skills })} suggestions={SKILL_SUGGESTIONS} />
                </div>

                <div className="form-group">
                  <label className="form-label">Interests</label>
                  <TagInput values={form.interests} onChange={(interests) => setForm({ ...form, interests })} suggestions={INTEREST_SUGGESTIONS} />
                </div>

                <div style={{ background: 'var(--ivory)', border: '1px solid var(--border)', borderRadius: 12, padding: 14 }}>
                  <ResumeUploader
                    label="Upload Resume (Optional)"
                    helperText="Upload your resume (Optional) — PDF, DOC, or DOCX · Max size: 200 MB. You can also skip and add it later from your Profile."
                    selectedFile={resumeFile}
                    onFileSelect={(f) => { setResumeFile(f); setResumeError(''); setResumeProgress(null); }}
                    uploadedResume={uploadedResume}
                    uploadProgress={resumeProgress}
                    uploading={resumeUploading}
                    externalError={resumeError}
                  />
                </div>

                <button type="submit" className="btn btn-auth btn-lg" disabled={submitting || resumeUploading}>
                  {resumeUploading ? 'Uploading Resume...' : submitting ? 'Creating Account...' : t('register')} <ArrowRight size={16} />
                </button>
              </form>

              <p className="text-sm text-secondary" style={{ textAlign: 'center', marginTop: 16 }}>
                Already have an account? <Link to="/login" className="fw-700 text-orange">{t('signIn')}</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
