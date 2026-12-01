import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  Activity,
  ArrowRight,
  Clock,
  Cpu,
  FlaskConical,
  MapPin,
  Plus,
  Sparkles,
  Wifi,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* First-time onboarding banner (PRD §3 Dashboard) */}
      {summary.locationCount === 0 && (
        <Card className="border-teal-200 bg-gradient-to-r from-teal-50/90 via-white to-sky-50/70">
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-teal-800">
                <MapPin className="h-3.5 w-3.5" />
                Langkah Pertama
              </p>
              <h2 className="text-lg font-bold text-slate-900">
                Tambahkan Lokasi Sampling Pertama Anda
              </h2>
              <p className="max-w-2xl text-sm text-slate-600">
                AquaTrace mengikat setiap sesi pengukuran ke titik asal air pada
                peta. Mulai dengan menambah titik secara manual atau siapkan data
                awal simulasi selagi perangkat ESP32 fisik dirakit.
              </p>
            </div>
            {user?.canOperate && (
              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <Link to="/locations">
                    <Plus className="h-4 w-4" />
                    Tambah Lokasi
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSeed}
                  disabled={seeding}
                  className="border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100"
                >
                  <Sparkles className="h-4 w-4" />
                  {seeding ? "Menyiapkan..." : "Siapkan Data Simulasi"}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Perangkat Terhubung
              </span>
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">
                <Wifi className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {summary.deviceOnlineCount}
              <span className="text-sm font-normal text-slate-400">
                {" "}
                / {summary.deviceTotal}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {summary.simulatedDeviceCount > 0
                ? `${summary.simulatedDeviceCount} perangkat simulasi terdaftar`
                : "Ambang offline: 30 detik"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Sesi Aktif Saat Ini
              </span>
              <div className="rounded-lg bg-teal-50 p-2 text-teal-700">
                <Activity className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {summary.activeSessions.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {summary.activeSessions.length > 0
                ? "Pengukuran sedang berlangsung"
                : "Semua perangkat siaga"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Titik Lokasi Aktif
              </span>
              <div className="rounded-lg bg-sky-50 p-2 text-sky-700">
                <MapPin className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {summary.locationCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              <Link
                to="/locations"
                className="font-medium text-teal-700 hover:underline"
              >
                Buka peta &amp; kelola titik →
              </Link>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                Pembaruan Terakhir
              </span>
              <div className="rounded-lg bg-amber-50 p-2 text-amber-700">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-base font-semibold text-slate-900">
              {formatRelativeTime(summary.lastUpdatedAt)}
            </p>
            <p className="mt-1 font-mono text-[11px] text-slate-500">
              {summary.lastUpdatedAt
                ? formatWibDateTime(summary.lastUpdatedAt)
                : "Menunggu heartbeat perangkat"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Active sessions + Device status */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Sesi Berjalan</CardTitle>
              <CardDescription>
                Pantau sesi yang sedang menunggu konfirmasi, aktif, atau terputus.
              </CardDescription>
            </div>
            <Button asChild size="sm">
              <Link to="/sampling">
                <Activity className="h-3.5 w-3.5" />
                Sampling Langsung
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {summary.activeSessions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
                <Activity className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">
                  Tidak ada sesi pengukuran aktif
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Pilih titik lokasi dan perangkat yang online pada halaman Sampling
                  Langsung untuk memulai.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {summary.activeSessions.map((s) => (
                  <div
                    key={s._id}
                    className="flex flex-col gap-3 rounded-xl border border-teal-200/80 bg-teal-50/30 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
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
                      <p className="text-sm font-medium text-slate-800">
                        {s.locationSnapshot.name} ·{" "}
                        <span className="font-mono text-xs text-slate-600">
                          {s.deviceCode}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        Operator: {s.operatorName} · Mulai:{" "}
                        {formatWibDateTime(s.startedAt)}
                      </p>
                    </div>
                    <Button asChild size="sm" variant="default">
                      <Link to={`/sampling?session=${s._id}`}>
                        Buka Live
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Status Perangkat</CardTitle>
              <CardDescription>Kesiapan alat ukur</CardDescription>
            </div>
            <Link
              to="/devices"
              className="text-xs font-medium text-teal-700 hover:underline"
            >
              Kelola →
            </Link>
          </CardHeader>
          <CardContent>
            {summary.devices.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                <Cpu className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                Belum ada perangkat terdaftar.
              </div>
            ) : (
              <div className="space-y-2.5">
                {summary.devices.map((d) => (
                  <div
                    key={d._id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-mono text-xs font-semibold text-slate-900">
                          {d.deviceCode}
                        </span>
                        {d.isSimulated && (
                          <FlaskConical
                            className="h-3.5 w-3.5 shrink-0 text-violet-600"
                            aria-label="Perangkat simulasi"
                          />
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {d.label}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatRelativeTime(d.lastSeenAt)}
                      </p>
                    </div>
                    <OnlineBadge online={d.isOnline} />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent sessions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Sesi Terbaru</CardTitle>
            <CardDescription>
              Klik sesi untuk melihat detail pengukuran, grafik, catatan, dan
              unduhan CSV.
            </CardDescription>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/history">Lihat Semua Riwayat</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {summary.recentSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
              Belum ada riwayat sesi tersimpan.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Sesi</th>
                    <th className="px-3 py-2.5 font-semibold">Lokasi</th>
                    <th className="px-3 py-2.5 font-semibold">Perangkat</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">
                      Nilai Akhir (pH / TDS / Suhu)
                    </th>
                    <th className="pl-3 py-2.5 text-right font-semibold">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {summary.recentSessions.map((s) => (
                    <tr key={s._id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-slate-900">
                            {s.sessionCode}
                          </span>
                          <SimulationBadge isSimulated={s.isSimulated} />
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatWibDateTime(s.startedAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-medium text-slate-800">
                        {s.locationSnapshot.name}
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600">
                        {s.deviceCode}
                      </td>
                      <td className="px-3 py-3">
                        <SessionStatusBadge
                          status={s.status}
                          finishAckDelayed={s.finishAckDelayed}
                        />
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700 tabular-nums">
                        {s.summary?.hasValidData ? (
                          <span>
                            pH {formatNumber(s.summary.ph.finalValue, 2)} ·{" "}
                            {formatNumber(s.summary.tds.finalValue, 0)} ppm ·{" "}
                            {formatNumber(s.summary.temperature.finalValue, 1)}{" "}
                            °C
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            {s.status === "completed"
                              ? "Hasil tidak tersedia"
                              : "Menunggu selesai"}
                          </span>
                        )}
                      </td>
                      <td className="pl-3 py-3 text-right">
                        <Link
                          to={
                            s.status === "active" ||
                            s.status === "pending" ||
                            s.status === "finishing"
                              ? `/sampling?session=${s._id}`
                              : `/history/${s._id}`
                          }
                          className="font-medium text-teal-700 hover:underline"
                        >
                          Detail →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
