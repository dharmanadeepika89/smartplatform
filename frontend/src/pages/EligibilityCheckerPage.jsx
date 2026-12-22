import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, AlertTriangle, ArrowRight, TrendingUp, Briefcase } from 'lucide-react';
import { api } from '../services/api';
import { EligibilityBadge, MatchPill, CategoryBadge, VerificationBadge } from '../components/StatusBadge';
import { ErrorState, LoadingState } from '../components/UiFeedback';

export function EligibilityCheckerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialOppId = searchParams.get('opportunity') || '';

  const [allData, setAllData] = useState(null);
  const [selectedId, setSelectedId] = useState(initialOppId);
  const [detailResult, setDetailResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.eligibilityAll();
      setAllData(res);
      if (!selectedId && res.results?.length > 0) {
        setSelectedId(res.results[0].opportunity_id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (!selectedId) return;
    setChecking(true);
    setSearchParams({ opportunity: selectedId }, { replace: true });
    api.eligibilityCheck(selectedId)
      .then((res) => setDetailResult(res))
      .catch((err) => setError(err.message))
      .finally(() => setChecking(false));
  }, [selectedId, setSearchParams]);

  if (loading) return <LoadingState label="Evaluating your eligibility across opportunities..." />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  const { results, summary } = allData;
  const elig = detailResult?.eligibility;
  const opp = detailResult?.opportunity;
  const alternatives = detailResult?.alternatives || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Eligibility Checker</h1>
          <p className="page-subtitle">
            Compare your exact profile qualifications against opportunity criteria. When not eligible, see every missing requirement and jump straight to suitable alternatives.
          </p>
        </div>
        <Link to="/profile" className="btn btn-outline btn-sm">Update My Qualifications</Link>
      </div>

      {/* Summary KPIs */}
      <div className="grid-3" style={{ marginBottom: 20 }}>
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Eligible</span>
            <CheckCircle2 size={18} color="#2F786F" />
          </div>
          <div className="kpi-value text-teal">{summary.eligible}</div>
          <div className="kpi-foot">Ready to apply right now</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Profile Info Missing</span>
            <AlertTriangle size={18} color="#A8570A" />
          </div>
          <div className="kpi-value" style={{ color: 'var(--warn)' }}>{summary.missing_info ?? 0}</div>
          <div className="kpi-foot">Complete degree/branch/year/CGPA to verify</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Not Eligible</span>
            <XCircle size={18} color="#B42318" />
          </div>
          <div className="kpi-value text-danger">{summary.not_eligible}</div>
          <div className="kpi-foot">Core academic or deadline mismatch</div>
        </div>
      </div>

      <div className="dash-split">
        {/* Left: Selector List */}
        <section className="card" style={{ padding: 14 }}>
          <h2 className="card-title" style={{ marginBottom: 10, padding: '0 4px' }}>Select Opportunity to Audit</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 620, overflowY: 'auto' }}>
            {results.map((item) => {
              const active = item.opportunity_id === selectedId;
              return (
                <button
                  key={item.opportunity_id}
                  type="button"
                  onClick={() => setSelectedId(item.opportunity_id)}
                  style={{
                    textAlign: 'left',
                    padding: '11px 12px',
                    borderRadius: 9,
                    border: `1.5px solid ${active ? 'var(--navy)' : 'var(--border)'}`,
                    background: active ? 'var(--navy)' : 'var(--ivory)',
                    color: active ? '#fff' : 'var(--ink)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="text-sm fw-700" style={{ color: active ? '#fff' : 'var(--navy)' }}>{item.title}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="text-xs" style={{ color: active ? '#C7D2E0' : 'var(--ink-secondary)' }}>{item.category} · {item.deadline}</span>
                    <EligibilityBadge status={item.eligibility.status} />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Detailed Result */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {checking || !detailResult ? (
            <LoadingState label="Checking qualifications..." />
          ) : (
            <>
              <section className="card" style={{ borderTop: `4px solid ${elig.eligible ? 'var(--teal)' : elig.status === 'Partially Eligible' ? 'var(--warn)' : 'var(--danger)'}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 7 }}>
                      <CategoryBadge category={opp.category} />
                      <VerificationBadge status={opp.verification_status} label={opp.verification_label} compact />
                    </div>
                    <h2 style={{ fontSize: 21 }}>{opp.title}</h2>
                    <p className="text-sm text-secondary">{opp.organization}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <EligibilityBadge status={elig.status} />
                    <div className="mono text-xs text-muted" style={{ marginTop: 5 }}>Criteria score: {elig.score_percent}%</div>
                  </div>
                </div>

                <div
                  style={{
                    padding: '11px 14px',
                    borderRadius: 9,
                    background: elig.eligible ? 'var(--teal-soft)' : 'var(--orange-soft)',
                    color: elig.eligible ? 'var(--teal)' : 'var(--orange-hover)',
                    fontSize: 13.5,
                    fontWeight: 600,
                    marginBottom: 16,
                  }}
                >
                  {elig.summary}
                </div>

                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Requirement</th>
                        <th>Opportunity Criteria</th>
                        <th>Your Profile</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {elig.checks.map((c) => (
                        <tr key={c.criterion}>
                          <td>
                            <div className="fw-700">{c.criterion}</div>
                            <div className="text-xs text-muted">{c.explanation}</div>
                          </td>
                          <td className="text-sm">{c.required}</td>
                          <td className="text-sm">{c.student_value}</td>
                          <td>
                            {c.passed ? (
                              <span className="badge badge-teal"><CheckCircle2 size={12} /> Met</span>
                            ) : (
                              <span className="badge badge-danger"><XCircle size={12} /> Missing</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {elig.missing_requirements.length > 0 && (
                  <div style={{ marginTop: 16, background: 'var(--ivory)', borderRadius: 10, padding: 14, border: '1px solid var(--border)' }}>
                    <h3 style={{ fontSize: 14, color: 'var(--danger)', marginBottom: 6 }}>Missing Requirements & Qualifications</h3>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {elig.missing_requirements.map((m, idx) => <li key={idx}>{m}</li>)}
                    </ul>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 18 }}>
                  {elig.eligible ? (
                    <Link to={`/opportunities/${opp.id}`} className="btn btn-primary">
                      <Briefcase size={15} /> Proceed to Apply & Track
                    </Link>
                  ) : (
                    <>
                      <Link to={`/skills?opportunity=${opp.id}`} className="btn btn-teal">
                        <TrendingUp size={15} /> Fix Skill Gaps
                      </Link>
                      <Link to="/opportunities" className="btn btn-outline">
                        Return to Opportunity Listings
                      </Link>
                    </>
                  )}
                </div>
              </section>

              {/* Recommended Suitable Alternatives (Flowchart NO branch) */}
              {alternatives.length > 0 && (
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">
                        {elig.eligible ? 'Other Suitable Eligible Opportunities' : 'Recommended Eligible Alternatives'}
                      </h2>
                      <p className="text-xs text-muted">Active opportunities where you currently meet the core eligibility requirements</p>
                    </div>
                  </div>
                  <div className="grid-2" style={{ gap: 12 }}>
                    {alternatives.map((alt) => (
                      <div key={alt.id} style={{ background: 'var(--ivory)', border: '1px solid var(--border)', borderRadius: 10, padding: 13, display: 'flex', flexDirection: 'column', gap: 7 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span className="badge badge-teal">Eligible</span>
                          <MatchPill percent={alt.match_percentage} />
                        </div>
                        <div className="fw-700 text-sm" style={{ color: 'var(--navy)' }}>{alt.title}</div>
                        <div className="text-xs text-secondary">{alt.category} · {alt.location} · Due {alt.deadline}</div>
                        <Link to={`/opportunities/${alt.id}`} className="text-xs fw-700 text-orange" style={{ marginTop: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          Open Details <ArrowRight size={12} />
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
