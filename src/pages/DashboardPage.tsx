import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { ArrowRight, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  OnlineBadge,
  SessionStatusBadge,
  SimulationBadge,
} from "@/components/ui/status-badges";
import {
  extractErrorMessage,
  formatNumber,
  formatRelativeTime,
  formatWibDateTime,
} from "@/lib/utils";

export function DashboardPage() {
  const navigate = useNavigate();
  const user = useQuery(api.users.getCurrentUser);
  const summary = useQuery(api.sessions.getDashboardSummary);
  const ensureDemoSeed = useMutation(api.simulator.ensureDemoSeed);
  const [seeding, setSeeding] = useState(false);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await ensureDemoSeed({});
      toast.success(
        `Berhasil menyiapkan ${res.createdLocations} lokasi contoh dan perangkat simulasi.`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSeeding(false);
    }
  };

  if (summary === undefined) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl bg-white" />
        <div className="h-64 animate-pulse rounded-2xl bg-white" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* First-time onboarding (only when no locations yet) */}
      {summary.locationCount === 0 && (
        <div className="flex flex-col gap-4 rounded-2xl border border-blue-200/80 bg-blue-50/60 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">
              Mulai dengan menambahkan lokasi sampling
            </h2>
            <p className="max-w-xl text-xs text-slate-600">
              Tambahkan titik asal air pada peta, atau siapkan data awal simulasi
              untuk mencoba seluruh alur selagi perangkat ESP32 dirakit.
            </p>
          </div>
          {user?.canOperate && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={handleSeed} disabled={seeding}>
                <Sparkles className="h-3.5 w-3.5" />
                {seeding ? "Menyiapkan..." : "Siapkan Data Simulasi"}
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/locations">
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Manual
                </Link>
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Single unified KPI bar */}
      <div className="grid grid-cols-2 divide-y divide-slate-100 rounded-2xl border border-slate-200/75 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-slate-500">Perangkat Online</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.deviceOnlineCount}
            <span className="text-sm font-normal text-slate-400">
              /{summary.deviceTotal}
            </span>
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Sesi Berjalan</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-600 tabular-nums">
            {summary.activeSessions.length}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Titik Lokasi</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.locationCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Pembaruan Terakhir</p>
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {formatRelativeTime(summary.lastUpdatedAt)}
          </p>
        </div>
      </div>

      {/* Active sessions (highlighted cleanly when running) */}
      {summary.activeSessions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Sesi Sedang Berjalan
          </h2>
          <div className="divide-y divide-blue-100 overflow-hidden rounded-2xl border border-blue-200/80 bg-blue-50/40">
            {summary.activeSessions.map((s) => (
              <div
                key={s._id}
                onClick={() => navigate(`/sampling?session=${s._id}`)}
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-blue-50/80"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {s.sessionCode}
                    </span>
                    <SessionStatusBadge
                      status={s.status}
                      finishAckDelayed={s.finishAckDelayed}
                    />
                    <SimulationBadge isSimulated={s.isSimulated} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {s.locationSnapshot.name} ·{" "}
                    <span className="font-mono">{s.deviceCode}</span> ·{" "}
                    {s.operatorName}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                  Pantau live
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Devices compact strip */}
      {summary.devices.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Perangkat</h2>
            <Link
              to="/devices"
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Lihat semua
            </Link>
          </div>
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/75 bg-white">
            {summary.devices.map((d) => (
              <div
                key={d._id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono font-semibold text-slate-900">
                    {d.deviceCode}
                  </span>
                  <span className="text-slate-500">{d.label}</span>
                  <SimulationBadge isSimulated={d.isSimulated} />
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-400">
                    {formatRelativeTime(d.lastSeenAt)}
                  </span>
                  <OnlineBadge online={d.isOnline} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent sessions table */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Sesi Terbaru</h2>
          <div className="flex items-center gap-4">
            <Link
              to="/history"
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Semua riwayat
            </Link>
            {user?.canOperate && (
              <Button asChild size="sm">
                <Link to="/sampling">Mulai Sampling</Link>
              </Button>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200/75 bg-white">
          {summary.recentSessions.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Belum ada sesi pengukuran tersimpan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="px-5 py-3 font-medium">Sesi</th>
                    <th className="px-4 py-3 font-medium">Lokasi</th>
                    <th className="px-4 py-3 font-medium">Perangkat</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">
                      Hasil Akhir
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.recentSessions.map((s) => {
                    const targetUrl =
                      s.status === "active" ||
                      s.status === "pending" ||
                      s.status === "finishing"
                        ? `/sampling?session=${s._id}`
                        : `/history/${s._id}`;
                    return (
                      <tr
                        key={s._id}
                        onClick={() => navigate(targetUrl)}
                        className="cursor-pointer transition-colors hover:bg-blue-50/40"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-slate-900">
                              {s.sessionCode}
                            </span>
                            <SimulationBadge isSimulated={s.isSimulated} />
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {formatWibDateTime(s.startedAt)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-800">
                          {s.locationSnapshot.name}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-slate-500">
                          {s.deviceCode}
                        </td>
                        <td className="px-4 py-3.5">
                          <SessionStatusBadge
                            status={s.status}
                            finishAckDelayed={s.finishAckDelayed}
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                          {s.summary?.hasValidData ? (
                            <span>
                              pH {formatNumber(s.summary.ph.finalValue, 2)} ·{" "}
                              {formatNumber(s.summary.tds.finalValue, 0)} ppm ·{" "}
                              {formatNumber(
                                s.summary.temperature.finalValue,
                                1,
                              )}{" "}
                              °C
                            </span>
                          ) : (
                            <span className="font-sans text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
