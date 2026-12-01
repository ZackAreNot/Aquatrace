import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useConvexAuth } from "convex/react";
import { Toaster } from "sonner";
import { Droplets, Loader2 } from "lucide-react";
import { Layout } from "@/components/Layout";
import { LoginPage } from "@/pages/LoginPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { LocationsPage } from "@/pages/LocationsPage";
import { DevicesPage } from "@/pages/DevicesPage";
import { LiveSamplingPage } from "@/pages/LiveSamplingPage";
import { HistoryPage } from "@/pages/HistoryPage";
import { SessionDetailPage } from "@/pages/SessionDetailPage";
import { ComparePage } from "@/pages/ComparePage";
import { UsersPage } from "@/pages/UsersPage";

export default function App() {
  const { isAuthenticated, isLoading } = useConvexAuth();

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#f4f7f9] text-slate-600">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
          <Droplets className="h-6 w-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          Memuat AquaTrace...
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
