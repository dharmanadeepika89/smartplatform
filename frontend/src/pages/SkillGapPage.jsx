import { useCallback, useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { TrendingUp, CheckCircle2, PlusCircle, Clock, BookOpen, Code2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ErrorState, LoadingState } from '../components/UiFeedback';

const CATEGORIES = ['All', 'Internship', 'Hackathon', 'Scholarship', 'Workshop', 'Job'];

export function SkillGapPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { setUser } = useAuth();
  const { notify } = useToast();

  const [opportunityId, setOpportunityId] = useState(searchParams.get('opportunity') || '');
  const [category, setCategory] = useState('All');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addingSkill, setAddingSkill] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.skillGap({
        opportunityId,
        category: opportunityId ? '' : category,
      });
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [opportunityId, category]);

  useEffect(() => { load(); }, [load]);

  const handleOppChange = (id) => {
    setOpportunityId(id);
    if (id) {
      setSearchParams({ opportunity: id }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleMarkLearned = async (skillName) => {
    setAddingSkill(skillName);
    try {
      const res = await api.markSkillLearned(skillName);
      setUser(res.profile);
      notify(res.message, 'success');
      load();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setAddingSkill('');
    }
  };

  if (loading) return <LoadingState label="Analyzing skill demand & learning gaps..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const {
    scope,
    opportunities_analyzed,
    progress_percent,
    matched_count,
    missing_count,
    matched_skills,
    missing_skills,
    target_breakdown,
    available_opportunities,
  } = data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Skill Gap Analysis</h1>
          <p className="page-subtitle">
            Compare your current profile skills against opportunity requirements, discover high-demand missing skills, and mark skills learned to watch your readiness climb.
          </p>
        </div>
        <Link to="/profile" className="btn btn-outline btn-sm">Edit Full Skill List</Link>
      </div>

      {/* Scope Controls */}
      <div className="card" style={{ marginBottom: 20, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
        <div className="tabs">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={`tab-btn ${!opportunityId && category === c ? 'active' : ''}`}
              onClick={() => {
                setCategory(c);
                handleOppChange('');
              }}
            >
              {c}
            </button>
          ))}
        </div>

        <select
          className="select"
          style={{ width: 'auto', minWidth: 260, maxWidth: '100%' }}
          value={opportunityId}
          onChange={(e) => handleOppChange(e.target.value)}
          aria-label="Analyze a specific opportunity"
        >
          <option value="">Or analyze a specific opportunity...</option>
          {(available_opportunities || []).map((o) => (
            <option key={o.id} value={o.id}>
              {o.title} ({o.category})
            </option>
          ))}
        </select>
      </div>

      {/* Readiness Summary */}
      <div className="card" style={{ marginBottom: 20, background: 'var(--navy)', color: '#fff', padding: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#8AE5D8' }}>
              Skill Readiness · {scope}
            </div>
            <h2 style={{ color: '#fff', fontSize: 28, marginTop: 6 }}>
              {progress_percent}% Match Coverage
            </h2>
            <p style={{ color: '#C7D2E0', fontSize: 13.5, marginTop: 4 }}>
              Analyzed {opportunities_analyzed} listing(s) · <strong>{matched_count}</strong> acquired · <strong>{missing_count}</strong> missing skills.
            </p>
          </div>
          <div style={{ width: '100%', maxWidth: 320 }}>
            <div className="progress-track" style={{ height: 12, background: 'rgba(255,255,255,0.16)' }}>
              <div className="progress-fill" style={{ width: `${progress_percent}%`, background: '#49B8A8' }} />
            </div>
          </div>
        </div>
      </div>

      {target_breakdown && (
        <div className="grid-2" style={{ marginBottom: 20 }}>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 10 }}>Target Required Skills</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {target_breakdown.required_matched.map((s) => (
                <span key={s} className="badge badge-teal"><CheckCircle2 size={12} /> {s}</span>
              ))}
              {target_breakdown.required_missing.map((s) => (
                <span key={s} className="badge badge-danger">Missing: {s}</span>
              ))}
            </div>
          </div>
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 10 }}>Target Preferred Skills</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {target_breakdown.preferred_matched.map((s) => (
                <span key={s} className="badge badge-teal"><CheckCircle2 size={12} /> {s}</span>
              ))}
              {target_breakdown.preferred_missing.map((s) => (
                <span key={s} className="badge badge-warn">Bonus: {s}</span>
              ))}
              {target_breakdown.preferred_matched.length === 0 && target_breakdown.preferred_missing.length === 0 && (
                <span className="text-xs text-muted">No extra preferred skills listed.</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Missing Skills Learning Roadmap */}
      <section style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
          <h2 style={{ fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={19} color="#F16A3B" /> Prioritized Missing Skills & Learning Topics
          </h2>
          <span className="badge badge-neutral">Curated study guides</span>
        </div>

        {missing_skills.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 32 }}>
            <CheckCircle2 size={32} color="#2F786F" style={{ marginBottom: 8 }} />
            <h3>Zero skill gaps in this scope!</h3>
            <p className="text-secondary text-sm">You already cover all required and preferred skills evaluated here.</p>
          </div>
        ) : (
          <div className="grid-2">
            {missing_skills.map((item) => (
              <article key={item.skill} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 5 }}>
                      <span className={`badge ${item.priority === 'High' ? 'badge-orange' : item.priority === 'Medium' ? 'badge-warn' : 'badge-neutral'}`}>
                        {item.priority} Priority
                      </span>
                      <span className="badge badge-neutral">{item.category}</span>
                    </div>
                    <h3 style={{ fontSize: 17 }}>{item.skill}</h3>
                    <p className="text-xs text-muted">
                      Appears in {item.opportunity_count} listing(s) ({item.required_by} required) ·{' '}
                      <Clock size={11} style={{ verticalAlign: 'middle' }} /> ~{item.est_hours} hrs
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-teal btn-sm"
                    disabled={addingSkill === item.skill}
                    onClick={() => handleMarkLearned(item.skill)}
                  >
                    <PlusCircle size={14} /> {addingSkill === item.skill ? 'Adding...' : 'Mark Learned'}
                  </button>
                </div>

                <div style={{ background: 'var(--ivory)', borderRadius: 9, padding: '10px 12px' }}>
                  <div className="text-xs fw-700" style={{ color: 'var(--navy)', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <BookOpen size={13} /> Recommended Topics
                  </div>
                  <ul style={{ margin: 0, paddingLeft: 17, fontSize: 12.5, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {item.learning_topics.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </div>

                <div className="text-xs text-secondary" style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                  <Code2 size={14} color="#2F786F" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span><strong>Practice Project:</strong> {item.practice_project}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Acquired Skills */}
      <section className="card">
        <h2 className="card-title" style={{ marginBottom: 12 }}>Your Matching Skills ({matched_skills.length})</h2>
        {matched_skills.length === 0 ? (
          <p className="text-sm text-muted">Add skills in your profile or click &ldquo;Mark Learned&rdquo; on any topic above.</p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {matched_skills.map((s) => (
              <span key={s.skill} className="badge badge-teal" style={{ padding: '6px 11px', fontSize: 13 }}>
                <CheckCircle2 size={13} /> {s.skill}
                <span className="mono" style={{ opacity: 0.78, marginLeft: 4 }}>({s.opportunity_count})</span>
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
