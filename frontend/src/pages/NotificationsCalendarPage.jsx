import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Calendar as CalendarIcon, CheckCheck, ChevronLeft, ChevronRight, Mail, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DeadlineBadge, CategoryBadge } from '../components/StatusBadge';
import { ErrorState, LoadingState } from '../components/UiFeedback';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toLocalIso(d) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function NotificationsCalendarPage() {
  const { setUnreadCount } = useAuth();
  const { notify } = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterUnread, setFilterUnread] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDayIso, setSelectedDayIso] = useState(() => toLocalIso(new Date()));

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getNotifications();
      setData(res);
      setUnreadCount(res.unread_count || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [setUnreadCount]);

  useEffect(() => { load(); }, [load]);

  const handleMarkRead = async (id) => {
    try {
      await api.markNotificationRead(id, true);
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await api.markAllNotificationsRead();
      notify(res.message, 'success');
      load();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const handleSendDigest = async () => {
    setSendingEmail(true);
    try {
      const res = await api.sendEmailDigest();
      if (res.sent) {
        notify(res.detail, 'success');
      } else {
        notify(res.detail, 'info');
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSendingEmail(false);
    }
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  if (loading) return <LoadingState label="Syncing deadline calendar & alerts..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const { notifications, unread_count, calendar_events, channels } = data;
  const shownNotifs = filterUnread ? notifications.filter((n) => !n.is_read) : notifications;

  // Build calendar cells
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const todayIso = toLocalIso(today);

  const eventsByDate = {};
  (calendar_events || []).forEach((ev) => {
    eventsByDate[ev.deadline] = eventsByDate[ev.deadline] || [];
    eventsByDate[ev.deadline].push(ev);
  });

  const cells = [];
  for (let i = 0; i < firstDay; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    const mm = String(viewMonth + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push(`${viewYear}-${mm}-${dd}`);
  }

  const selectedEvents = eventsByDate[selectedDayIso] || [];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Notifications & Deadline Calendar</h1>
          <p className="page-subtitle">
            Never miss an internship, hackathon, or scholarship cutoff. Track urgent deadlines visually and manage alert channels honestly.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleSendDigest} disabled={sendingEmail}>
            <Mail size={14} /> {sendingEmail ? 'Checking SMTP...' : 'Send Email Digest'}
          </button>
          <button type="button" className="btn btn-navy btn-sm" onClick={handleMarkAllRead} disabled={unread_count === 0}>
            <CheckCheck size={14} /> Mark All Read
          </button>
        </div>
      </div>

      {/* Delivery Channels Status */}
      <div className="grid-3" style={{ marginBottom: 20 }}>
        <div className="card" style={{ padding: '12px 16px' }}>
          <div className="text-xs fw-700 text-muted">IN-APP REMINDERS</div>
          <div className="text-sm fw-700 text-teal" style={{ marginTop: 3 }}>{channels.in_app.label}</div>
        </div>
        <div className="card" style={{ padding: '12px 16px' }}>
          <div className="text-xs fw-700 text-muted">EMAIL (SMTP)</div>
          <div className={`text-sm fw-700 ${channels.email_smtp.configured ? 'text-teal' : 'text-secondary'}`} style={{ marginTop: 3 }}>
            {channels.email_smtp.label}
          </div>
        </div>
        <div className="card" style={{ padding: '12px 16px' }}>
          <div className="text-xs fw-700 text-muted">PUSH (FIREBASE FCM)</div>
          <div className={`text-sm fw-700 ${channels.fcm_push.configured ? 'text-teal' : 'text-secondary'}`} style={{ marginTop: 3 }}>
            {channels.fcm_push.label}
          </div>
        </div>
      </div>

      <div className="dash-split">
        {/* Monthly Deadline Calendar */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <CalendarIcon size={18} color="#F16A3B" /> {monthLabel}
            </h2>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-outline btn-icon" onClick={prevMonth} aria-label="Previous month"><ChevronLeft size={16} /></button>
              <button type="button" className="btn btn-outline btn-icon" onClick={nextMonth} aria-label="Next month"><ChevronRight size={16} /></button>
            </div>
          </div>

          <div className="calendar-grid">
            {WEEKDAYS.map((w) => (
              <div key={w} className="cal-head">{w}</div>
            ))}
            {cells.map((iso, idx) => {
              if (!iso) return <div key={`empty-${idx}`} className="cal-cell empty" />;
              const dayEvents = eventsByDate[iso] || [];
              const dayNum = Number(iso.slice(8));
              const cls = ['cal-cell', iso === todayIso ? 'today' : '', iso === selectedDayIso ? 'selected' : ''].join(' ');
              return (
                <button
                  key={iso}
                  type="button"
                  className={cls}
                  onClick={() => setSelectedDayIso(iso)}
                  style={{ textAlign: 'left', fontFamily: 'inherit' }}
                >
                  <span className="cal-day-num">{dayNum}</span>
                  {dayEvents.slice(0, 2).map((ev) => (
                    <span key={ev.opportunity_id} className={`cal-event-dot ${ev.urgency}`} title={ev.title}>
                      {ev.title}
                    </span>
                  ))}
                  {dayEvents.length > 2 && (
                    <span className="text-xs text-muted" style={{ fontSize: 10 }}>+{dayEvents.length - 2} more</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected Day Drawer */}
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: 15, marginBottom: 10 }}>Deadlines on <span className="mono">{selectedDayIso}</span></h3>
            {selectedEvents.length === 0 ? (
              <p className="text-sm text-muted">No deadlines scheduled on this date.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {selectedEvents.map((ev) => (
                  <Link
                    key={ev.opportunity_id}
                    to={`/opportunities/${ev.opportunity_id}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: 'var(--ivory)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <div className="text-sm fw-700" style={{ color: 'var(--navy)' }}>{ev.title}</div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                        <CategoryBadge category={ev.category} />
                        {ev.relation === 'applied' && <span className="badge badge-teal">Applied · {ev.application_status}</span>}
                        {ev.relation === 'saved' && <span className="badge badge-orange">Saved</span>}
                        {ev.verification_status === 'flagged_suspicious' && (
                          <span className="badge badge-danger"><ShieldAlert size={11} /> Flagged</span>
                        )}
                        {ev.verification_status === 'duplicate_detected' && (
                          <span className="badge badge-warn">Duplicate Detected</span>
                        )}
                        {ev.verification_status === 'expired' && (
                          <span className="badge badge-neutral">Expired</span>
                        )}
                      </div>
                    </div>
                    <DeadlineBadge daysLeft={ev.days_left} deadline={ev.deadline} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Notifications Inbox */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Bell size={17} color="#101C2C" /> Alerts Inbox ({unread_count} unread)
            </h2>
            <button
              type="button"
              className={`tab-btn ${filterUnread ? 'active' : ''}`}
              style={{ padding: '4px 10px', fontSize: 12 }}
              onClick={() => setFilterUnread(!filterUnread)}
            >
              Unread Only
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 620, overflowY: 'auto' }}>
            {shownNotifs.length === 0 ? (
              <p className="text-sm text-muted" style={{ padding: '18px 0', textAlign: 'center' }}>
                {filterUnread ? 'No unread notifications.' : 'No notifications yet.'}
              </p>
            ) : (
              shownNotifs.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: n.is_read ? 'var(--white)' : 'var(--ivory)',
                    border: '1px solid var(--border)',
                    borderLeft: `4px solid ${n.priority === 'high' ? 'var(--orange)' : n.priority === 'medium' ? 'var(--warn)' : 'var(--teal)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div className="text-sm fw-700" style={{ color: 'var(--navy)' }}>{n.title}</div>
                    {!n.is_read && <span className="badge badge-orange">New</span>}
                  </div>
                  <p className="text-xs text-secondary">{n.message}</p>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                    {n.opportunity_id ? (
                      <Link to={`/opportunities/${n.opportunity_id}`} className="text-xs fw-700 text-teal">
                        Open Opportunity →
                      </Link>
                    ) : <span />}
                    {!n.is_read && (
                      <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '2px 8px', fontSize: 11.5 }} onClick={() => handleMarkRead(n.id)}>
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
