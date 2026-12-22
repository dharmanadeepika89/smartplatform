import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { LoadingState } from './components/UiFeedback';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { OpportunitiesPage } from './pages/OpportunitiesPage';
import { OpportunityDetailPage } from './pages/OpportunityDetailPage';
import { EligibilityCheckerPage } from './pages/EligibilityCheckerPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { SkillGapPage } from './pages/SkillGapPage';
import { ApplicationTrackerPage } from './pages/ApplicationTrackerPage';
import { SavedOpportunitiesPage } from './pages/SavedOpportunitiesPage';
import { NotificationsCalendarPage } from './pages/NotificationsCalendarPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div style={{ padding: 48 }}><LoadingState label="Checking your session..." /></div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <ToastProvider>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              {/* 1. Landing Page */}
              <Route path="/" element={<LandingPage />} />
              {/* 2. Login */}
              <Route path="/login" element={<LoginPage />} />
              {/* 3. Registration */}
              <Route path="/register" element={<RegisterPage />} />
              {/* Legacy /auth redirect */}
              <Route path="/auth" element={<Navigate to="/login" replace />} />
              {/* 4. Forgot Password */}
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* 5. Student Dashboard */}
              <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
              {/* 6. Student Profile */}
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

              {/* 7. Discover Opportunities */}
              <Route path="/opportunities" element={<Layout><OpportunitiesPage /></Layout>} />
              {/* 8. Hackathons (Ongoing & Upcoming tabs) */}
              <Route path="/hackathons" element={<Layout><OpportunitiesPage presetCategory="Hackathon" pageTitle="Hackathons" pageSubtitle="Browse Ongoing Hackathons and Upcoming Hackathons from Startup India, official hackathon sites, and colleges." showOngoingUpcomingTabs /></Layout>} />
              {/* 9. Workshops (Ongoing & Upcoming tabs) */}
              <Route path="/workshops" element={<Layout><OpportunitiesPage presetCategory="Workshop" pageTitle="Workshops" pageSubtitle="Discover Ongoing Workshops and Upcoming Workshops to build practical career skills." showOngoingUpcomingTabs /></Layout>} />
              {/* 10. Internships */}
              <Route path="/internships" element={<Layout><OpportunitiesPage presetCategory="Internship" pageTitle="Internship Opportunities" pageSubtitle="Filter paid & unpaid internships across online, offline, and hybrid modes." /></Layout>} />
              {/* 11. Scholarships */}
              <Route path="/scholarships" element={<Layout><OpportunitiesPage presetCategory="Scholarship" pageTitle="Scholarship Opportunities" pageSubtitle="Merit, STEM, and research scholarships with clear eligibility criteria." /></Layout>} />
              {/* 12. Jobs */}
              <Route path="/jobs" element={<Layout><OpportunitiesPage presetCategory="Job" pageTitle="Job Opportunities" pageSubtitle="Entry-level graduate jobs from trusted platforms like Indeed and LinkedIn." /></Layout>} />
              {/* 13. Opportunity Details */}
              <Route path="/opportunities/:id" element={<Layout><OpportunityDetailPage /></Layout>} />

              {/* 14. Eligibility Checker */}
              <Route path="/eligibility" element={<ProtectedRoute><EligibilityCheckerPage /></ProtectedRoute>} />
              {/* AI Recommendations */}
              <Route path="/recommendations" element={<ProtectedRoute><RecommendationsPage /></ProtectedRoute>} />
              {/* 15. Saved Opportunities */}
              <Route path="/saved" element={<ProtectedRoute><SavedOpportunitiesPage /></ProtectedRoute>} />
              {/* 16. Application Tracker */}
              <Route path="/applications" element={<ProtectedRoute><ApplicationTrackerPage /></ProtectedRoute>} />
              {/* 17. Skill Gap Analysis */}
              <Route path="/skills" element={<ProtectedRoute><SkillGapPage /></ProtectedRoute>} />
              {/* 18. Notifications */}
              <Route path="/notifications" element={<ProtectedRoute><NotificationsCalendarPage /></ProtectedRoute>} />
              {/* 19. Admin Dashboard (Role Protected) */}
              <Route path="/admin" element={<ProtectedRoute adminOnly><AdminDashboardPage /></ProtectedRoute>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </ToastProvider>
  );
}
