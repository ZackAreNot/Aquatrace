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
import { Button } from "@/components/ui/button";
import { RoleBadge } from "@/components/ui/status-badges";
import { SimulatorDrawer } from "@/components/SimulatorDrawer";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/locations", label: "Peta & Lokasi", icon: MapPin, end: false },
  { to: "/devices", label: "Perangkat", icon: Cpu, end: false },
  { to: "/sampling", label: "Sampling Langsung", icon: Activity, end: false },
  { to: "/history", label: "Riwayat & Detail", icon: History, end: false },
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
    (location.pathname.startsWith("/users") ? "Manajemen Akun" : "AquaTrace");

  return (
    <div className="flex min-h-screen bg-[#f4f7f9] text-slate-900">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
            <Droplets className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-base font-bold tracking-tight text-slate-900">
              AquaTrace
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              IoT Water Sampling
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Navigasi utama">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-teal-50 text-teal-800 shadow-2xs ring-1 ring-teal-200/80"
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
            <div className="pt-3 mt-3 border-t border-slate-100">
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Administrasi
              </p>
              <NavLink
                to="/users"
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-teal-50 text-teal-800 shadow-2xs ring-1 ring-teal-200/80"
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

        <div className="border-t border-slate-100 p-4 space-y-3">
          {user && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-semibold text-slate-900">
                  {user.displayName}
                </span>
                <RoleBadge role={user.role} />
              </div>
              {user.username && (
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                  {user.username}
                </p>
              )}
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start text-slate-600"
            onClick={() => void signOut()}
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </Button>
        </div>
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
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
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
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
                        "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                        isActive
                          ? "bg-teal-50 text-teal-800"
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
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                      isActive
                        ? "bg-teal-50 text-teal-800"
                        : "text-slate-600 hover:bg-slate-50",
                    )
                  }
                >
                  <Users className="h-4 w-4" />
                  Akun &amp; Peran
                </NavLink>
              )}
            </nav>
            <div className="border-t border-slate-100 p-4 space-y-3">
              {user && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium text-slate-800">
                    {user.displayName}
                  </span>
                  <RoleBadge role={user.role} />
                </div>
              )}
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => void signOut()}
              >
                <LogOut className="h-4 w-4" />
                Keluar
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base font-semibold text-slate-900 sm:text-lg">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {user && !user.canOperate && (
              <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 sm:inline-flex">
                Mode Peninjau (Baca &amp; Ekspor CSV)
              </span>
            )}
            {user?.canOperate && (
              <Button
                variant={simulatorOpen ? "default" : "outline"}
                size="sm"
                onClick={() => setSimulatorOpen((v) => !v)}
                className={
                  simulatorOpen
                    ? "bg-violet-700 hover:bg-violet-800"
                    : "border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100"
                }
              >
                <FlaskConical className="h-4 w-4" />
                <span className="hidden sm:inline">Simulator Perangkat</span>
                <span className="sm:hidden">Simulator</span>
              </Button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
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
