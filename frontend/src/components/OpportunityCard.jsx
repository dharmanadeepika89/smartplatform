import { Link } from 'react-router-dom';
import {
  Bookmark, BookmarkCheck, MapPin, Calendar, Wallet, ArrowRight,
  CheckSquare, ExternalLink, Globe,
} from 'lucide-react';
import {
  ApplicationStatusBadge,
  CategoryBadge,
  DeadlineBadge,
  EligibilityBadge,
  MatchPill,
  TimelineStatusBadge,
  VerificationBadge,
} from './StatusBadge';
import { useLanguage } from '../context/LanguageContext';

export function OpportunityCard({ opportunity, onToggleSave, showReasons = false }) {
  const { t } = useLanguage();
  const {
    id,
    title,
    organization,
    category,
    localized_category,
    mode,
    location,
    stipend_or_reward,
    paid,
    start_date,
    end_date,
    deadline,
    days_left,
    timeline_status,
    localized_timeline_status,
    source_platform,
    source_url,
    required_skills = [],
    match_percentage,
    eligibility,
    verification_status,
    verification_label,
    is_saved,
    application,
    match_breakdown,
    translation_source,
  } = opportunity;

  return (
    <article className="card card-hover opp-card">
      <div className="opp-card-head">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
          <CategoryBadge category={category} label={localized_category} />
          <TimelineStatusBadge status={timeline_status} label={localized_timeline_status} />
          <VerificationBadge status={verification_status} label={verification_label} compact />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <MatchPill percent={match_percentage} />
          {onToggleSave && (
            <button
              type="button"
              className={`btn btn-icon ${is_saved ? 'btn-navy' : 'btn-outline'}`}
              onClick={() => onToggleSave(opportunity)}
              title={is_saved ? t('saved') : t('save')}
              aria-label={is_saved ? t('saved') : t('save')}
            >
              {is_saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
            </button>
          )}
        </div>
      </div>

      <div>
        <Link to={`/opportunities/${id}`} className="opp-title">{title}</Link>
        <p className="opp-org">
          {organization}
          {source_platform && (
            <span style={{ marginLeft: 6, fontSize: 12, color: 'var(--ink-muted)' }}>
              · {t('source')}: {source_platform}
            </span>
          )}
        </p>
        {translation_source === 'curated_dictionary' && (
          <span className="text-xs text-teal" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <Globe size={11} /> Translated (tech terms preserved)
          </span>
        )}
      </div>

      <div className="opp-meta">
        <span className="opp-meta-item">
          <MapPin size={13} /> {location || mode} · {mode}
        </span>
        <span className="opp-meta-item">
          <Wallet size={13} /> {stipend_or_reward || (paid ? t('paid') : t('unpaid'))}
        </span>
        {(start_date || end_date) && (
          <span className="opp-meta-item">
            <Calendar size={13} /> {start_date || '—'} → {end_date || '—'}
          </span>
        )}
        <span className="opp-meta-item">
          <Calendar size={13} /> {t('deadline')}: <strong>{deadline}</strong>
        </span>
      </div>

      {required_skills.length > 0 && (
        <div className="opp-skills">
          {required_skills.slice(0, 5).map((sk) => {
            const matched = match_breakdown?.matched_skills?.some(
              (m) => m.toLowerCase() === sk.toLowerCase()
            );
            return (
              <span key={sk} className={`badge ${matched ? 'badge-teal' : 'badge-neutral'}`} style={{ fontWeight: 500 }}>
                {matched ? '✓ ' : ''}{sk}
              </span>
            );
          })}
          <span className={`badge ${paid ? 'badge-orange' : 'badge-neutral'}`}>
            {paid ? t('paid') : t('unpaid')}
          </span>
        </div>
      )}

      {showReasons && match_breakdown?.reasons?.length > 0 && (
        <div style={{ background: 'var(--ivory)', borderRadius: 'var(--radius-sm)', padding: '8px 10px', fontSize: 12.5, color: 'var(--ink-secondary)' }}>
          <strong style={{ color: 'var(--navy)' }}>Why it fits:</strong>{' '}
          {match_breakdown.reasons.slice(0, 2).join(' · ')}
        </div>
      )}

      <div className="opp-footer">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
          <DeadlineBadge daysLeft={days_left} deadline={deadline} />
          {eligibility && <EligibilityBadge status={eligibility.status} />}
          {application && <ApplicationStatusBadge status={application.status} />}
        </div>
        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
          {source_url && (
            <a href={source_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-icon" title="Open original source link">
              <ExternalLink size={14} />
            </a>
          )}
          <Link to={`/eligibility?opportunity=${id}`} className="btn btn-ghost btn-sm" title={t('checkEligibility')}>
            <CheckSquare size={14} />
          </Link>
          <Link to={`/opportunities/${id}`} className="btn btn-outline btn-sm">
            {t('viewDetails')} <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </article>
  );
}
