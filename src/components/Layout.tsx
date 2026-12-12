import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "convex/react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Activity,
  BarChart3,
  Cpu,
  FlaskConical,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Users,
  X,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import diver from "@/assets/diver.webp";
import { Brand } from "@/components/Brand";
import { SimulatorDrawer } from "@/components/SimulatorDrawer";

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{
    "aria-hidden"?: boolean;
    size?: number;
    strokeWidth?: number;
  }>;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/locations", label: "Peta & Lokasi", icon: MapPin },
  { to: "/devices", label: "Perangkat", icon: Cpu },
  { to: "/sampling", label: "Sampling", icon: Activity },
  { to: "/history", label: "Riwayat", icon: History },
  { to: "/compare", label: "Perbandingan", icon: BarChart3 },
];
const ADMIN_ITEM: NavItem = { to: "/users", label: "Akun & Peran", icon: Users };
const ROLE_LABELS = {
  admin: "Admin",
  operator: "Operator",
  reviewer: "Peninjau",
};

interface IndicatorMetrics {
  y: number;
  height: number;
  visible: boolean;
  durationMs: number;
}

function RailNav({
  items,
  pathname,
  canOperate,
  simulatorOpen,
  onNavigate,
  onOpenSimulator,
}: {
  items: NavItem[];
  pathname: string;
  canOperate: boolean;
  simulatorOpen: boolean;
  onNavigate: () => void;
  onOpenSimulator: () => void;
}) {
  const navRef = useRef<HTMLElement | null>(null);
  const prevYRef = useRef<number | null>(null);
  const [animated, setAnimated] = useState(false);
  const [metrics, setMetrics] = useState<IndicatorMetrics>({
    y: 0,
    height: 40,
    visible: false,
    durationMs: 360,
  });

  const measure = useCallback((allowAnimate: boolean) => {
    const nav = navRef.current;
    if (!nav) return;
    const activeEl = nav.querySelector<HTMLElement>(
      '.rail-link[aria-current="page"]',
    );
    if (!activeEl) {
      setMetrics((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const nextY = activeEl.offsetTop;
    const nextHeight = activeEl.offsetHeight;
    const delta =
      prevYRef.current !== null ? Math.abs(nextY - prevYRef.current) : 0;
    // Scale duration gently by travel distance so short hops stay snappy and long jumps feel fluid
    const durationMs = Math.round(
      Math.min(480, Math.max(300, 270 + delta * 0.45)),
    );
    prevYRef.current = nextY;

    setAnimated(allowAnimate);
    setMetrics({
      y: nextY,
      height: nextHeight,
      visible: true,
      durationMs,
    });
  }, []);

  // Measure immediately on route / item list changes
  useLayoutEffect(() => {
    measure(prevYRef.current !== null);
  }, [pathname, items.length, measure]);

  // Enable smooth transitions after initial paint without animating from y=0
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setAnimated(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  // Keep pill aligned cleanly when window or sidebar resizes
  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure(false));
    observer.observe(nav);
    return () => observer.disconnect();
  }, [measure]);

  const indicatorStyle = {
    "--indicator-y": `${metrics.y}px`,
    "--indicator-h": `${metrics.height}px`,
    "--indicator-dur": `${metrics.durationMs}ms`,
  } as CSSProperties;

  return (
    <nav
      ref={navRef}
      aria-label="Navigasi utama"
      className="rail-nav"
      data-indicator-ready={metrics.visible ? "true" : "false"}
    >
      <span
        aria-hidden="true"
        className="rail-indicator"
        data-visible={metrics.visible ? "true" : "false"}
        data-animated={animated ? "true" : "false"}
        style={indicatorStyle}
      />

      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          className="rail-link"
          onClick={onNavigate}
        >
          <Icon aria-hidden={true} size={18} strokeWidth={1.75} />
          <span>{label}</span>
        </NavLink>
      ))}

      {canOperate && (
        <button
          type="button"
          className="rail-link"
          aria-expanded={simulatorOpen}
          data-sim-open={simulatorOpen ? "true" : "false"}
          onClick={onOpenSimulator}
        >
          <FlaskConical aria-hidden={true} size={18} strokeWidth={1.75} />
          <span>Simulator</span>
        </button>
      )}
    </nav>
  );
}

