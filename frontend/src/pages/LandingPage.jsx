import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Compass, CheckSquare, Bell,
  Globe, Trophy, Presentation, GraduationCap, Award, Building2,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { LanguageSelector } from '../components/LanguageSelector';

export function LandingPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const [overview, setOverview] = useState(null);

  useEffect(() => {
    api.publicOverview().then(setOverview).catch(() => {});
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--ivory)' }}>
      {/* Header with Language Selector */}
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-mark">PF</div>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 17, color: 'var(--navy)' }}>
                PathFinder
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {t('brandSub')}
              </div>
            </div>
          </Link>

          <nav style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Link to="/opportunities" className="btn btn-ghost btn-sm hide-mobile">{t('navDiscover')}</Link>
            <LanguageSelector compact />
            {user ? (
              <Link to={user.role === 'admin' ? '/admin' : '/dashboard'} className="btn btn-auth btn-sm">
                {user.role === 'admin' ? t('navAdmin') : t('navDashboard')} <ArrowRight size={14} />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-outline btn-sm">{t('signIn')}</Link>
                <Link to="/register" className="btn btn-auth btn-sm">{t('register')}</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="landing-hero">
        <div className="landing-hero-inner">
          <div>
            <div className="hero-eyebrow">
              <Globe size={13} /> {t('heroEyebrow')}
            </div>
            <h1>{t('heroTitle')}</h1>
            <p>{t('heroSubtitle')}</p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 26 }}>
              <Link to={user ? '/dashboard' : '/register'} className="btn btn-auth btn-lg">
                {user ? t('navDashboard') : t('getStartedBtn')} <ArrowRight size={17} />
              </Link>
              <Link
                to="/opportunities"
                className="btn btn-lg"
                style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid rgba(255,255,255,0.22)' }}
              >
                <Compass size={17} /> {t('browseBtn')}
              </Link>
            </div>

            {overview && (
              <div style={{ display: 'flex', gap: 26, flexWrap: 'wrap', marginTop: 32, paddingTop: 22, borderTop: '1px solid rgba(255,255,255,0.14)' }}>
                <div>
                  <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#fff' }}>{overview.ongoing_opportunities}</div>
                  <div style={{ fontSize: 12, color: '#BFD0DC' }}>{t('ongoing')}</div>
                </div>
                <div>
                  <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#C6E3D1' }}>{overview.upcoming_opportunities}</div>
                  <div style={{ fontSize: 12, color: '#BFD0DC' }}>{t('upcoming')}</div>
                </div>
                <div>
                  <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#F5C487' }}>{overview.closing_soon_opportunities}</div>
                  <div style={{ fontSize: 12, color: '#BFD0DC' }}>{t('closingSoon')}</div>
                </div>
                <div>
                  <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: '#fff' }}>{overview.languages_count}</div>
                  <div style={{ fontSize: 12, color: '#BFD0DC' }}>Indian Languages</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Dedicated Categories Grid */}
      <section className="landing-section">
        <div style={{ marginBottom: 22 }}>
          <span className="badge badge-teal">Dedicated Categories</span>
          <h2 style={{ fontSize: 28, fontWeight: 800, marginTop: 8 }}>Explore Ongoing & Upcoming Opportunities</h2>
        </div>
        <div className="grid-3">
          {[
            { to: '/hackathons', icon: Trophy, title: 'Hackathons', desc: 'Separate Ongoing Hackathons and Upcoming Hackathons with prize pools & dates.' },
            { to: '/workshops', icon: Presentation, title: 'Workshops', desc: 'Ongoing & upcoming live technical, cloud, AI, and career workshops.' },
            { to: '/internships', icon: GraduationCap, title: 'Internships', desc: 'Paid & unpaid student internships across online, offline, and hybrid modes.' },
            { to: '/scholarships', icon: Award, title: 'Scholarships', desc: 'Merit, STEM, and research scholarships with clear eligibility criteria.' },
            { to: '/jobs', icon: Building2, title: 'Jobs', desc: 'Entry-level graduate roles sourced from trusted career platforms.' },
            { to: '/eligibility', icon: CheckSquare, title: 'Eligibility Checker', desc: 'Instant Eligible, Not Eligible, or Profile Info Missing verdicts with alternatives.' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className="card card-hover" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div className="kpi-icon teal"><Icon size={18} /></div>
                <h3 style={{ fontSize: 17 }}>{item.title}</h3>
                <p className="text-sm text-secondary">{item.desc}</p>
                <span className="text-xs fw-700 text-orange" style={{ marginTop: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Explore <ArrowRight size={13} />
                </span>
              </Link>
            );
          })}
        </div>

        <div className="card" style={{ marginTop: 36, background: 'var(--navy)', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20, flexWrap: 'wrap', padding: '26px 30px' }}>
          <div>
            <h2 style={{ color: '#fff', fontSize: 22 }}>Ready for AI-matched opportunities in your language?</h2>
            <p style={{ color: '#BFD0DC', marginTop: 5, fontSize: 14 }}>
              Log in as a student, register free, or preview the backend-protected Admin Dashboard.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/login" className="btn btn-lg" style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid rgba(255,255,255,0.22)' }}>
              {t('signIn')}
            </Link>
            <Link to="/register" className="btn btn-auth btn-lg">{t('register')} <ArrowRight size={16} /></Link>
          </div>
        </div>

        <div className="sample-banner" style={{ marginTop: 24, marginBottom: 0 }}>
          <Bell size={15} color="#23364D" />
          <span><strong>{t('sampleNote')}</strong> {t('sampleBody')}</span>
        </div>
      </section>

      <footer style={{ borderTop: '1px solid var(--border)', background: 'var(--white)', padding: '20px 24px', textAlign: 'center', fontSize: 13, color: 'var(--ink-secondary)' }}>
        <strong style={{ color: 'var(--navy)' }}>PathFinder</strong> — Discover Opportunities. Develop Skills. Build Your Future.
      </footer>
    </div>
  );
}
