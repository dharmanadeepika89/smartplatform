import { AlertCircle, Inbox } from 'lucide-react';

export function LoadingState({ label = 'Loading data from PathFinder...' }) {
  return (
    <div className="state-box" role="status">
      <div className="spinner" />
      <p className="text-secondary fw-600">{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state-box" role="alert">
      <AlertCircle size={32} color="#B42318" />
      <h3>Something went wrong</h3>
      <p className="text-secondary text-sm" style={{ maxWidth: 460 }}>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-outline btn-sm" onClick={onRetry}>
          Try Again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="state-box">
      <Icon size={32} color="#667387" />
      <h3>{title}</h3>
      {description && (
        <p className="text-secondary text-sm" style={{ maxWidth: 460 }}>{description}</p>
      )}
      {action && <div style={{ marginTop: 6 }}>{action}</div>}
    </div>
  );
}

export function SampleDataBanner({ text }) {
  return (
    <div className="sample-banner">
      <strong style={{ color: '#101C2C' }}>Transparency Note:</strong>
      <span>
        {text ||
          'Seeded demo listings are explicitly labeled as Sample Listing (Not Externally Verified) so you can safely test matching, eligibility, expiry, duplicate, and scam-detection workflows.'}
      </span>
    </div>
  );
}
