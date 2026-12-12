import { lazy, useCallback, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useConvexAuth } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { Toaster } from "sonner";
import { Loader2 } from "lucide-react";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { Brand } from "@/components/Brand";
import { Layout } from "@/components/Layout";
import { LoginPage } from "@/pages/LoginPage";

const DashboardPage = lazy(() =>
  import("@/pages/DashboardPage").then(({ DashboardPage }) => ({
    default: DashboardPage,
  })),
);
const LocationsPage = lazy(() =>
  import("@/pages/LocationsPage").then(({ LocationsPage }) => ({
    default: LocationsPage,
  })),
);
const DevicesPage = lazy(() =>
  import("@/pages/DevicesPage").then(({ DevicesPage }) => ({
    default: DevicesPage,
  })),
);
const LiveSamplingPage = lazy(() =>
  import("@/pages/LiveSamplingPage").then(({ LiveSamplingPage }) => ({
    default: LiveSamplingPage,
  })),
);
const HistoryPage = lazy(() =>
  import("@/pages/HistoryPage").then(({ HistoryPage }) => ({
    default: HistoryPage,
  })),
);
const SessionDetailPage = lazy(() =>
  import("@/pages/SessionDetailPage").then(({ SessionDetailPage }) => ({
    default: SessionDetailPage,
  })),
);
const ComparePage = lazy(() =>
  import("@/pages/ComparePage").then(({ ComparePage }) => ({
    default: ComparePage,
  })),
);
const UsersPage = lazy(() =>
  import("@/pages/UsersPage").then(({ UsersPage }) => ({
    default: UsersPage,
  })),
);

function AuthStatusScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas text-navy">
      <Brand />
      <div
        role="status"
        className="flex items-center gap-2 text-sm font-medium text-slate-600"
      >
        <Loader2
          aria-hidden="true"
          className="size-4 motion-safe:animate-spin"
        />
        {message}
      </div>
    </div>
  );
}

function resolvePostLoginPath(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (
    typeof from === "string" &&
    from.startsWith("/") &&
    !from.startsWith("//") &&
    !from.startsWith("/login")
  ) {
    return from;
  }
  return "/";
}

function AppRoutes() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signOut } = useAuthActions();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = useCallback(async () => {
    if (isSigningOut) return;
    // Unmount authenticated routes & unsubscribe Convex queries FIRST so
    // revoking the server session inside signOut() never fires UNAUTHENTICATED
    // errors into still-mounted pages, and reset the URL cleanly to /login.
    setIsSigningOut(true);
    navigate("/login", { replace: true, state: null });
    await new Promise<void>((resolve) => window.setTimeout(resolve, 60));
    try {
      await signOut();
    } finally {
      setIsSigningOut(false);
    }
  }, [isSigningOut, navigate, signOut]);

  if (isLoading || isSigningOut) {
    return (
      <AuthStatusScreen
        message={
          isSigningOut ? "Keluar dari AquaTrace…" : "Memuat AquaTrace…"
        }
      />
    );
  }

  const resetKey = `${isAuthenticated ? "auth" : "guest"}:${location.pathname}`;

  if (!isAuthenticated) {
    const requestedPath = `${location.pathname}${location.search}${location.hash}`;
    const redirectState =
      location.pathname !== "/" && !location.pathname.startsWith("/login")
        ? { from: requestedPath }
        : null;

    return (
      <AppErrorBoundary resetKey={resetKey}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="*"
            element={<Navigate to="/login" replace state={redirectState} />}
          />
        </Routes>
      </AppErrorBoundary>
    );
  }

  const postLoginTarget = resolvePostLoginPath(location.state);

  return (
    <AppErrorBoundary resetKey={resetKey}>
      <Routes>
        <Route
          path="/login"
          element={<Navigate to={postLoginTarget} replace />}
        />
        <Route element={<Layout onSignOut={handleSignOut} />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/locations" element={<LocationsPage />} />
          <Route path="/devices" element={<DevicesPage />} />
          <Route path="/sampling" element={<LiveSamplingPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/history/:sessionId" element={<SessionDetailPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AppErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors closeButton />
      <AppRoutes />
    </BrowserRouter>
  );
}
