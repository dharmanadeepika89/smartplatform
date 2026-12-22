import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Bookmark, BookmarkCheck, Calendar, MapPin, Wallet, Clock,
  ExternalLink, CheckCircle2, XCircle, AlertTriangle, ShieldCheck, Sparkles,
  TrendingUp, Briefcase, X, Flag, Globe,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import {
  ApplicationStatusBadge, CategoryBadge, DeadlineBadge, EligibilityBadge,
  MatchPill, TimelineStatusBadge, VerificationBadge,
} from '../components/StatusBadge';
import { ResumeUploader, formatFileSize } from '../components/ResumeUploader';
import { ErrorState, LoadingState, SampleDataBanner } from '../components/UiFeedback';

export function OpportunityDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshUnread } = useAuth();
  const { lang, t } = useLanguage();
  const { notify } = useToast();

  const [detail, setDetail] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [mlEngine, setMlEngine] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [applyStatus, setApplyStatus] = useState('Applied');
  const [applyNotes, setApplyNotes] = useState('');
  const [applying, setApplying] = useState(false);

  // Resume upload state for mandatory Internship & Job applications
  const [profileResume, setProfileResume] = useState(null);
  const [useSavedResume, setUseSavedResume] = useState(false);
  const [applyResumeFile, setApplyResumeFile] = useState(null);
  const [applyResumeProgress, setApplyResumeProgress] = useState(null);
  const [applyResumeUploading, setApplyResumeUploading] = useState(false);
  const [applyResumeError, setApplyResumeError] = useState('');

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Suspicious fee / scam wording');
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getOpportunity(id, lang);
      setDetail(res.opportunity);
      setAlternatives(res.alternatives || []);
      setMlEngine(res.ml_engine || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, lang]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (user && showApplyModal) {
      api.getMyResumes()
        .then((res) => {
          setProfileResume(res.profile_resume || null);
          setUseSavedResume(false);
        })
        .catch(() => {});
    }
  }, [user, showApplyModal]);

  const handleToggleSave = async () => {
    if (!user) {
      notify('Login to bookmark opportunities.', 'info');
      navigate('/login');
      return;
    }
    try {
      if (detail.is_saved) {
        await api.unsaveOpportunity(detail.id);
        notify('Bookmark removed.', 'info');
      } else {
        await api.saveOpportunity(detail.id);
        notify('Saved! Deadline alert enabled.', 'success');
        refreshUnread();
      }
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const requiresResume =
    detail &&
    ['internship', 'job'].includes((detail.category || '').toLowerCase()) &&
    applyStatus !== 'Saved';

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    setApplyResumeError('');

    let chosenResumeId = detail?.application?.resume_id || null;

    if (requiresResume) {
      if (useSavedResume && profileResume) {
        chosenResumeId = profileResume.id;
      } else if (applyResumeFile) {
        setApplyResumeUploading(true);
        setApplyResumeProgress(0);
        try {
          const upRes = await api.uploadResume(applyResumeFile, {
            scope: 'application',
            opportunityId: detail.id,
            onProgress: (pct) => setApplyResumeProgress(pct),
          });
          chosenResumeId = upRes.resume.id;
        } catch (upErr) {
          setApplyResumeError(upErr.message);
          setApplyResumeUploading(false);
          notify(upErr.message, 'error');
          return;
        } finally {
          setApplyResumeUploading(false);
        }
      } else if (!chosenResumeId) {
        setApplyResumeError(`Please upload a valid resume (PDF, DOC, or DOCX, max 200 MB) to apply for this ${detail.category}.`);
        return;
      }
    } else if (applyResumeFile) {
      // Optional resume on Hackathons / Workshops / Scholarships
      setApplyResumeUploading(true);
      setApplyResumeProgress(0);
      try {
        const upRes = await api.uploadResume(applyResumeFile, {
          scope: 'application',
          opportunityId: detail.id,
          onProgress: (pct) => setApplyResumeProgress(pct),
        });
        chosenResumeId = upRes.resume.id;
      } catch (upErr) {
        setApplyResumeError(upErr.message);
        setApplyResumeUploading(false);
        return;
      } finally {
        setApplyResumeUploading(false);
      }
    }

    setApplying(true);
    try {
      const res = await api.createApplication({
        opportunity_id: detail.id,
        status: applyStatus,
        notes: applyNotes,
        resume_id: chosenResumeId,
      });
      notify(res.message, 'success');
      setShowApplyModal(false);
      setApplyResumeFile(null);
      setApplyResumeProgress(null);
      setUseSavedResume(false);
      refreshUnread();
      load();
    } catch (err) {
      if (err.data?.resume_required) {
        setApplyResumeError(err.message);
      }
      notify(err.message, 'error');
    } finally {
      setApplying(false);
    }
  };

  const handleReportSubmit = async (e) => {
    e.preventDefault();
    setReporting(true);
    try {
      const res = await api.reportOpportunity(detail.id, { reason: reportReason, details: reportDetails });
      notify(res.message, 'success');
      setShowReportModal(false);
      setReportDetails('');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setReporting(false);
    }
  };

  if (loading) return <LoadingState label="Loading opportunity details & verification audit..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!detail) return null;

  const { verification, eligibility, match_breakdown } = detail;

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <Link to="/opportunities" className="btn btn-ghost btn-sm">
          <ArrowLeft size={15} /> Back to Opportunities
        </Link>
      </div>

      {detail.is_sample && (
        <SampleDataBanner text="This is a clearly labeled sample listing for demonstration purposes (not externally verified). Do not submit personal financial information or assume the example URL is a real live posting." />
      )}

      {/* Header Card */}
      <div className="card" style={{ marginBottom: 20, padding: 26 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 360px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 10 }}>
              <CategoryBadge category={detail.category} label={detail.localized_category} />
              <TimelineStatusBadge status={detail.timeline_status} label={detail.localized_timeline_status} />
              <VerificationBadge status={detail.verification_status} label={detail.verification_label} />
              <DeadlineBadge daysLeft={detail.days_left} deadline={detail.deadline} />
              {eligibility && <EligibilityBadge status={eligibility.status} />}
              {detail.application && <ApplicationStatusBadge status={detail.application.status} />}
            </div>
            <h1 style={{ fontSize: 27, fontWeight: 800 }}>{detail.title}</h1>
            <p className="text-secondary" style={{ fontSize: 15, marginTop: 4 }}>
              {detail.organization} · <strong>{detail.source_platform}</strong>
            </p>
            {detail.translation_source === 'curated_dictionary' && (
              <div className="text-xs text-teal" style={{ marginTop: 5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Globe size={12} /> Translated to {lang.toUpperCase()} (technical terms preserved)
              </div>
            )}

            <div className="opp-meta" style={{ marginTop: 14, fontSize: 13.5 }}>
              <span className="opp-meta-item"><MapPin size={15} /> {detail.location} · {detail.mode}</span>
              <span className="opp-meta-item"><Wallet size={15} /> {detail.stipend_or_reward}</span>
              <span className="opp-meta-item"><Clock size={15} /> {detail.duration}</span>
              {detail.start_date && <span className="opp-meta-item"><Calendar size={15} /> {t('startDate')}: {detail.start_date}</span>}
              {detail.end_date && <span className="opp-meta-item"><Calendar size={15} /> {t('endDate')}: {detail.end_date}</span>}
              <span className="opp-meta-item"><Calendar size={15} /> {t('deadline')}: <strong>{detail.deadline}</strong></span>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, alignItems: 'flex-end' }}>
            {detail.match_percentage !== null && detail.match_percentage !== undefined && (
              <MatchPill percent={detail.match_percentage} />
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className={`btn ${detail.is_saved ? 'btn-navy' : 'btn-outline'}`} onClick={handleToggleSave}>
                {detail.is_saved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                {detail.is_saved ? t('saved') : t('save')}
              </button>
              {user ? (
                <button type="button" className="btn btn-auth" onClick={() => setShowApplyModal(true)}>
                  <Briefcase size={16} /> {detail.application ? 'Update Status' : t('applyNow')}
                </button>
              ) : (
                <Link to="/login" className="btn btn-auth">
                  Login to Apply & Check
                </Link>
              )}
            </div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              {detail.source_url && (
                <a href={detail.source_url} target="_blank" rel="noopener noreferrer" className="text-xs fw-700 text-teal" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Original source ({detail.source_platform}) <ExternalLink size={12} />
                </a>
              )}
              {user && (
                <button type="button" className="btn btn-ghost btn-sm text-danger" style={{ padding: '2px 6px' }} onClick={() => setShowReportModal(true)}>
                  <Flag size={13} /> {t('reportListing')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="dash-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="card">
            <h2 className="card-title" style={{ marginBottom: 10 }}>About This Opportunity</h2>
            <p className="text-secondary" style={{ lineHeight: 1.7 }}>{detail.description}</p>
            {detail.responsibilities?.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <h3 style={{ fontSize: 14.5, marginBottom: 8 }}>Key Responsibilities & Submission Steps</h3>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {detail.responsibilities.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
            )}

            <div style={{ marginTop: 18, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <h3 style={{ fontSize: 13.5, marginBottom: 7 }}>Required Skills</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(detail.required_skills || []).map((sk) => {
                    const matched = eligibility?.matched_skills?.some((m) => m.toLowerCase() === sk.toLowerCase());
                    return <span key={sk} className={`badge ${matched ? 'badge-teal' : 'badge-neutral'}`}>{matched ? '✓ ' : ''}{sk}</span>;
                  })}
                </div>
              </div>
              <div>
                <h3 style={{ fontSize: 13.5, marginBottom: 7 }}>Preferred Skills</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {(detail.preferred_skills || []).length === 0 ? (
                    <span className="text-xs text-muted">None specified</span>
                  ) : (
                    detail.preferred_skills.map((sk) => <span key={sk} className="badge badge-neutral">{sk}</span>)
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Eligibility Breakdown */}
          {eligibility && (
            <section className="card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Eligibility Check Verdict</h2>
                  <p className="text-xs text-secondary">{eligibility.summary}</p>
                </div>
                <EligibilityBadge status={eligibility.status} />
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Criterion</th>
                      <th>Required</th>
                      <th>Your Profile</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eligibility.checks.map((c) => (
                      <tr key={c.criterion}>
                        <td>
                          <div className="fw-600">{c.criterion}</div>
                          <div className="text-xs text-muted">{c.explanation}</div>
                        </td>
                        <td className="text-sm">{c.required}</td>
                        <td className="text-sm">{c.student_value}</td>
                        <td>
                          {c.passed ? (
                            <span className="badge badge-teal"><CheckCircle2 size={12} /> Pass</span>
                          ) : (
                            <span className="badge badge-danger"><XCircle size={12} /> Gap</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!eligibility.eligible && (
                <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link to={`/skills?opportunity=${detail.id}`} className="btn btn-teal btn-sm">
                    <TrendingUp size={14} /> View Skill Gap Roadmap
                  </Link>
                  <Link to={`/eligibility?opportunity=${detail.id}`} className="btn btn-outline btn-sm">
                    See Full Eligibility Comparison
                  </Link>
                </div>
              )}
            </section>
          )}

          {/* Verification Audit */}
          {verification && (
            <section className="card">
              <div className="card-header">
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <ShieldCheck size={17} color="#2F786F" /> Verification & Safety Audit
                </h2>
                <VerificationBadge status={verification.verification_status} label={verification.verification_label} />
              </div>
              <div className="text-xs text-muted" style={{ marginBottom: 12 }}>
                Source: <strong>{detail.source_name || 'Unspecified'}</strong> · Last updated: <span className="mono">{detail.last_updated || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {verification.checks?.map((c) => (
                  <div
                    key={c.check}
                    style={{
                      display: 'flex',
                      gap: 9,
                      alignItems: 'flex-start',
                      padding: '8px 11px',
                      borderRadius: 8,
                      background: 'var(--ivory)',
                      fontSize: 13,
                    }}
                  >
                    {c.status === 'pass' && <CheckCircle2 size={16} color="#2F786F" style={{ flexShrink: 0, marginTop: 1 }} />}
                    {c.status === 'warn' && <AlertTriangle size={16} color="#B54708" style={{ flexShrink: 0, marginTop: 1 }} />}
                    {c.status === 'fail' && <XCircle size={16} color="#B42318" style={{ flexShrink: 0, marginTop: 1 }} />}
                    <div>
                      <strong>{c.check}:</strong> <span className="text-secondary">{c.detail}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right Sidebar: Match Breakdown + Alternatives */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {match_breakdown && (
            <section className="card">
              <div className="card-header">
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Sparkles size={17} color="#F16A3B" /> AI Match Breakdown
                </h2>
                <MatchPill percent={detail.match_percentage} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                {[
                  { label: 'Skill Overlap (36% wt)', val: match_breakdown.skills_score, cls: '' },
                  { label: `TF-IDF Similarity (24% wt · cos=${match_breakdown.tfidf_raw_cosine})`, val: match_breakdown.tfidf_similarity_score, cls: 'navy' },
                  { label: 'Interests Alignment (16% wt)', val: match_breakdown.interests_score, cls: 'orange' },
                  { label: 'Education Affinity (14% wt)', val: match_breakdown.education_score, cls: '' },
                  { label: 'Location / Mode Fit (10% wt)', val: match_breakdown.location_score, cls: 'navy' },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span className="text-secondary">{bar.label}</span>
                      <span className="mono fw-700">{bar.val}%</span>
                    </div>
                    <div className="progress-track">
                      <div className={`progress-fill ${bar.cls}`} style={{ width: `${bar.val}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted" style={{ marginTop: 12 }}>
                Engine: <span className="mono">{mlEngine || 'python-tfidf'}</span>
              </p>
            </section>
          )}

          {alternatives.length > 0 && (
            <section className="card">
              <h2 className="card-title" style={{ marginBottom: 10 }}>
                {eligibility && !eligibility.eligible ? 'Eligible Alternatives For You' : 'Similar Eligible Opportunities'}
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {alternatives.map((alt) => (
                  <Link
                    key={alt.id}
                    to={`/opportunities/${alt.id}`}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      border: '1px solid var(--border)',
                      background: 'var(--ivory)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="text-sm fw-700" style={{ color: 'var(--navy)' }}>{alt.title}</div>
                      <div className="text-xs text-secondary">{alt.category} · Due {alt.deadline}</div>
                    </div>
                    <MatchPill percent={alt.match_percentage} />
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Apply & Track Modal */}
      {showApplyModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: 480 }}>
            <div className="modal-header">
              <div>
                <h2 style={{ fontSize: 19 }}>Log & Track Application</h2>
                <p className="text-xs text-muted">{detail.title}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowApplyModal(false)}><X size={18} /></button>
            </div>
            <div className="sample-banner" style={{ marginBottom: 14 }}>
              <span>
                PathFinder logs your application progress locally and sets deadline alerts. Always complete your official submission on the organization&apos;s verified portal.
              </span>
            </div>
            <form onSubmit={handleApplySubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Tracking Status</label>
                <select className="select" value={applyStatus} onChange={(e) => { setApplyStatus(e.target.value); setApplyResumeError(''); }}>
                  {['Saved', 'Applied', 'Under Review', 'Shortlisted', 'Selected', 'Rejected'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Mandatory Resume Section for Internships & Jobs */}
              <div style={{ background: 'var(--ivory)', border: `1px solid ${requiresResume ? '#23364D' : 'var(--border)'}`, borderRadius: 10, padding: 13, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {profileResume && (
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12.5, cursor: 'pointer', padding: '7px 9px', background: 'var(--white)', borderRadius: 8, border: '1px solid var(--border)' }}>
                    <input
                      type="checkbox"
                      checked={useSavedResume}
                      onChange={(e) => {
                        setUseSavedResume(e.target.checked);
                        if (e.target.checked) {
                          setApplyResumeFile(null);
                          setApplyResumeError('');
                        }
                      }}
                      style={{ marginTop: 2, accentColor: '#218653' }}
                    />
                    <span>
                      <strong>Use my saved profile resume:</strong> {profileResume.file_name} ({formatFileSize(profileResume.file_size)})
                    </span>
                  </label>
                )}

                {!useSavedResume && (
                  <ResumeUploader
                    label={requiresResume ? 'Upload Your Resume (Required)' : 'Upload Your Resume (Optional)'}
                    helperText={
                      requiresResume
                        ? `Upload Resume (Required) — Mandatory for ${detail.category} applications. PDF, DOC, or DOCX · Max 200 MB.`
                        : 'Optional attachment — PDF, DOC, or DOCX · Max 200 MB.'
                    }
                    required={Boolean(requiresResume)}
                    selectedFile={applyResumeFile}
                    onFileSelect={(f) => { setApplyResumeFile(f); setApplyResumeError(''); setApplyResumeProgress(null); }}
                    uploadProgress={applyResumeProgress}
                    uploading={applyResumeUploading}
                    externalError={applyResumeError}
                  />
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Notes / Reference ID (optional)</label>
                <textarea className="textarea" style={{ minHeight: 70 }} placeholder="e.g. Resume v3 uploaded, referral requested..." value={applyNotes} onChange={(e) => setApplyNotes(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowApplyModal(false)} disabled={applyResumeUploading || applying}>Cancel</button>
                <button type="submit" className="btn btn-auth" disabled={applying || applyResumeUploading}>
                  {applyResumeUploading
                    ? `Uploading Resume (${applyResumeProgress ?? 0}%)...`
                    : applying
                      ? 'Submitting Application...'
                      : 'Submit & Track Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Listing Modal */}
      {showReportModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <div>
                <h2 style={{ fontSize: 19 }}>Report Opportunity</h2>
                <p className="text-xs text-muted">Sent directly to Administrators for review</p>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowReportModal(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleReportSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Reason</label>
                <select className="select" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                  <option>Suspicious fee / scam wording</option>
                  <option>Expired or closed deadline</option>
                  <option>Broken or incorrect source link</option>
                  <option>Duplicate listing</option>
                  <option>Inaccurate eligibility details</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Additional Details</label>
                <textarea className="textarea" required placeholder="Explain what looks wrong so an admin can verify quickly..." value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowReportModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-danger-outline" disabled={reporting}>
                  {reporting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
