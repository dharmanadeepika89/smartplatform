import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, LayoutGrid, List, Trash2, Calendar, ArrowRight, FileText, Download } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { ApplicationStatusBadge, DeadlineBadge, CategoryBadge } from '../components/StatusBadge';
import { formatFileSize } from '../components/ResumeUploader';
import { EmptyState, ErrorState, LoadingState } from '../components/UiFeedback';

const ALL_STATUSES = ['Saved', 'Applied', 'Under Review', 'Shortlisted', 'Selected', 'Rejected'];

export function ApplicationTrackerPage() {
  const { notify } = useToast();
  const [applications, setApplications] = useState([]);
  const [viewMode, setViewMode] = useState('board');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getApplications();
      setApplications(res.applications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleStatusChange = async (appId, newStatus) => {
    try {
      const res = await api.updateApplication(appId, { status: newStatus });
      notify(res.message, 'success');
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDelete = async (appId) => {
    if (!window.confirm('Remove this application from your tracker?')) return;
    try {
      await api.deleteApplication(appId);
      notify('Application removed from tracker.', 'info');
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleDownloadResume = async (resume) => {
    try {
      const blob = await api.fetchResumeBlob(resume.id, false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = resume.file_name || 'resume.pdf';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <LoadingState label="Loading your application tracker..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Application Tracker</h1>
          <p className="page-subtitle">
            Unified tracking across all 6 stages: Saved → Applied → Under Review → Shortlisted → Selected / Rejected.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className={`btn btn-sm ${viewMode === 'board' ? 'btn-navy' : 'btn-outline'}`} onClick={() => setViewMode('board')}>
            <LayoutGrid size={14} /> Board View
          </button>
          <button type="button" className={`btn btn-sm ${viewMode === 'list' ? 'btn-navy' : 'btn-outline'}`} onClick={() => setViewMode('list')}>
            <List size={14} /> Table View
          </button>
          <Link to="/opportunities" className="btn btn-primary btn-sm">Find More</Link>
        </div>
      </div>

      {/* Stage Summary Chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
        {ALL_STATUSES.map((st) => {
          const count = applications.filter((a) => a.status === st).length;
          return (
            <div key={st} className="card" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <ApplicationStatusBadge status={st} />
              <span className="mono fw-700" style={{ fontSize: 15 }}>{count}</span>
            </div>
          );
        })}
      </div>

      {applications.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No tracked applications yet"
          description="Open any opportunity, check your eligibility, and click 'Apply & Track' to monitor every deadline and status update here."
          action={<Link to="/opportunities" className="btn btn-primary btn-sm">Explore Opportunities <ArrowRight size={14} /></Link>}
        />
      ) : viewMode === 'board' ? (
        <div className="kanban-grid">
          {ALL_STATUSES.map((colStatus) => {
            const items = applications.filter((a) => a.status === colStatus);
            return (
              <div key={colStatus} className="kanban-col">
                <div className="kanban-col-head">
                  <span>{colStatus}</span>
                  <span className="mono badge badge-neutral">{items.length}</span>
                </div>
                {items.length === 0 ? (
                  <div className="text-xs text-muted" style={{ textAlign: 'center', padding: '18px 8px' }}>
                    No applications
                  </div>
                ) : (
                  items.map((a) => (
                    <div key={a.id} className="card" style={{ padding: 13, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        {a.opportunity && <CategoryBadge category={a.opportunity.category} />}
                        <DeadlineBadge daysLeft={a.days_left} deadline={a.opportunity?.deadline} />
                      </div>
                      <Link to={`/opportunities/${a.opportunity_id}`} className="fw-700 text-sm" style={{ color: 'var(--navy)' }}>
                        {a.opportunity?.title || a.opportunity_id}
                      </Link>
                      <div className="text-xs text-secondary">{a.opportunity?.organization}</div>
                      {a.notes && (
                        <div className="text-xs" style={{ background: 'var(--ivory)', padding: '6px 8px', borderRadius: 6, color: 'var(--ink-secondary)' }}>
                          {a.notes}
                        </div>
                      )}
                      {a.resume && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ width: '100%', justifyContent: 'space-between', fontSize: 11.5, padding: '5px 8px' }}
                          onClick={() => handleDownloadResume(a.resume)}
                          title={`Download ${a.resume.file_name}`}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <FileText size={12} /> {a.resume.file_name} ({formatFileSize(a.resume.file_size)})
                          </span>
                          <Download size={12} style={{ flexShrink: 0 }} />
                        </button>
                      )}
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 2 }}>
                        <select
                          className="select"
                          style={{ padding: '5px 8px', fontSize: 12 }}
                          value={a.status}
                          onChange={(e) => handleStatusChange(a.id, e.target.value)}
                          aria-label="Update application status"
                        >
                          {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                        <button
                          type="button"
                          className="btn btn-ghost btn-icon"
                          onClick={() => handleDelete(a.id)}
                          title="Delete record"
                          aria-label="Delete application"
                        >
                          <Trash2 size={14} color="#B42318" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Opportunity</th>
                  <th>Category</th>
                  <th>Deadline</th>
                  <th>Status</th>
                  <th>Notes / History</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link to={`/opportunities/${a.opportunity_id}`} className="fw-700" style={{ color: 'var(--navy)' }}>
                        {a.opportunity?.title || a.opportunity_id}
                      </Link>
                      <div className="text-xs text-secondary">{a.opportunity?.organization}</div>
                    </td>
                    <td>{a.opportunity && <CategoryBadge category={a.opportunity.category} />}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                        <span className="text-xs mono"><Calendar size={11} style={{ verticalAlign: 'middle' }} /> {a.opportunity?.deadline}</span>
                        <DeadlineBadge daysLeft={a.days_left} deadline={a.opportunity?.deadline} />
                      </div>
                    </td>
                    <td>
                      <select
                        className="select"
                        style={{ minWidth: 145, padding: '6px 9px', fontSize: 13 }}
                        value={a.status}
                        onChange={(e) => handleStatusChange(a.id, e.target.value)}
                      >
                        {ALL_STATUSES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="text-xs text-secondary" style={{ maxWidth: 260 }}>
                      <div>{a.notes || `${a.timeline?.length || 1} timeline event(s)`}</div>
                      {a.resume && (
                        <button
                          type="button"
                          className="text-xs fw-700 text-teal"
                          style={{ background: 'none', border: 'none', padding: 0, marginTop: 4, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          onClick={() => handleDownloadResume(a.resume)}
                        >
                          <FileText size={11} /> {a.resume.file_name} ({formatFileSize(a.resume.file_size)})
                        </button>
                      )}
                    </td>
                    <td>
                      <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => handleDelete(a.id)}>
                        <Trash2 size={13} /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
