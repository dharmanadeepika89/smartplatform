import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles, Clock, Bookmark, Briefcase, ArrowRight, Bell, CheckSquare,
  TrendingUp, Trophy, Presentation, GraduationCap, Award, Building2,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { OpportunityCard } from '../components/OpportunityCard';
import { DeadlineBadge, TimelineStatusBadge } from '../components/StatusBadge';
import { ErrorState, LoadingState, SampleDataBanner } from '../components/UiFeedback';

export function DashboardPage() {
  const { user, setUnreadCount } = useAuth();
  const { lang, t } = useLanguage();
  const { notify } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.dashboard(lang);
      setData(res);
      setUnreadCount(res.kpis.unread_notifications || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [lang, setUnreadCount]);

  useEffect(() => { load(); }, [load]);

  const handleToggleSave = async (opp) => {
    try {
      if (opp.is_saved) {
        await api.unsaveOpportunity(opp.id);
        notify('Removed bookmark.', 'info');
      } else {
        await api.saveOpportunity(opp.id);
        notify('Bookmarked! Deadline reminder enabled.', 'success');
      }
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <LoadingState label="Loading your multilingual student dashboard..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const {
    kpis, profile_completeness, recommended_opportunities, hackathons,
    workshops, internships, scholarships, jobs, closing_soon, saved_preview,
    application_status_counts, skill_summary, recent_notifications,
  } = data;

  const totalApps = Object.values(application_status_counts).reduce((a, b) => a + b, 0);

  return (
    <div>
      <SampleDataBanner text={t('sampleBody')} />

      <div className="page-header">
        <div>
          <h1>{t('welcomeBack')}, {(user?.name || 'Student').split(' ')[0]}</h1>
          <p className="page-subtitle">
            {user?.degree || 'Student'}{user?.branch ? ` · ${user.branch}` : ''}
            {user?.academic_year ? ` · Year ${user.academic_year}` : ''}
            {user?.college ? ` · ${user.college}` : ''}
            {' '}— viewing in <strong className="mono">{lang.toUpperCase()}</strong>.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/eligibility" className="btn btn-outline btn-sm"><CheckSquare size={14} /> {t('navEligibility')}</Link>
          <Link to="/recommendations" className="btn btn-auth btn-sm"><Sparkles size={14} /> {t('navRecommendations')}</Link>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid-4" style={{ marginBottom: 20 }}>
        <Link to="/recommendations" className="kpi-card card-hover">
          <div className="kpi-top"><span className="kpi-label">Recommended</span><div className="kpi-icon teal"><Sparkles size={16} /></div></div>
          <div className="kpi-value">{kpis.total_matching_opportunities}</div>
          <div className="kpi-foot">{kpis.ongoing_count} ongoing right now</div>
        </Link>
        <Link to="/notifications" className="kpi-card card-hover">
          <div className="kpi-top"><span className="kpi-label">{t('closingSoon')}</span><div className="kpi-icon orange"><Clock size={16} /></div></div>
          <div className="kpi-value">{kpis.closing_soon_count}</div>
          <div className="kpi-foot">Due within 5 days</div>
        </Link>
        <Link to="/saved" className="kpi-card card-hover">
          <div className="kpi-top"><span className="kpi-label">{t('saved')}</span><div className="kpi-icon navy"><Bookmark size={16} /></div></div>
          <div className="kpi-value">{kpis.saved_count}</div>
          <div className="kpi-foot">Tracked for alerts</div>
        </Link>
        <Link to="/applications" className="kpi-card card-hover">
          <div className="kpi-top"><span className="kpi-label">{t('navTracker')}</span><div className="kpi-icon teal"><Briefcase size={16} /></div></div>
          <div className="kpi-value">{kpis.applications_count}</div>
          <div className="kpi-foot">{kpis.skill_progress_percent}% skill readiness</div>
        </Link>
      </div>

      {profile_completeness < 100 && (
        <div className="card" style={{ marginBottom: 18, background: 'var(--navy)', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap', padding: '14px 20px' }}>
          <div style={{ fontSize: 13.5 }}>
            <strong>Profile {profile_completeness}% complete</strong> — Complete CGPA, branch, skills & location to avoid <em>Profile Information Missing</em> checks.
          </div>
          <Link to="/profile" className="btn btn-auth btn-sm">Complete Profile</Link>
        </div>
      )}

      <div className="dash-split">
        {/* Left: Recommended + Categories */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Sparkles size={17} color="#218653" /> Recommended Opportunities
              </h2>
              <Link to="/recommendations" className="text-xs fw-700 text-orange">View all <ArrowRight size={12} style={{ verticalAlign: 'middle' }} /></Link>
            </div>
            <div className="grid-2" style={{ gap: 12 }}>
              {recommended_opportunities.map((o) => (
                <OpportunityCard key={o.id} opportunity={o} onToggleSave={handleToggleSave} />
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Trophy size={17} color="#23364D" /> Ongoing & Upcoming Hackathons
              </h2>
              <Link to="/hackathons" className="text-xs fw-700 text-orange">All Hackathons →</Link>
            </div>
            <div className="grid-2" style={{ gap: 12 }}>
              {hackathons.map((o) => <OpportunityCard key={o.id} opportunity={o} onToggleSave={handleToggleSave} />)}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Presentation size={17} color="#4E8565" /> Workshops & Events
              </h2>
              <Link to="/workshops" className="text-xs fw-700 text-orange">All Workshops →</Link>
            </div>
            <div className="grid-2" style={{ gap: 12 }}>
              {workshops.slice(0, 2).map((o) => <OpportunityCard key={o.id} opportunity={o} onToggleSave={handleToggleSave} />)}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <GraduationCap size={17} color="#23364D" /> Latest Internships
              </h2>
              <Link to="/internships" className="text-xs fw-700 text-orange">All Internships →</Link>
            </div>
            <div className="grid-2" style={{ gap: 12 }}>
              {internships.slice(0, 2).map((o) => <OpportunityCard key={o.id} opportunity={o} onToggleSave={handleToggleSave} />)}
            </div>
          </section>

          <div className="grid-2" style={{ gap: 16 }}>
            <section className="card">
              <div className="card-header">
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Award size={16} color="#218653" /> Scholarships
                </h2>
                <Link to="/scholarships" className="text-xs fw-700 text-orange">All →</Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {scholarships.map((o) => (
                  <Link key={o.id} to={`/opportunities/${o.id}`} style={{ padding: '9px 11px', borderRadius: 8, background: 'var(--ivory)', border: '1px solid var(--border)' }}>
                    <div className="text-sm fw-700">{o.title}</div>
                    <div className="text-xs text-secondary">{o.stipend_or_reward} · Due {o.deadline}</div>
                  </Link>
                ))}
              </div>
            </section>

            <section className="card">
              <div className="card-header">
                <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Building2 size={16} color="#23364D" /> Jobs
                </h2>
                <Link to="/jobs" className="text-xs fw-700 text-orange">All →</Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {jobs.map((o) => (
                  <Link key={o.id} to={`/opportunities/${o.id}`} style={{ padding: '9px 11px', borderRadius: 8, background: 'var(--ivory)', border: '1px solid var(--border)' }}>
                    <div className="text-sm fw-700">{o.title}</div>
                    <div className="text-xs text-secondary">{o.location} · {o.stipend_or_reward}</div>
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>

        {/* Right: Closing Soon, Saved, App Status, Skill Readiness, Notifications */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Clock size={17} color="#B42318" /> {t('closingSoon')}
              </h2>
              <Link to="/notifications" className="text-xs fw-700 text-orange">Calendar →</Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {closing_soon.length === 0 ? (
                <p className="text-sm text-muted">No opportunities closing in the next 7 days.</p>
              ) : closing_soon.map((o) => (
                <Link key={o.id} to={`/opportunities/${o.id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '9px 11px', borderRadius: 8, background: 'var(--ivory)', border: '1px solid var(--border)' }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="text-sm fw-700" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{o.title}</div>
                    <div className="text-xs text-secondary"><TimelineStatusBadge status={o.timeline_status} label={o.localized_timeline_status} /></div>
                  </div>
                  <DeadlineBadge daysLeft={o.days_left} deadline={o.deadline} />
                </Link>
              ))}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Application Status (6 Stages)</h2>
              <Link to="/applications" className="text-xs fw-700 text-orange">Tracker →</Link>
            </div>
            <div className="grid-2" style={{ gap: 8 }}>
              {Object.entries(application_status_counts).map(([status, count]) => {
                const pct = totalApps ? Math.round((count / totalApps) * 100) : 0;
                return (
                  <div key={status} style={{ background: 'var(--ivory)', borderRadius: 8, padding: '9px 11px', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                      <span className="fw-700">{status}</span>
                      <span className="mono fw-700">{count}</span>
                    </div>
                    <div className="progress-track" style={{ marginTop: 5 }}><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Bookmark size={16} color="#23364D" /> Saved Opportunities
              </h2>
              <Link to="/saved" className="text-xs fw-700 text-orange">View all →</Link>
            </div>
            {saved_preview.length === 0 ? (
              <p className="text-xs text-muted">No saved listings yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {saved_preview.map((s) => (
                  <Link key={s.id} to={`/opportunities/${s.id}`} className="text-sm fw-600" style={{ padding: '7px 10px', borderRadius: 7, background: 'var(--ivory)', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{s.title}</span>
                    <span className="text-xs text-muted">{s.deadline}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <TrendingUp size={16} color="#218653" /> Skill Readiness
              </h2>
              <span className="mono fw-700 text-teal">{skill_summary.progress_percent}%</span>
            </div>
            <div className="progress-track" style={{ height: 9, marginBottom: 8 }}>
              <div className="progress-fill" style={{ width: `${skill_summary.progress_percent}%` }} />
            </div>
            <Link to="/skills" className="btn btn-teal btn-sm" style={{ width: '100%' }}>Open Skill Gap Roadmap</Link>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                <Bell size={16} color="#23364D" /> Notifications
              </h2>
              <Link to="/notifications" className="text-xs fw-700 text-navy">{kpis.unread_notifications} unread</Link>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {recent_notifications.map((n) => (
                <div key={n.id} style={{ padding: '8px 10px', borderRadius: 7, background: n.is_read ? 'transparent' : 'var(--ivory)', borderLeft: `3px solid ${n.priority === 'high' ? '#B42318' : '#78A98B'}` }}>
                  <div className="text-xs fw-700">{n.title}</div>
                  <div className="text-xs text-secondary">{n.message}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
