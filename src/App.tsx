import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { authDestination } from "./lib/authDestination";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { Toaster } from "./components/Toaster";
import { useToast } from "./hooks/useToast";
import { isStudentRole, STAFF_SIGN_IN_MESSAGE } from "./lib/consumerAccess";
const CurveCover = lazy(() => import("./curve/CurveCover"));
const VisualLessons = lazy(() => import("./learning/lessons/LessonWorkspace"));
const IntelligentOnboarding = lazy(() =>
  import("./learning/onboarding/IntelligentOnboarding").then((m) => ({
    default: m.IntelligentOnboarding,
  })),
);
const LectureNotebook = lazy(() => import("./learning/lectures/LectureNotebook"));
const Auth = lazy(() =>
  import("./learning/Auth").then((m) => ({ default: m.LearningAuth })),
);
const LearningEntry = lazy(() =>
  import("./learning/Onboarding").then((m) => ({ default: m.LearningEntry })),
);

const PublicReceipt = lazy(() =>
  import("./pages/PublicReceipt").then((m) => ({ default: m.PublicReceipt })),
);
const CurveApp = lazy(() =>
  import("./curve/CurveApp").then((m) => ({ default: m.CurveApp })),
);
const LearningLanding = lazy(() =>
  import("./learning/Landing").then((m) => ({ default: m.LearningLanding })),
);
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
function LoadingScreen() {
  return (
    <div
      role="status"
      className="grid min-h-screen place-items-center bg-[#15191a] text-[#e7e9e7]"
    >
      <div className="text-center">
        <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#61e4be]/20 border-t-[#61e4be]" />
        <p className="mt-4 text-sm text-[#8b9293]">Loading Curve...</p>
      </div>
    </div>
  );
}

function AppContent() {
  const { user, loading, role, accountType, signOut } = useAuth();
  const { toasts, removeToast } = useToast();
  const location = useLocation();
  const next = new URLSearchParams(location.search).get("next");
  const authReturn = authDestination(next);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !import.meta.env.DEV) return;
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations.map((registration) => registration.unregister()),
        ),
      )
      .catch(() => undefined);
  }, []);

  if (loading) return <LoadingScreen />;
  if (user && !isStudentRole(role || accountType || user.user_metadata?.role)) {
    return (
      <div className="learn loading-state">
        <p>{STAFF_SIGN_IN_MESSAGE}</p>
        <button className="learn-button dark" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    );
  }

  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        {/* Public Shareable Receipts & Informational Pages */}
        <Route path="/m/:slug" element={<PublicReceipt />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/" element={<VisualLessons />} />
        <Route path="/cover" element={<CurveCover />} />
        <Route path="/c/:chatId" element={<VisualLessons />} />
        <Route path="/pricing" element={<VisualLessons />} />
        <Route path="/subscription" element={<VisualLessons />} />
        <Route path="/previous" element={<Navigate to="/" replace />} />
        <Route path="/subjects" element={<VisualLessons />} />
        <Route path="/paths" element={<VisualLessons />} />
        <Route path="/paths/:pathId" element={<VisualLessons />} />
        <Route path="/onboarding" element={<IntelligentOnboarding />} />
        <Route path="/lecture-notebook" element={user
          ? <LectureNotebook />
          : <Navigate to="/auth?next=/lecture-notebook" replace />} />
        <Route path="/lessons" element={<Navigate to="/" replace />} />
        <Route path="/workspace" element={<Navigate to="/" replace />} />
        <Route path="/demo" element={<Navigate to="/" replace />} />
        <Route path="/demo/previous" element={<Navigate to="/" replace />} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route
          path="/auth"
          element={user ? <Navigate to={authReturn} replace /> : <Auth />}
        />
        <Route path="/demo/onboarding" element={<Navigate to="/onboarding" replace />} />
        <Route
          path="/emergency/:enrollmentId"
          element={<Navigate to={user ? "/library" : "/auth"} replace />}
        />
        <Route
          path="/emergency"
          element={<Navigate to={user ? "/library" : "/auth"} replace />}
        />

        {!user ? (
          <>
            <Route path="/classic" element={<LearningLanding />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <Route
            path="*"
            element={
              <LearningEntry key={user.id}>
                <CurveApp />
              </LearningEntry>
            }
          />
        )}
      </Routes>
      <Toaster toasts={toasts} removeToast={removeToast} />
    </Suspense>
  );
}

export function App() {
  return (
    <Router>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </Router>
  );
}

export default App;
