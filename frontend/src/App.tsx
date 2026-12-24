import LocalAudioTranscription from './LocalAudioTranscription';
import { AccountRecoveryPage } from './pages/AccountRecoveryPage';
import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { ThemeProvider } from './theme/ThemeContext';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ToastProvider, useToast } from './ui/Toast';
import { AppShell } from './layout/AppShell';
import { ForbiddenState, RouteFallback } from './ui/States';

/* ---------------------------------------------------------------------------
   Workspaces — every route is its own lazy chunk, so opening the command
   center does not download the relationship graph, Leaflet or Recharts.
   ------------------------------------------------------------------------ */

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));

const ComplaintManagementPage = lazy(() => import('./pages/ComplaintsPages').then((m) => ({ default: m.ComplaintManagementPage })));
const ComplaintDetailPage = lazy(() => import('./pages/ComplaintsPages').then((m) => ({ default: m.ComplaintDetailPage })));
const ComplaintImportPage = lazy(() => import('./pages/ComplaintsPages').then((m) => ({ default: m.ComplaintImportPage })));

const AIIntelligencePage = lazy(() => import('./pages/IntelligencePages').then((m) => ({ default: m.AIIntelligencePage })));
const IndicatorsPage = lazy(() => import('./pages/IntelligencePages').then((m) => ({ default: m.IndicatorsPage })));

const EvidenceManagementPage = lazy(() => import('./pages/EvidenceRiskPages').then((m) => ({ default: m.EvidenceManagementPage })));
const ReviewQueuePage = lazy(() => import('./pages/EvidenceRiskPages').then((m) => ({ default: m.ReviewQueuePage })));
const RiskAssessmentPage = lazy(() => import('./pages/EvidenceRiskPages').then((m) => ({ default: m.RiskAssessmentPage })));

const RelationshipGraphPage = lazy(() => import('./pages/GraphReportsPages').then((m) => ({ default: m.RelationshipGraphPage })));
const ReportsPage = lazy(() => import('./pages/GraphReportsPages').then((m) => ({ default: m.ReportsPage })));

const AISettingsPage = lazy(() => import('./pages/AdminProfilePages').then((m) => ({ default: m.AISettingsPage })));
const AuditLogsPage = lazy(() => import('./pages/AdminProfilePages').then((m) => ({ default: m.AuditLogsPage })));
const SystemSettingsPage = lazy(() => import('./pages/AdminProfilePages').then((m) => ({ default: m.SystemSettingsPage })));
const UserManagementPage = lazy(() => import('./pages/AdminProfilePages').then((m) => ({ default: m.UserManagementPage })));
const UserProfilePage = lazy(() => import('./pages/AdminProfilePages').then((m) => ({ default: m.UserProfilePage })));

const CopilotPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.CopilotPage })));
const OCRScannerPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.OCRScannerPage })));
const CampaignsPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.CampaignsPage })));
const SemanticSearchPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.SemanticSearchPage })));
const TimelinePage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.TimelinePage })));
const PhishingPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.PhishingPage })));
const HeatmapPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.HeatmapPage })));
const AlertsPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.AlertsPage })));
const ReportVerificationPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.ReportVerificationPage })));
const VoiceAssistantPage = lazy(() => import('./pages/AdvancedPages').then((m) => ({ default: m.VoiceAssistantPage })));

const ComplaintCreatePage = lazy(() => import('./pages/NewScreens').then((m) => ({ default: m.ComplaintCreatePage })));
const AccessibilityPage = lazy(() => import('./pages/NewScreens').then((m) => ({ default: m.AccessibilityPage })));
const SystemStatesPage = lazy(() => import('./pages/NewScreens').then((m) => ({ default: m.SystemStatesPage })));

/* ---------------------------------------------------------------------------
   Bridges
   The pre-redesign page modules accept a `notify` callback. This adapter feeds
   them the toast API without each workspace having to import the hook, and is
   the single place to delete once every module consumes `useToast` directly.
   ------------------------------------------------------------------------ */

type Notify = (type: 'success' | 'error' | 'info', message: string) => void;

