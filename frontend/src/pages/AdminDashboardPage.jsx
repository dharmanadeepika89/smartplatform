import { useCallback, useEffect, useState } from 'react';
import {
  Shield, Plus, Archive, Trash2, CheckCircle2, XCircle, Users, Flag, Globe,
  Briefcase, X,
} from 'lucide-react';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { TimelineStatusBadge, VerificationBadge } from '../components/StatusBadge';
import { ErrorState, LoadingState } from '../components/UiFeedback';

const TABS = [
  { id: 'opportunities', label: 'Opportunities', icon: Briefcase },
  { id: 'reports', label: 'Reported Listings', icon: Flag },
  { id: 'users', label: 'Student Accounts', icon: Users },
  { id: 'languages', label: 'Languages', icon: Globe },
];

export function AdminDashboardPage() {
  const { refreshLanguages } = useLanguage();
  const { notify } = useToast();

  const [tab, setTab] = useState('opportunities');
  const [overview, setOverview] = useState(null);
  const [opps, setOpps] = useState([]);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [langs, setLangs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showAdd, setShowAdd] = useState(false);
  const [newOpp, setNewOpp] = useState({
    title: '', organization: '', category: 'Internship', mode: 'Online',
    location: 'Remote', stipend_or_reward: '', paid: true, duration: '3 Months',
    start_date: '', end_date: '', deadline: '', source_platform: 'Startup India',
    source_url: '', description: '', required_skills_text: 'Python, React',
    is_verified_source: false,
  });

  const [newLang, setNewLang] = useState({ code: '', name: '', native_name: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, oRes, rRes, uRes, lRes] = await Promise.all([
        api.adminOverview(),
        api.adminOpportunities(),
        api.adminReports(),
        api.adminUsers(),
        api.adminLanguages(),
      ]);
      setOverview(ov);
      setOpps(oRes.opportunities || []);
      setReports(rRes.reports || []);
      setUsers(uRes.users || []);
      setLangs(lRes.languages || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const handleArchiveExpired = async () => {
    try {
      const res = await api.adminArchiveExpired();
      notify(res.message, 'success');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleVerifyOpp = async (id, verified) => {
    try {
      const res = await api.adminVerifyOpportunity(id, verified);
      notify(res.message, 'success');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDeleteOpp = async (id) => {
    if (!window.confirm('Permanently delete this opportunity listing?')) return;
    try {
      const res = await api.adminDeleteOpportunity(id);
      notify(res.message, 'info');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleCreateOpp = async (e) => {
    e.preventDefault();
    try {
      const res = await api.adminCreateOpportunity({
        ...newOpp,
        required_skills: newOpp.required_skills_text.split(',').map((s) => s.trim()).filter(Boolean),
      });
      notify(res.message, 'success');
      setShowAdd(false);
      setNewOpp({
        title: '', organization: '', category: 'Internship', mode: 'Online',
        location: 'Remote', stipend_or_reward: '', paid: true, duration: '3 Months',
        start_date: '', end_date: '', deadline: '', source_platform: 'Startup India',
        source_url: '', description: '', required_skills_text: 'Python, React',
        is_verified_source: false,
      });
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReportStatus = async (reportId, status) => {
    try {
      const res = await api.adminUpdateReport(reportId, { status, admin_note: `Updated via Admin Dashboard (${status}).` });
      notify(res.message, 'success');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleToggleUser = async (user) => {
    try {
      const res = await api.adminUpdateUser(user.id, { is_active: !user.is_active });
      notify(res.message, 'success');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleToggleLang = async (l) => {
    try {
      const res = await api.adminToggleLanguage(l.code, !l.enabled);
      notify(res.message, 'success');
      refreshLanguages();
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleAddLang = async (e) => {
    e.preventDefault();
    try {
      const res = await api.adminAddLanguage({ ...newLang, enabled: true });
      notify(res.message, 'success');
      setNewLang({ code: '', name: '', native_name: '' });
      refreshLanguages();
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <LoadingState label="Loading Administrator Console..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  const k = overview.kpis;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <Shield size={24} color="#218653" /> Admin Dashboard
          </h1>
          <p className="page-subtitle">
            Manage opportunities, verify trusted sources, archive expired listings, review student reports, manage accounts, and configure supported languages.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleArchiveExpired}>
            <Archive size={14} /> Archive Expired ({k.expired_unarchived})
          </button>
          <button type="button" className="btn btn-auth btn-sm" onClick={() => setShowAdd(true)}>
            <Plus size={14} /> Add Opportunity
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid-4" style={{ marginBottom: 20 }}>
        <div className="kpi-card">
          <div className="kpi-label">Active Listings</div>
          <div className="kpi-value">{k.active_opportunities}</div>
          <div className="kpi-foot">{k.verified_sources} admin-verified · {k.archived_opportunities} archived</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Pending Reports</div>
          <div className="kpi-value text-danger">{k.pending_reports}</div>
          <div className="kpi-foot">{k.flagged_opportunities} auto-flagged listings</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Student Accounts</div>
          <div className="kpi-value">{k.student_users}</div>
          <div className="kpi-foot">{k.total_users} total registered accounts</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Enabled Languages</div>
          <div className="kpi-value text-teal">{k.enabled_languages}</div>
          <div className="kpi-foot">{overview.translation_engine.mode}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" style={{ marginBottom: 16 }}>
        {TABS.map((tItem) => {
          const Icon = tItem.icon;
          return (
            <button key={tItem.id} type="button" className={`tab-btn ${tab === tItem.id ? 'active' : ''}`} onClick={() => setTab(tItem.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Icon size={14} /> {tItem.label}
            </button>
          );
        })}
      </div>

      {/* Opportunities Tab */}
      {tab === 'opportunities' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title / Source</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Deadline</th>
                  <th>Verification</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {opps.map((o) => (
                  <tr key={o.id} style={{ opacity: o.is_archived ? 0.6 : 1 }}>
                    <td>
                      <div className="fw-700">{o.title}</div>
                      <div className="text-xs text-muted">{o.organization} · {o.source_platform} {o.is_archived ? '· [ARCHIVED]' : ''}</div>
                    </td>
                    <td className="text-sm">{o.category}</td>
                    <td><TimelineStatusBadge status={o.timeline_status} /></td>
                    <td className="mono text-xs">{o.deadline}</td>
                    <td><VerificationBadge status={o.verification_status} label={o.verification_label} compact /></td>
                    <td>
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${o.is_verified_source ? 'btn-outline' : 'btn-teal'}`}
                          onClick={() => handleVerifyOpp(o.id, !o.is_verified_source)}
                          title="Verify or unverify source"
                        >
                          <CheckCircle2 size={13} /> {o.is_verified_source ? 'Unverify' : 'Verify'}
                        </button>
                        <button type="button" className="btn btn-danger-outline btn-icon" onClick={() => handleDeleteOpp(o.id)} title="Delete listing">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reports Tab */}
      {tab === 'reports' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Opportunity</th>
                  <th>Reported By</th>
                  <th>Reason & Details</th>
                  <th>Status</th>
                  <th>Review Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.length === 0 ? (
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>No reported listings.</td></tr>
                ) : reports.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="fw-700">{r.opp_title || r.opportunity_id}</div>
                      <div className="text-xs text-muted">{r.opp_org}</div>
                    </td>
                    <td className="text-xs">{r.reporter_name}<br />{r.reporter_email}</td>
                    <td className="text-xs" style={{ maxWidth: 280 }}>
                      <strong>{r.reason}</strong><br />{r.details}
                    </td>
                    <td>
                      <span className={`badge ${r.status === 'pending' ? 'badge-danger' : r.status === 'resolved' ? 'badge-teal' : 'badge-neutral'}`}>{r.status}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-teal btn-sm" onClick={() => handleReportStatus(r.id, 'resolved')}>Resolve</button>
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => handleReportStatus(r.id, 'dismissed')}>Dismiss</button>
                        {r.opp_title && (
                          <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => handleDeleteOpp(r.opportunity_id)}>Remove Listing</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name / Email</th>
                  <th>Role</th>
                  <th>Academic Profile</th>
                  <th>Email Verified</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="fw-700">{u.name}</div>
                      <div className="text-xs text-muted">{u.email}</div>
                    </td>
                    <td><span className={`badge ${u.role === 'admin' ? 'badge-orange' : 'badge-navy'}`}>{u.role}</span></td>
                    <td className="text-xs">{u.degree} {u.branch ? `· ${u.branch}` : ''} {u.academic_year ? `· Y${u.academic_year}` : ''}</td>
                    <td>{u.email_verified ? <span className="badge badge-teal"><CheckCircle2 size={12} /> Yes</span> : <span className="badge badge-warn">Pending</span>}</td>
                    <td>{u.is_active ? <span className="badge badge-teal">Active</span> : <span className="badge badge-danger"><XCircle size={12} /> Disabled</span>}</td>
                    <td>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => handleToggleUser(u)}>
                        {u.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Languages Tab */}
      {tab === 'languages' && (
        <div className="dash-split">
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Language</th>
                    <th>Native Script</th>
                    <th>Enabled</th>
                  </tr>
                </thead>
                <tbody>
                  {langs.map((l) => (
                    <tr key={l.code}>
                      <td className="mono fw-700">{l.code}</td>
                      <td>{l.name} {l.is_default && <span className="badge badge-navy">Default</span>}</td>
                      <td>{l.native_name}</td>
                      <td>
                        <button
                          type="button"
                          className={`btn btn-sm ${l.enabled ? 'btn-teal' : 'btn-outline'}`}
                          disabled={l.is_default}
                          onClick={() => handleToggleLang(l)}
                        >
                          {l.enabled ? 'Enabled' : 'Disabled'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={handleAddLang} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 className="card-title">Add Supported Language</h2>
            <p className="text-xs text-muted">Languages enabled here appear immediately in the header language selector.</p>
            <div className="form-group">
              <label className="form-label">ISO Code *</label>
              <input required className="input mono" placeholder="e.g. gu" value={newLang.code} onChange={(e) => setNewLang({ ...newLang, code: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">English Name *</label>
              <input required className="input" placeholder="e.g. Gujarati" value={newLang.name} onChange={(e) => setNewLang({ ...newLang, name: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Native Script Name *</label>
              <input required className="input" placeholder="e.g. ગુજરાતી" value={newLang.native_name} onChange={(e) => setNewLang({ ...newLang, native_name: e.target.value })} />
            </div>
            <button type="submit" className="btn btn-auth">Add / Update Language</button>
          </form>
        </div>
      )}

      {/* Add Opportunity Modal */}
      {showAdd && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel">
            <div className="modal-header">
              <h2 style={{ fontSize: 20 }}>Add New Opportunity (Admin)</h2>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => setShowAdd(false)}><X size={18} /></button>
            </div>
            <form onSubmit={handleCreateOpp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-group">
                  <label className="form-label">Title *</label>
                  <input required className="input" value={newOpp.title} onChange={(e) => setNewOpp({ ...newOpp, title: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Organization *</label>
                  <input required className="input" value={newOpp.organization} onChange={(e) => setNewOpp({ ...newOpp, organization: e.target.value })} />
                </div>
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div className="form-group">
                  <label className="form-label">Category</label>
                  <select className="select" value={newOpp.category} onChange={(e) => setNewOpp({ ...newOpp, category: e.target.value })}>
                    {['Internship', 'Hackathon', 'Scholarship', 'Workshop', 'Job'].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Mode</label>
                  <select className="select" value={newOpp.mode} onChange={(e) => setNewOpp({ ...newOpp, mode: e.target.value })}>
                    {['Online', 'Offline', 'Hybrid'].map((m) => <option key={m}>{m}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Source Platform</label>
                  <select className="select" value={newOpp.source_platform} onChange={(e) => setNewOpp({ ...newOpp, source_platform: e.target.value })}>
                    {['Indeed', 'Startup India', 'LinkedIn', 'Official Hackathon Website', 'Scholarship Portal', 'College Announcement', 'Other Trusted Platform'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <div className="form-group">
                  <label className="form-label">Start Date</label>
                  <input type="date" className="input" value={newOpp.start_date} onChange={(e) => setNewOpp({ ...newOpp, start_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">End Date</label>
                  <input type="date" className="input" value={newOpp.end_date} onChange={(e) => setNewOpp({ ...newOpp, end_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Registration Deadline *</label>
                  <input type="date" required className="input" value={newOpp.deadline} onChange={(e) => setNewOpp({ ...newOpp, deadline: e.target.value })} />
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div className="form-group">
                  <label className="form-label">Original Source URL</label>
                  <input className="input" placeholder="https://..." value={newOpp.source_url} onChange={(e) => setNewOpp({ ...newOpp, source_url: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Stipend / Prize</label>
                  <input className="input" placeholder="e.g. ₹20,000 / month" value={newOpp.stipend_or_reward} onChange={(e) => setNewOpp({ ...newOpp, stipend_or_reward: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Required Skills (comma-separated)</label>
                <input className="input" value={newOpp.required_skills_text} onChange={(e) => setNewOpp({ ...newOpp, required_skills_text: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Description</label>
                <textarea className="textarea" value={newOpp.description} onChange={(e) => setNewOpp({ ...newOpp, description: e.target.value })} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={newOpp.paid} onChange={(e) => setNewOpp({ ...newOpp, paid: e.target.checked })} /> Paid opportunity
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={newOpp.is_verified_source} onChange={(e) => setNewOpp({ ...newOpp, is_verified_source: e.target.checked })} /> Mark source as Admin-Verified (only after checking official link)
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-auth">Publish Listing</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
