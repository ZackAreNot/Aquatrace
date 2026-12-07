import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useConvexAuth } from "convex/react";
import { Toaster } from "sonner";
import { Loader2 } from "lucide-react";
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

export default function App() {
  const { isAuthenticated, isLoading } = useConvexAuth();

  if (isLoading) {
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
          Memuat AquaTrace…
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors closeButton />
      {!isAuthenticated ? (
        <Routes>
          <Route path="*" element={<LoginPage />} />
        </Routes>
      ) : (
        <Routes>
          <Route element={<Layout />}>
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
      )}
    </BrowserRouter>
  );
}