function withNotify<P extends object>(Component: React.ComponentType<P & { notify: Notify }>) {
  return function Notified(props: P) {
    const toast = useToast();
    return <Component {...(props as P)} notify={toast.notify} />;
  };
}

const ComplaintManagement = withNotify<{ onSelectComplaint: (id: number) => void }>(ComplaintManagementPage);
const ComplaintImport = withNotify(ComplaintImportPage);
const AIIntelligence = withNotify(AIIntelligencePage);
const Indicators = withNotify<{ paymentOnly?: boolean }>(IndicatorsPage);
const EvidenceManagement = withNotify(EvidenceManagementPage);
const RiskAssessment = withNotify(RiskAssessmentPage);
const RelationshipGraph = withNotify(RelationshipGraphPage);
const Reports = withNotify(ReportsPage);
const AISettings = withNotify(AISettingsPage);
const AuditLogs = withNotify(AuditLogsPage);
const SystemSettings = withNotify(SystemSettingsPage);
const UserManagement = withNotify(UserManagementPage);
function UserProfile() {
      const { user } = useAuth();
      const { notify } = useToast();
      if (!user) return <Navigate to="/login" replace />;
      return <UserProfilePage user={user} notify={notify} />;
    }
const Copilot = withNotify(CopilotPage);
const OCRScanner = withNotify(OCRScannerPage);
const Campaigns = withNotify(CampaignsPage);
const SemanticSearch = withNotify(SemanticSearchPage);
const Timeline = withNotify(TimelinePage);
const Phishing = withNotify(PhishingPage);
const Heatmap = withNotify(HeatmapPage);
const Alerts = withNotify(AlertsPage);
const ReportVerification = withNotify(ReportVerificationPage);
const VoiceAssistant = withNotify(VoiceAssistantPage);
const ComplaintCreate = withNotify(ComplaintCreatePage);

function ComplaintRegisterRoute() {
  const navigate = useNavigate();
  return <ComplaintManagement onSelectComplaint={(id: number) => navigate(`/complaints/${id}`)} />;
}

function ReviewQueueRoute() {
  const navigate = useNavigate();
  const toast = useToast();
  return <ReviewQueuePage onSelectComplaint={(id: number) => navigate(`/complaints/${id}`)} notify={toast.notify} />;
}

function ComplaintDetailRoute() {
  const params = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const id = Number(params.id);

  useEffect(() => {
    if (!params.id || Number.isNaN(id)) navigate('/complaints', { replace: true });
  }, [params.id, id, navigate]);

  if (Number.isNaN(id)) return null;
  return <ComplaintDetailPage complaintId={id} notify={toast.notify} />;
}

/** Payment intelligence reuses the indicator explorer scoped to payment data. */
function PaymentIntelligenceRoute() {
  return <Indicators paymentOnly />;
}

/* ---------------------------------------------------------------------------
   Guards
   ------------------------------------------------------------------------ */

