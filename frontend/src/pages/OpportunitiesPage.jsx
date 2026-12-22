import { useCallback, useEffect, useState } from 'react';
import { Search, SlidersHorizontal, RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { OpportunityCard } from '../components/OpportunityCard';
import { EmptyState, ErrorState, LoadingState, SampleDataBanner } from '../components/UiFeedback';

const CATEGORIES = ['All', 'Internship', 'Hackathon', 'Scholarship', 'Workshop', 'Job'];

export function OpportunitiesPage({ presetCategory = 'All', pageTitle, pageSubtitle, showOngoingUpcomingTabs = false }) {
  const { user } = useAuth();
  const { lang, t } = useLanguage();
  const { notify } = useToast();

  const [opportunities, setOpportunities] = useState([]);
  const [locations, setLocations] = useState([]);
  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    q: '',
    category: presetCategory,
    timeline: 'active',
    location: 'all',
    mode: 'all',
    paid: 'all',
    skill: 'all',
    deadline: 'all',
    opp_language: 'all',
    eligible_only: false,
    sort: user ? 'match' : 'deadline',
  });

  useEffect(() => {
    setFilters((prev) => ({ ...prev, category: presetCategory, timeline: 'active' }));
  }, [presetCategory]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listOpportunities({
        lang,
        q: filters.q,
        category: filters.category,
        timeline: filters.timeline,
        location: filters.location,
        mode: filters.mode,
        paid: filters.paid,
        skill: filters.skill,
        deadline: filters.deadline,
        opp_language: filters.opp_language,
        eligible_only: filters.eligible_only ? 'true' : '',
        sort: filters.sort,
      });
      setOpportunities(res.opportunities || []);
      setLocations(res.available_locations || []);
      setSkills(res.available_skills || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters, lang]);

  useEffect(() => {
    const timer = setTimeout(load, 160);
    return () => clearTimeout(timer);
  }, [load]);

  const handleToggleSave = async (opp) => {
    if (!user) {
      notify('Please login to save opportunities.', 'info');
      return;
    }
    try {
      if (opp.is_saved) {
        await api.unsaveOpportunity(opp.id);
        notify('Removed bookmark.', 'info');
      } else {
        await api.saveOpportunity(opp.id);
        notify('Saved! Deadline alert enabled.', 'success');
      }
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleReset = () => {
    setFilters({
      q: '',
      category: presetCategory,
      timeline: 'active',
      location: 'all',
      mode: 'all',
      paid: 'all',
      skill: 'all',
      deadline: 'all',
      opp_language: 'all',
      eligible_only: false,
      sort: user ? 'match' : 'deadline',
    });
  };

  const title = pageTitle || t('navDiscover');
  const subtitle = pageSubtitle || 'Search and filter ongoing and upcoming opportunities from trusted platforms in your selected language.';

  return (
    <div>
      <SampleDataBanner text={t('sampleBody')} />

      <div className="page-header">
        <div>
          <h1>{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
      </div>

      {/* Category tabs only on unified Discover page */}
      {presetCategory === 'All' && (
        <div className="tabs" style={{ marginBottom: 12 }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`tab-btn ${filters.category === cat ? 'active' : ''}`}
              onClick={() => setFilters({ ...filters, category: cat })}
            >
              {cat === 'All' ? t('all') : cat}
            </button>
          ))}
        </div>
      )}

      {/* Separate Ongoing / Upcoming / Closing Soon Tabs (always prominent on Hackathons & Workshops!) */}
      <div className="tabs" style={{ marginBottom: 14 }}>
        <button type="button" className={`tab-btn ${filters.timeline === 'active' ? 'active' : ''}`} onClick={() => setFilters({ ...filters, timeline: 'active' })}>
          All Active
        </button>
        <button type="button" className={`tab-btn ${filters.timeline === 'ongoing' ? 'active' : ''}`} onClick={() => setFilters({ ...filters, timeline: 'ongoing' })}>
          ● {showOngoingUpcomingTabs ? `Ongoing ${presetCategory}s` : t('ongoing')}
        </button>
        <button type="button" className={`tab-btn ${filters.timeline === 'upcoming' ? 'active' : ''}`} onClick={() => setFilters({ ...filters, timeline: 'upcoming' })}>
          {showOngoingUpcomingTabs ? `Upcoming ${presetCategory}s` : t('upcoming')}
        </button>
        <button type="button" className={`tab-btn ${filters.timeline === 'closing_soon' ? 'active' : ''}`} onClick={() => setFilters({ ...filters, timeline: 'closing_soon' })}>
          {t('closingSoon')}
        </button>
        <button type="button" className={`tab-btn ${filters.timeline === 'all_incl_expired' ? 'active' : ''}`} onClick={() => setFilters({ ...filters, timeline: 'all_incl_expired' })}>
          Include {t('expired')}
        </button>
      </div>

      {/* Full 9-Filter Search Bar */}
      <div className="card" style={{ marginBottom: 18, padding: 15, display: 'flex', flexDirection: 'column', gap: 11 }}>
        <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 260px' }}>
            <Search size={15} color="#697780" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="search"
              className="input"
              style={{ paddingLeft: 34 }}
              placeholder={t('searchPlaceholder')}
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>

          <select className="select" style={{ width: 'auto', minWidth: 135 }} value={filters.mode} onChange={(e) => setFilters({ ...filters, mode: e.target.value })} aria-label="Mode">
            <option value="all">Online / Offline</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="hybrid">Hybrid</option>
          </select>

          <select className="select" style={{ width: 'auto', minWidth: 120 }} value={filters.paid} onChange={(e) => setFilters({ ...filters, paid: e.target.value })} aria-label="Paid or Unpaid">
            <option value="all">Paid / Unpaid</option>
            <option value="paid">{t('paid')}</option>
            <option value="unpaid">{t('unpaid')}</option>
          </select>

          <select className="select" style={{ width: 'auto', minWidth: 145 }} value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value })} aria-label="Location">
            <option value="all">All Locations</option>
            {locations.map((loc) => <option key={loc} value={loc.toLowerCase()}>{loc}</option>)}
          </select>

          <select className="select" style={{ width: 'auto', minWidth: 135 }} value={filters.skill} onChange={(e) => setFilters({ ...filters, skill: e.target.value })} aria-label="Skills">
            <option value="all">All Skills</option>
            {skills.map((s) => <option key={s} value={s.toLowerCase()}>{s}</option>)}
          </select>

          <select className="select" style={{ width: 'auto', minWidth: 140 }} value={filters.deadline} onChange={(e) => setFilters({ ...filters, deadline: e.target.value })} aria-label="Deadline">
            <option value="all">Any Deadline</option>
            <option value="urgent">Next 7 Days</option>
            <option value="month">Next 30 Days</option>
          </select>

          <select className="select" style={{ width: 'auto', minWidth: 140 }} value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })} aria-label="Sort">
            {user && <option value="match">Sort: Best AI Match</option>}
            <option value="deadline">Sort: Deadline Soonest</option>
            <option value="recent">Sort: Recently Updated</option>
          </select>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            {user && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={filters.eligible_only}
                  onChange={(e) => setFilters({ ...filters, eligible_only: e.target.checked })}
                  style={{ accentColor: '#218653', width: 15, height: 15 }}
                />
                {t('eligibleOnly')}
              </label>
            )}
            <span className="text-xs text-muted">
              <SlidersHorizontal size={12} style={{ verticalAlign: 'middle' }} /> <strong>{opportunities.length}</strong> listing(s) · Language: <strong className="mono">{lang.toUpperCase()}</strong>
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleReset}>
            <RotateCcw size={13} /> {t('resetFilters')}
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading opportunities..." />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : opportunities.length === 0 ? (
        <EmptyState
          title="No matching opportunities"
          description="Try clearing search terms or switching between Ongoing, Upcoming, and All Active tabs."
          action={<button type="button" className="btn btn-outline btn-sm" onClick={handleReset}>{t('resetFilters')}</button>}
        />
      ) : (
        <div className="grid-2">
          {opportunities.map((opp) => (
            <OpportunityCard key={opp.id} opportunity={opp} onToggleSave={handleToggleSave} showReasons={Boolean(user)} />
          ))}
        </div>
      )}
    </div>
  );
}
