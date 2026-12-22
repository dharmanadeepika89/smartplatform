import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Copy,
  Info,
  HelpCircle,
} from 'lucide-react';

export function VerificationBadge({ status, label, compact = false }) {
  if (!status) return null;
  if (status === 'verified_source') {
    return (
      <span className="badge badge-teal" title={label || 'Verified by Admin'}>
        <ShieldCheck size={12} /> {compact ? 'Verified' : 'Verified Source'}
      </span>
    );
  }
  if (status === 'flagged_suspicious') {
    return (
      <span className="badge badge-danger" title={label}>
        <ShieldAlert size={12} /> {compact ? 'Flagged' : 'Flagged — Suspicious'}
      </span>
    );
  }
  if (status === 'expired') {
    return (
      <span className="badge badge-neutral" title={label}>
        <Clock size={12} /> Expired
      </span>
    );
  }
  if (status === 'duplicate_detected') {
    return (
      <span className="badge badge-warn" title={label}>
        <Copy size={12} /> {compact ? 'Duplicate' : 'Duplicate Detected'}
      </span>
    );
  }
  if (status === 'needs_review') {
    return (
      <span className="badge badge-warn" title={label}>
        <AlertTriangle size={12} /> Needs Review
      </span>
    );
  }
  return (
    <span className="badge badge-neutral" title={label || 'Sample Listing (Not Externally Verified)'}>
      <Info size={12} /> {compact ? 'Sample Data' : 'Sample Listing'}
    </span>
  );
}

export function TimelineStatusBadge({ status, label }) {
  if (!status) return null;
  const text = label || status;
  if (status === 'Ongoing') return <span className="badge badge-teal">● {text}</span>;
  if (status === 'Closing Soon') return <span className="badge badge-danger">{text}</span>;
  if (status === 'Upcoming') return <span className="badge badge-navy">{text}</span>;
  return <span className="badge badge-neutral">{text}</span>;
}

export function EligibilityBadge({ status }) {
  if (!status) return null;
  if (status === 'Eligible') {
    return (
      <span className="badge badge-teal">
        <CheckCircle2 size={12} /> Eligible
      </span>
    );
  }
  if (status === 'Profile Information Missing') {
    return (
      <span className="badge badge-warn">
        <HelpCircle size={12} /> Profile Info Missing
      </span>
    );
  }
  return (
    <span className="badge badge-danger">
      <XCircle size={12} /> Not Eligible
    </span>
  );
}

export function MatchPill({ percent }) {
  if (percent === null || percent === undefined) return null;
  const cls = percent >= 70 ? 'match-high' : percent >= 48 ? 'match-mid' : 'match-low';
  return <span className={`match-pill ${cls}`}>{percent}% match</span>;
}

export function DeadlineBadge({ daysLeft, deadline }) {
  if (daysLeft === null || daysLeft === undefined) {
    return <span className="badge badge-neutral">{deadline || 'No deadline'}</span>;
  }
  if (daysLeft < 0) {
    return <span className="badge badge-neutral">Closed {Math.abs(daysLeft)}d ago</span>;
  }
  if (daysLeft === 0) {
    return <span className="badge badge-danger">Due Today</span>;
  }
  if (daysLeft <= 5) {
    return <span className="badge badge-danger">Closing · {daysLeft}d</span>;
  }
  if (daysLeft <= 10) {
    return <span className="badge badge-warn">{daysLeft}d left</span>;
  }
  return <span className="badge badge-neutral">{daysLeft}d left</span>;
}

export function CategoryBadge({ category, label }) {
  return <span className="badge badge-navy">{label || category}</span>;
}

export function ApplicationStatusBadge({ status }) {
  const map = {
    Saved: 'badge-neutral',
    Applied: 'badge-navy',
    'Under Review': 'badge-warn',
    Shortlisted: 'badge-orange',
    Selected: 'badge-teal',
    Rejected: 'badge-danger',
  };
  return <span className={`badge ${map[status] || 'badge-neutral'}`}>{status}</span>;
}
