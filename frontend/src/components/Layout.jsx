import { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Compass, Sparkles, CheckSquare, TrendingUp, Briefcase,
  Bookmark, Bell, User, LogOut, Menu, X, Home, Trophy, Presentation,
  GraduationCap, Award, Building2, Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageSelector } from './LanguageSelector';

export function Layout({ children }) {
  const { user, backendMode, unreadCount, logout } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = (user?.name || 'Guest')
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const isFirebase = backendMode?.firebase_connected;

  const navGroups = [
    {
      label: 'Discover',
      items: [
        { to: '/dashboard', label: t('navDashboard'), icon: LayoutDashboard },
        { to: '/opportunities', label: t('navDiscover'), icon: Compass },
        { to: '/hackathons', label: t('navHackathons'), icon: Trophy },
        { to: '/workshops', label: t('navWorkshops'), icon: Presentation },
        { to: '/internships', label: t('navInternships'), icon: GraduationCap },
        { to: '/scholarships', label: t('navScholarships'), icon: Award },
        { to: '/jobs', label: t('navJobs'), icon: Building2 },
      ],
    },
    {
      label: 'AI & Evaluate',
      items: [
        { to: '/recommendations', label: t('navRecommendations'), icon: Sparkles },
        { to: '/eligibility', label: t('navEligibility'), icon: CheckSquare },
        { to: '/skills', label: t('navSkills'), icon: TrendingUp },
      ],
    },
    {
      label: 'Track',
      items: [
        { to: '/saved', label: t('navSaved'), icon: Bookmark },
        { to: '/applications', label: t('navTracker'), icon: Briefcase },
        { to: '/notifications', label: t('navNotifications'), icon: Bell, badge: true },
      ],
    },
    {
      label: 'Account',
      items: [
        { to: '/profile', label: t('navProfile'), icon: User },
        ...(user?.role === 'admin' ? [{ to: '/admin', label: t('navAdmin'), icon: Shield }] : []),
        { to: '/', label: t('navHome'), icon: Home, end: true },
      ],
    },
  ];

  return (
    <div className="app-shell">
      <div className={`sidebar-backdrop ${mobileOpen ? 'open' : ''}`} onClick={() => setMobileOpen(false)} />

      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">PF</div>
          <div>
            <div className="brand-title">PathFinder</div>
            <div className="brand-sub">{t('brandSub')}</div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
            style={{ marginLeft: 'auto', borderColor: 'rgba(255,255,255,0.2)', color: '#fff' }}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  >
                    <Icon size={16} />
                    <span>{item.label}</span>
                    {item.badge && unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {user ? (
            <>
              <div className="user-chip">
                <div className="user-avatar">{initials}</div>
                <div className="user-meta">
                  <div className="user-name">{user.name}</div>
                  <div className="user-role">
                    {user.role === 'admin' ? 'Administrator' : `${user.degree || 'Student'}${user.branch ? ` · ${user.branch}` : ''}`}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleLogout}
                style={{ background: 'rgba(255,255,255,0.09)', color: '#E7ECF2', width: '100%' }}
              >
                <LogOut size={14} /> {t('signOut')}
              </button>
            </>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Link to="/login" className="btn btn-auth btn-sm" style={{ width: '100%' }}>{t('signIn')}</Link>
              <Link to="/register" className="btn btn-sm" style={{ width: '100%', background: 'rgba(255,255,255,0.12)', color: '#fff' }}>{t('register')}</Link>
            </div>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="mobile-menu-btn" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu size={19} />
            </button>
            <div className="mode-pill hide-mobile" title="Database & API mode">
              <span className={`mode-dot ${isFirebase ? '' : 'warn'}`} />
              <span>{isFirebase ? 'Firebase Firestore Live' : 'Node.js + Express · Local Store'}</span>
            </div>
          </div>

          <div className="topbar-actions">
            <LanguageSelector compact />
            <Link to="/notifications" className="btn btn-ghost btn-icon" aria-label="Notifications" style={{ position: 'relative' }}>
              <Bell size={18} />
              {unreadCount > 0 && (
                <span style={{ position: 'absolute', top: 5, right: 5, width: 8, height: 8, borderRadius: '50%', background: 'var(--orange)' }} />
              )}
            </Link>
            {user ? (
              <Link to={user.role === 'admin' ? '/admin' : '/profile'} className="btn btn-navy btn-sm">
                {user.role === 'admin' ? <Shield size={14} /> : <User size={14} />}
                <span className="hide-mobile">{user.role === 'admin' ? 'Admin' : 'Profile'}</span>
              </Link>
            ) : (
              <Link to="/login" className="btn btn-auth btn-sm">{t('signIn')}</Link>
            )}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
