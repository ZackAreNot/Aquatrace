import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import {
  Activity,
  BarChart3,
  Cpu,
  Droplets,
  FlaskConical,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { RoleBadge } from "@/components/ui/status-badges";
import { SimulatorDrawer } from "@/components/SimulatorDrawer";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/locations", label: "Peta & Lokasi", icon: MapPin, end: false },
  { to: "/devices", label: "Perangkat", icon: Cpu, end: false },
  { to: "/sampling", label: "Sampling", icon: Activity, end: false },
  { to: "/history", label: "Riwayat", icon: History, end: false },
  { to: "/compare", label: "Perbandingan", icon: BarChart3, end: false },
];

export function Layout() {
  const user = useQuery(api.users.getCurrentUser);
  const { signOut } = useAuthActions();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);

  const pageTitle =
    NAV_ITEMS.find((n) =>
      n.end ? location.pathname === n.to : location.pathname.startsWith(n.to),
    )?.label ??
    (location.pathname.startsWith("/users") ? "Akun & Peran" : "AquaTrace");

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200/75 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Droplets className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900">
            AquaTrace
          </span>
        </div>

        <nav className="flex-1 space-y-0.5 px-3 py-2" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </NavLink>
            );
          })}

          {user?.isAdmin && (
            <div className="pt-4">
              <NavLink
                to="/users"
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                  )
                }
              >
                <Users className="h-4 w-4 shrink-0" />
                Akun &amp; Peran
              </NavLink>
            </div>
          )}
        </nav>

        {user && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-800">
                {user.displayName}
              </p>
              <div className="mt-1">
                <RoleBadge role={user.role} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              title="Keluar"
              aria-label="Keluar"
              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/35"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 max-w-[82vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Droplets className="h-4 w-4" />
                </div>
                <span className="text-base font-bold text-slate-900">
                  AquaTrace
                </span>
              </div>
              <button
                type="button"
                aria-label="Tutup menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-0.5 px-3 py-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                        isActive
                          ? "bg-blue-50 text-blue-700"
                          : "text-slate-600 hover:bg-slate-50",
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
              {user?.isAdmin && (
                <NavLink
                  to="/users"
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium",
                      isActive
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-600 hover:bg-slate-50",
                    )
                  }
                >
                  <Users className="h-4 w-4" />
                  Akun &amp; Peran
                </NavLink>
              )}
            </nav>
            {user && (
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-800">
                    {user.displayName}
                  </p>
                  <div className="mt-1">
                    <RoleBadge role={user.role} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  aria-label="Keluar"
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/90 px-4 backdrop-blur-sm sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base font-semibold tracking-tight text-slate-900">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {user && !user.canOperate && (
              <span className="text-xs text-slate-500">Mode Peninjau</span>
            )}
            {user?.canOperate && (
              <button
                type="button"
                onClick={() => setSimulatorOpen((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  simulatorOpen
                    ? "bg-blue-600 text-white"
                    : "bg-blue-50 text-blue-700 hover:bg-blue-100",
                )}
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Simulator
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </main>
      </div>

      {/* Persistent Simulator Drawer for Operator/Admin */}
      {user?.canOperate && (
        <SimulatorDrawer
          open={simulatorOpen}
          onClose={() => setSimulatorOpen(false)}
        />
      )}
    </div>
  );
}
