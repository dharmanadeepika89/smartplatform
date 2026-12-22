import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Save, Sparkles, CheckCircle2, GraduationCap, FileText } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { TagInput } from '../components/TagInput';
import { ResumeUploader } from '../components/ResumeUploader';
import { LoadingState } from '../components/UiFeedback';

const SKILL_SUGGESTIONS = [
  'Python', 'JavaScript', 'React', 'SQL', 'Git', 'Machine Learning', 'Scikit-learn',
  'Flask', 'Node.js', 'TypeScript', 'Docker', 'AWS', 'Firebase', 'Data Structures',
  'Figma', 'Power BI', 'Tableau', 'Natural Language Processing', 'Cybersecurity',
  'Communication', 'Research Writing',
];

const INTEREST_SUGGESTIONS = [
  'AI', 'Web Development', 'Hackathons', 'Data Science', 'Cloud', 'UI/UX',
  'Cybersecurity', 'IoT', 'FinTech', 'Sustainability', 'Research', 'Product Management',
];

const ALL_CATEGORIES = ['Internship', 'Hackathon', 'Scholarship', 'Workshop', 'Job'];

export function ProfilePage() {
  const { user, setUser, refreshUnread } = useAuth();
  const { notify } = useToast();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  // Resume management state
  const [profileResume, setProfileResume] = useState(null);
  const [resumeStorage, setResumeStorage] = useState(null);
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeProgress, setResumeProgress] = useState(null);
  const [resumeUploading, setResumeUploading] = useState(false);
  const [resumeError, setResumeError] = useState('');

  const loadResume = async () => {
    try {
      const res = await api.getMyResumes();
      setProfileResume(res.profile_resume || null);
      setResumeStorage(res.storage || null);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    if (user) {
      loadResume();
      setForm({
        name: user.name || '',
        email: user.email || '',
        college: user.college || '',
        degree: user.degree || 'B.Tech',
        branch: user.branch || '',
        academic_year: user.academic_year || 1,
        graduation_year: user.graduation_year || 2027,
        cgpa: user.cgpa ?? '',
        location: user.location || '',
        career_goal: user.career_goal || '',
        bio: user.bio || '',
        skills: user.skills || [],
        interests: user.interests || [],
        preferred_categories: user.preferred_categories || ['Internship', 'Hackathon'],
        reminder_days_before: user.reminder_days_before || 7,
        email_reminders_enabled: user.email_reminders_enabled ?? true,
      });
    }
  }, [user]);

  if (!form) return <LoadingState label="Loading your student profile..." />;

  const completenessFields = [
    form.name, form.college, form.degree, form.branch, form.academic_year,
    form.cgpa !== '' && form.cgpa !== null, form.location, form.skills.length >= 2, form.interests.length >= 1,
  ];
  const completeness = Math.round((completenessFields.filter(Boolean).length / completenessFields.length) * 100);

  const toggleCategory = (cat) => {
    const exists = form.preferred_categories.includes(cat);
    setForm({
      ...form,
      preferred_categories: exists
        ? form.preferred_categories.filter((c) => c !== cat)
        : [...form.preferred_categories, cat],
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        academic_year: Number(form.academic_year),
        graduation_year: Number(form.graduation_year),
        cgpa: form.cgpa === '' ? null : Number(form.cgpa),
        reminder_days_before: Number(form.reminder_days_before),
      };
      const res = await api.updateProfile(payload);
      setUser(res.profile);
      refreshUnread();
      notify(res.message || 'Profile updated!', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadProfileResume = async (fileToUpload = resumeFile) => {
    if (!fileToUpload) return;
    setResumeUploading(true);
    setResumeError('');
    setResumeProgress(0);
    try {
      const res = await api.uploadResume(fileToUpload, {
        scope: 'profile',
        onProgress: (pct) => setResumeProgress(pct),
      });
      setProfileResume(res.resume);
      setResumeFile(null);
      setResumeProgress(null);
      notify(res.message || 'Resume saved securely!', 'success');
    } catch (err) {
      setResumeError(err.message);
      notify(err.message, 'error');
    } finally {
      setResumeUploading(false);
    }
  };

  const handleDownloadResume = async (resMeta) => {
    try {
      const blob = await api.fetchResumeBlob(resMeta.id, false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = resMeta.file_name || 'resume.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteResume = async (resMeta) => {
    if (!window.confirm(`Delete '${resMeta.file_name}' permanently?`)) return;
    try {
      await api.deleteResume(resMeta.id);
      setProfileResume(null);
      notify('Resume deleted.', 'info');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Student Profile</h1>
          <p className="page-subtitle">
            Every change here directly updates your Python ML recommendations, eligibility checks, skill-gap matrix, and deadline reminders.
          </p>
        </div>
        <Link to="/recommendations" className="btn btn-outline btn-sm">
          <Sparkles size={14} /> View Updated Matches
        </Link>
      </div>

      <div className="dash-split">
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Basic & Academic */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 4 }}>
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <GraduationCap size={18} color="#2F786F" /> Personal & Academic Details
              </h2>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="p-name">Full Name *</label>
                <input id="p-name" className="input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="p-email">Email Address</label>
                <input id="p-email" className="input" disabled value={form.email} style={{ background: 'var(--ivory)' }} />
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="p-college">College / University</label>
                <input id="p-college" className="input" placeholder="Your institution name" value={form.college} onChange={(e) => setForm({ ...form, college: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="p-loc">Location / Preferred City</label>
                <input id="p-loc" className="input" placeholder="e.g. Bengaluru, Pune, Remote" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              </div>
            </div>

            <div className="grid-4" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="p-deg">Degree</label>
                <select id="p-deg" className="select" value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })}>
                  {['B.Tech', 'B.E.', 'BCA', 'B.Sc', 'M.Tech', 'MCA', 'M.Sc', 'MBA', 'BBA', 'B.Des', 'PhD'].map((d) => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="p-branch">Branch / Major</label>
                <input id="p-branch" className="input" placeholder="Computer Science" value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="p-year">Academic Year</label>
                <select id="p-year" className="select" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })}>
                  {[1, 2, 3, 4, 5].map((y) => <option key={y} value={y}>Year {y}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="p-cgpa">CGPA (out of 10)</label>
                <input id="p-cgpa" type="number" step="0.01" min="0" max="10" className="input" placeholder="e.g. 8.1" value={form.cgpa} onChange={(e) => setForm({ ...form, cgpa: e.target.value })} />
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="p-grad">Expected Graduation Year</label>
                <input id="p-grad" type="number" min="2024" max="2032" className="input" value={form.graduation_year} onChange={(e) => setForm({ ...form, graduation_year: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="p-goal">Career Goal</label>
                <input id="p-goal" className="input" placeholder="e.g. Full-Stack & AI Engineer" value={form.career_goal} onChange={(e) => setForm({ ...form, career_goal: e.target.value })} />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="p-bio">Short Bio (used in TF-IDF text matching)</label>
              <textarea id="p-bio" className="textarea" placeholder="Describe the projects, roles, or research topics you care about..." value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            </div>
          </section>

          {/* Resume Management Card */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card-header" style={{ marginBottom: 0 }}>
              <div>
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={18} color="#218653" /> Resume Management
                </h2>
                <p className="text-xs text-muted">
                  Upload, preview, download, replace, or delete your resume anytime. Stored securely ({resumeStorage?.label || 'Authenticated Storage'}).
                </p>
              </div>
              <span className="badge badge-neutral">Max 200 MB · PDF/DOC/DOCX</span>
            </div>

            <ResumeUploader
              label="My Profile Resume"
              helperText="Accepted formats: PDF, DOC, DOCX · Max size: 200 MB. Selecting a file lets you preview it before saving."
              selectedFile={resumeFile}
              onFileSelect={(f) => { setResumeFile(f); setResumeError(''); setResumeProgress(null); }}
              uploadedResume={profileResume}
              onDownload={handleDownloadResume}
              onDeleteSaved={handleDeleteResume}
              uploadProgress={resumeProgress}
              uploading={resumeUploading}
              externalError={resumeError}
              onRetry={() => handleUploadProfileResume(resumeFile)}
            />

            {resumeFile && (
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-auth"
                  disabled={resumeUploading}
                  onClick={() => handleUploadProfileResume(resumeFile)}
                >
                  {resumeUploading ? `Uploading (${resumeProgress ?? 0}%)...` : profileResume ? 'Save & Replace Resume' : 'Upload Resume to Profile'}
                </button>
              </div>
            )}
          </section>

          {/* Skills & Interests */}
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <h2 className="card-title">Skills, Interests & Preferences</h2>

            <div className="form-group">
              <label className="form-label">Your Skills ({form.skills.length})</label>
              <TagInput values={form.skills} onChange={(skills) => setForm({ ...form, skills })} placeholder="Type a skill and press Enter" suggestions={SKILL_SUGGESTIONS} />
            </div>

            <div className="form-group">
              <label className="form-label">Your Interests ({form.interests.length})</label>
              <TagInput values={form.interests} onChange={(interests) => setForm({ ...form, interests })} placeholder="Type an interest and press Enter" suggestions={INTEREST_SUGGESTIONS} />
            </div>

            <div className="form-group">
              <label className="form-label">Preferred Opportunity Categories</label>
              <div className="tabs">
                {ALL_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`tab-btn ${form.preferred_categories.includes(cat) ? 'active' : ''}`}
                    onClick={() => toggleCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid-2" style={{ gap: 12 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="p-rem">Deadline Reminder Window (days before)</label>
                <select id="p-rem" className="select" value={form.reminder_days_before} onChange={(e) => setForm({ ...form, reminder_days_before: e.target.value })}>
                  <option value={3}>3 days before</option>
                  <option value={7}>7 days before</option>
                  <option value={14}>14 days before</option>
                  <option value={30}>30 days before</option>
                </select>
              </div>
              <div className="form-group" style={{ justifyContent: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer', marginTop: 18 }}>
                  <input
                    type="checkbox"
                    checked={form.email_reminders_enabled}
                    onChange={(e) => setForm({ ...form, email_reminders_enabled: e.target.checked })}
                    style={{ width: 16, height: 16, accentColor: '#2F786F' }}
                  />
                  <span className="text-sm fw-600">Enable email deadline digest (when SMTP configured)</span>
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
                <Save size={16} /> {saving ? 'Saving Profile...' : 'Save Profile & Recalculate Matches'}
              </button>
            </div>
          </section>
        </form>

        {/* Right Summary Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <div className="card-header">
              <h2 className="card-title">Profile Completeness</h2>
              <span className="mono fw-700 text-teal" style={{ fontSize: 20 }}>{completeness}%</span>
            </div>
            <div className="progress-track" style={{ height: 10, marginBottom: 14 }}>
              <div className="progress-fill" style={{ width: `${completeness}%` }} />
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13.5 }}>
              {[
                { label: 'Name & College added', ok: Boolean(form.name && form.college) },
                { label: 'Degree, Branch & Year set', ok: Boolean(form.degree && form.branch && form.academic_year) },
                { label: 'CGPA entered (for scholarship/job cutoffs)', ok: form.cgpa !== '' && form.cgpa !== null },
                { label: 'At least 2 skills added', ok: form.skills.length >= 2 },
                { label: 'Interests & location specified', ok: form.interests.length >= 1 && Boolean(form.location) },
              ].map((item) => (
                <li key={item.label} style={{ display: 'flex', gap: 8, alignItems: 'center', color: item.ok ? 'var(--teal)' : 'var(--ink-secondary)' }}>
                  <CheckCircle2 size={15} color={item.ok ? '#2F786F' : '#C9C2B3'} />
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card" style={{ background: 'var(--navy)', color: '#fff' }}>
            <h3 style={{ color: '#fff', fontSize: 16 }}>How Your Profile Powers AI</h3>
            <p style={{ color: '#C7D2E0', fontSize: 13.5, marginTop: 8 }}>
              PathFinder vectorizes your skills, interests, degree, branch, career goal, and bio using
              TF-IDF and computes cosine similarity against every active opportunity. It combines that with
              explicit skill overlap, academic eligibility affinity, and location fit.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
              <Link to="/recommendations" className="btn btn-primary btn-sm">See My AI Match Rankings</Link>
              <Link to="/eligibility" className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.1)', color: '#fff' }}>Run Full Eligibility Audit</Link>
              <Link to="/skills" className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.1)', color: '#fff' }}>Analyze Skill Gaps</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