export function Layout({
  onSignOut,
}: {
  onSignOut: () => Promise<void> | void;
}) {
  const user = useQuery(api.users.getCurrentUser);
  const { pathname } = useLocation();
  const contentRef = useRef<HTMLElement>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const isDashboard = pathname === "/";
  const items = user?.isAdmin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;
  const pageTitle =
    [...NAV_ITEMS, ADMIN_ITEM].find(
      ({ to }) => pathname === to || pathname.startsWith(`${to}/`),
    )?.label ?? "AquaTrace";
  const routeKey = pathname.split("/")[1] || "dashboard";

  useLayoutEffect(() => {
    contentRef.current?.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const desktop = window.matchMedia("(min-width: 60rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileMenuOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [mobileMenuOpen]);

  function openSimulator() {
    setMobileMenuOpen(false);
    setSimulatorOpen(true);
  }

  function renderRailContent() {
    return (
      <>
        <div className="rail-profile">
          <div className="profile-ring">
            <div className="profile-portrait">
              <img src={diver} alt="" />
            </div>
          </div>
          <strong title={user?.displayName}>
            {user?.displayName ?? "AquaTrace"}
          </strong>
          <p>
            {user && ROLE_LABELS[user.role]}
            {user?.username && user.username !== user.displayName && (
              <span title={user.username}> · {user.username}</span>
            )}
          </p>
        </div>

        <RailNav
          items={items}
          pathname={pathname}
          canOperate={Boolean(user?.canOperate)}
          simulatorOpen={simulatorOpen}
          onNavigate={() => setMobileMenuOpen(false)}
          onOpenSimulator={openSimulator}
        />

        <div className="rail-foot">
          <div className="rail-parameters">
            <span>Parameter air</span>
            <ul aria-label="Parameter pengukuran">
              <li>pH</li>
              <li>TDS</li>
              <li>°C</li>
            </ul>
          </div>
          <div className="rail-signature">
            <Brand />
            <button
              type="button"
              aria-label="Keluar"
              title="Keluar"
              onClick={() => {
                setMobileMenuOpen(false);
                setSimulatorOpen(false);
                void onSignOut();
              }}
            >
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <Dialog.Root open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
      <div className="workspace-stage">
        <div className="workspace-frame">
          <aside className="workspace-rail desktop-rail">
            {renderRailContent()}
          </aside>
          <div className="workspace-body">
            <header className="mobile-head">
              <Dialog.Trigger asChild>
                <button type="button" aria-label="Buka menu navigasi">
                  <Menu size={21} aria-hidden="true" />
                </button>
              </Dialog.Trigger>
              <Brand />
              {user?.canOperate && (
                <button
                  type="button"
                  className="mobile-simulator"
                  aria-label="Simulator"
                  aria-expanded={simulatorOpen}
                  onClick={openSimulator}
                >
                  <FlaskConical size={18} aria-hidden="true" />
                </button>
              )}
            </header>
            <main
              id="konten-utama"
              ref={contentRef}
              aria-labelledby="workspace-title"
              tabIndex={0}
              className={isDashboard ? "dashboard-main" : "workspace-page"}
            >
              <div key={routeKey} className="route-view">
                <h1
                  id="workspace-title"
                  className={isDashboard ? "sr-only" : "workspace-title"}
                >
                  {isDashboard ? "Dashboard AquaTrace" : pageTitle}
                </h1>
                <Suspense
                  fallback={
                    <p role="status" className="py-4 text-sm text-slate-600">
                      Memuat halaman…
                    </p>
                  }
                >
                  <Outlet />
                </Suspense>
              </div>
            </main>
          </div>
        </div>
      </div>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-navy/55" />
        <Dialog.Content
          aria-describedby={undefined}
          className="workspace-rail mobile-rail"
        >
          <Dialog.Title className="sr-only">Navigasi AquaTrace</Dialog.Title>
          <Dialog.Close asChild>
            <button
              type="button"
              className="rail-close"
              aria-label="Tutup menu"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </Dialog.Close>
          {renderRailContent()}
        </Dialog.Content>
      </Dialog.Portal>

      {user?.canOperate && (
        <SimulatorDrawer
          open={simulatorOpen}
          onClose={() => setSimulatorOpen(false)}
        />
      )}
    </Dialog.Root>
  );
}