function BootScreen() {
  return (
    <div className="grid min-h-screen place-items-center bg-page">
      <div className="flex flex-col items-center gap-4">
        <img src="/brand/kaval-icon.png" alt="" width={56} height={56} className="kaval-session-emblem object-contain" />
        <div className="h-0.5 w-32 overflow-hidden rounded-full bg-[var(--line)]">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-gold" />
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-dim">Restoring session</p>
      </div>
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <BootScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { isAdmin, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <BootScreen />;
  if (!isAdmin) return <ForbiddenState title={t('state.forbiddenTitle')} body={t('state.forbiddenBody')} />;
  return <>{children}</>;
}

function LoginRoute() {
  const { user, loading, needsSetup } = useAuth();
  if (loading) return <BootScreen />;
  if (user) return <Navigate to="/" replace />;
  return <>
      <LoginPage needsSetup={needsSetup} onAuthenticated={() => undefined} onSetupComplete={() => undefined} />
      {!needsSetup && (
        <div className="fixed bottom-4 right-4 z-50">
          <a href="/forgot-password"
             className="rounded-lg bg-[#590014] px-4 py-3 text-sm text-[#FFD700]">
            Forgot Password?
          </a>
        </div>
      )}
    </>;
}

/** `/logout` revokes the token on the server, then returns to the login plate. */
function LogoutRoute() {
  const { logout } = useAuth();
  useEffect(() => {
    void logout();
  }, [logout]);
  return <Navigate to="/login" replace />;
}

function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-dim">404</p>
        <h1 className="mt-2 font-display text-lg font-semibold text-ink">This workspace does not exist</h1>
        <p className="mt-1.5 text-[12.5px] text-secondary">
          The address may be mistyped, or the workspace was renamed during the redesign.
        </p>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------------
   Route table
   ------------------------------------------------------------------------ */

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <BrowserRouter>
            <AuthProvider>
              <Suspense fallback={<BootScreen />}>
                <Routes>
                  <Route path="/login" element={<LoginRoute />} />

                  <Route path="/forgot-password" element={<AccountRecoveryPage mode="forgot" />} />
                  <Route path="/reset-password" element={<AccountRecoveryPage mode="reset" />} />
                  <Route path="/verify-email" element={<RequireAuth><AccountRecoveryPage mode="verify" /></RequireAuth>} />

                  <Route path="/logout" element={<LogoutRoute />} />

                  <Route
                    element={
                      <RequireAuth>
                        <AppShell />
                      </RequireAuth>
                    }
                  >
                    {/* 02 — Intelligence Command Center */}
                    <Route index element={<DashboardPage />} />

                    {/* 03–06 — Complaints */}
                    <Route path="complaints" element={<ComplaintRegisterRoute />} />
                    <Route path="complaints/new" element={<ComplaintCreate />} />
                    <Route path="complaints/import" element={<ComplaintImport />} />
                    <Route path="complaints/:id" element={<ComplaintDetailRoute />} />

                    {/* 07–11 — Intelligence */}
                    <Route path="copilot" element={<Copilot />} />
                    <Route path="pipeline" element={<AIIntelligence />} />
                    <Route path="search" element={<SemanticSearch />} />
                    <Route path="campaigns" element={<Campaigns />} />
                    <Route path="timeline" element={<Timeline />} />

                    {/* 12–20 — Investigation */}
                    <Route path="review" element={<ReviewQueueRoute />} />
                    <Route path="evidence" element={<EvidenceManagement />} />
                    <Route path="indicators" element={<Indicators />} />
                    <Route path="ocr" element={<OCRScanner />} />
                    <Route path="graph" element={<RelationshipGraph />} />
                    <Route path="risk" element={<RiskAssessment />} />
                    <Route path="phishing" element={<Phishing />} />
                    <Route path="payments" element={<PaymentIntelligenceRoute />} />
                    <Route path="heatmap" element={<Heatmap />} />
                    <Route path="alerts" element={<Alerts />} />

                    {/* 22–24 — Records */}
                    <Route path="reports" element={<Reports />} />
                    <Route path="reports/verify" element={<ReportVerification />} />
                    <Route
                      path="audit"
                      element={
                        <RequireAdmin>
                          <AuditLogs />
                        </RequireAdmin>
                      }
                    />

                    {/* 25–29 — Administration */}
                    <Route
                      path="users"
                      element={
                        <RequireAdmin>
                          <UserManagement />
                        </RequireAdmin>
                      }
                    />
                    <Route
                      path="settings/ai"
                      element={
                        <RequireAdmin>
                          <AISettings />
                        </RequireAdmin>
                      }
                    />
                    <Route
                      path="settings/system"
                      element={
                        <RequireAdmin>
                          <SystemSettings />
                        </RequireAdmin>
                      }
                    />
                    <Route path="profile" element={
      <>
        <UserProfile />
        <a href="/verify-email"
           className="inline-block mt-4 rounded-lg bg-[#590014] px-4 py-3 text-[#FFD700]">
          Verify Registered Email
        </a>
      </>
    } />
                    <Route path="settings/accessibility" element={<AccessibilityPage />} />

                    {/* 10 — Voice assistant + 30 — system states */}
                    <Route path="voice" element={<><VoiceAssistant /><LocalAudioTranscription /></>} />
                    <Route path="states" element={<SystemStatesPage />} />

                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Routes>
              </Suspense>
            </AuthProvider>
          </BrowserRouter>
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
