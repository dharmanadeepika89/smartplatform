import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import { OpportunityCard } from '../components/OpportunityCard';
import { EmptyState, ErrorState, LoadingState } from '../components/UiFeedback';

export function SavedOpportunitiesPage() {
  const { notify } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSaved();
      setItems(res.saved || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleUnsave = async (opp) => {
    try {
      await api.unsaveOpportunity(opp.id);
      notify(`Removed '${opp.title}' from saved bookmarks.`, 'info');
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading) return <LoadingState label="Loading your bookmarked opportunities..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Saved Opportunities</h1>
          <p className="page-subtitle">
            Every bookmarked listing is automatically monitored for upcoming deadline reminders in your Notifications & Calendar view.
          </p>
        </div>
        <Link to="/opportunities" className="btn btn-outline btn-sm">Browse More</Link>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved opportunities yet"
          description="Click the bookmark icon on any internship, hackathon, scholarship, workshop, or job to save it here and receive deadline alerts."
          action={<Link to="/opportunities" className="btn btn-primary btn-sm">Explore Opportunities <ArrowRight size={14} /></Link>}
        />
      ) : (
        <div className="grid-2">
          {items.map((opp) => (
            <div key={opp.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <OpportunityCard opportunity={{ ...opp, is_saved: true }} onToggleSave={handleUnsave} showReasons />
              {opp.saved_note && (
                <div className="text-xs text-secondary" style={{ padding: '4px 10px', background: 'var(--ivory-deep)', borderRadius: 6 }}>
                  <strong>Note:</strong> {opp.saved_note}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
