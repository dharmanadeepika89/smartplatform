import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Sliders, Cpu } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { OpportunityCard } from '../components/OpportunityCard';
import { ErrorState, LoadingState, SampleDataBanner } from '../components/UiFeedback';

const CATEGORIES = ['All', 'Internship', 'Hackathon', 'Scholarship', 'Workshop', 'Job'];

export function RecommendationsPage() {
  const { notify } = useToast();
  const [category, setCategory] = useState('All');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.recommendations(category);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => { load(); }, [load]);

  const handleToggleSave = async (opp) => {
    try {
      if (opp.is_saved) {
        await api.unsaveOpportunity(opp.id);
        notify('Removed bookmark.', 'info');
      } else {
        await api.saveOpportunity(opp.id);
        notify('Saved opportunity.', 'success');
      }
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <LoadingState label="Running Python TF-IDF recommendation pipeline..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const { engine, weights, profile_signals_used, recommendations } = data;

  return (
    <div>
      <SampleDataBanner />

      <div className="page-header">
        <div>
          <h1>AI Recommendation Dashboard</h1>
          <p className="page-subtitle">
            Personalized ranking powered by real TF-IDF text similarity, skill overlap, interest alignment, education affinity, and location fit.
          </p>
        </div>
        <Link to="/profile" className="btn btn-outline btn-sm">
          <Sliders size={14} /> Tune Profile Signals
        </Link>
      </div>

      {/* Model Transparency Card */}
      <div className="card" style={{ marginBottom: 20, background: 'var(--navy)', color: '#fff', padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#8AE5D8' }}>
              <Cpu size={14} /> Active Recommendation Engine: <span className="mono">{engine}</span>
            </div>
            <p style={{ color: '#C7D2E0', fontSize: 13.5, marginTop: 6 }}>
              Profile inputs used: <strong>{profile_signals_used.skills_count}</strong> skills,{' '}
              <strong>{profile_signals_used.interests_count}</strong> interests,{' '}
              <strong>{profile_signals_used.degree || 'Any degree'}</strong> ({profile_signals_used.branch || 'Any branch'}),
              location <strong>{profile_signals_used.location || 'flexible'}</strong>.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(weights).map(([k, v]) => (
              <span key={k} className="mono" style={{ fontSize: 11.5, background: 'rgba(255,255,255,0.1)', padding: '4px 9px', borderRadius: 999, color: '#E7ECF2' }}>
                {k.replace(/_/g, ' ')}: {Math.round(v * 100)}%
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Category Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div className="tabs">
          {CATEGORIES.map((c) => (
            <button key={c} type="button" className={`tab-btn ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">
          <Sparkles size={13} style={{ verticalAlign: 'middle' }} /> Ranked <strong>{recommendations.length}</strong> active listings
        </span>
      </div>

      {/* Ranked Cards */}
      <div className="grid-2">
        {recommendations.map((opp, idx) => (
          <div key={opp.id} style={{ position: 'relative' }}>
            <div
              className="mono"
              style={{
                position: 'absolute',
                top: -8,
                left: 14,
                background: idx < 3 ? 'var(--orange)' : 'var(--navy)',
                color: '#fff',
                fontSize: 10.5,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 999,
                zIndex: 2,
              }}
            >
              Rank #{idx + 1}
            </div>
            <div style={{ paddingTop: 4, height: '100%' }}>
              <OpportunityCard opportunity={opp} onToggleSave={handleToggleSave} showReasons />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
