import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  MapPin,
  Save,
  User,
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
import { Textarea } from "@/components/ui/input";
import {
  CommandStatusBadge,
  SessionStatusBadge,
  SimulationBadge,
} from "@/components/ui/status-badges";
import { ParameterCharts } from "@/components/ParameterCharts";
import {
  buildSessionCsv,
  downloadCsvFile,
  extractErrorMessage,
  formatMonitoringRangeLabel,
  formatNumber,
  formatWibDateTime,
  formatWibTime,
} from "@/lib/utils";

export function SessionDetailPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const user = useQuery(api.users.getCurrentUser);
  const detail = useQuery(
    api.sessions.getSessionDetail,
    sessionId ? { sessionId: sessionId as Id<"samplingSessions"> } : "skip",
  );
  const updateSessionNotes = useMutation(api.sessions.updateSessionNotes);

  const [notes, setNotes] = useState("");
  const [isStabilized, setIsStabilized] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  useEffect(() => {
    if (!detail?.session) return;
    setNotes(detail.session.notes ?? "");
    setIsStabilized(detail.session.isStabilized);
  }, [detail?.session?._id, detail?.session?.notes, detail?.session?.isStabilized]);

  if (detail === undefined) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-xl bg-white" />
        <div className="h-64 animate-pulse rounded-xl bg-white" />
      </div>
    );
  }

  if (detail === null) {
    return (
      <Card>
        <CardContent className="p-10 text-center">
          <p className="text-sm font-semibold text-slate-800">
            Sesi tidak ditemukan
          </p>
          <Button asChild size="sm" variant="outline" className="mt-4">
            <Link to="/history">← Kembali ke Riwayat</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { session, readings, liveSummary, commands } = detail;

  const handleExportCsv = () => {
    const csv = buildSessionCsv(
      {
        sessionCode: session.sessionCode,
        deviceCode: session.deviceCode,
        locationName: session.locationSnapshot.name,
        latitude: session.locationSnapshot.latitude,
        longitude: session.locationSnapshot.longitude,
        isSimulated: session.isSimulated,
      },
      readings,
    );
    downloadCsvFile(`aquatrace_${session.sessionCode}.csv`, csv);
    toast.success(`CSV ${session.sessionCode} berhasil diunduh.`);
  };

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await updateSessionNotes({
        sessionId: session._id,
        notes,
        isStabilized,
      });
      toast.success("Catatan sesi diperbarui.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header breadcrumb + export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild size="sm" variant="outline">
            <Link to="/history">
              <ArrowLeft className="h-4 w-4" />
              Riwayat
            </Link>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-mono text-lg font-bold text-slate-900">
                {session.sessionCode}
              </h2>
              <SessionStatusBadge
                status={session.status}
                finishAckDelayed={session.finishAckDelayed}
              />
              <SimulationBadge isSimulated={session.isSimulated} />
            </div>
            <p className="text-xs text-slate-500">
              Snapshot lokasi: {session.locationSnapshot.name} (
              {session.locationSnapshot.latitude.toFixed(6)},{" "}
              {session.locationSnapshot.longitude.toFixed(6)})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(session.status === "active" ||
            session.status === "pending" ||
            session.status === "finishing" ||
            session.status === "disconnected") && (
            <Button asChild size="sm">
              <Link to={`/sampling?session=${session._id}`}>
                Buka Sampling Langsung
              </Link>
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Unduh CSV ({readings.length} baris)
          </Button>
        </div>
      </div>

      {/* Metadata strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <MapPin className="h-5 w-5 shrink-0 text-teal-700" />
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Titik Sampel</p>
              <p className="truncate text-sm font-semibold text-slate-900">
                {session.locationSnapshot.name}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Cpu className="h-5 w-5 shrink-0 text-sky-700" />
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Perangkat</p>
              <p className="truncate font-mono text-sm font-semibold text-slate-900">
                {session.deviceCode}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <User className="h-5 w-5 shrink-0 text-slate-600" />
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Operator</p>
              <p className="truncate text-sm font-semibold text-slate-900">
                {session.operatorName}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Clock className="h-5 w-5 shrink-0 text-amber-700" />
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Rentang Sesi (WIB)</p>
              <p className="font-mono text-xs font-medium text-slate-900">
                {formatWibDateTime(session.startedAt)}
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                Selesai:{" "}
                {session.endedAt ? formatWibDateTime(session.endedAt) : "—"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Out of range alert (AT-09) */}
      {liveSummary.outOfRangeAlerts.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <div className="space-y-1">
            <p className="font-semibold">
              Nilai Akhir Valid Di Luar Rentang Pemantauan (AT-09)
            </p>
            <div className="flex flex-wrap gap-2">
              {liveSummary.outOfRangeAlerts.map((a) => (
                <span
                  key={a.parameter}
                  className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-amber-900 ring-1 ring-amber-300"
                >
                  {formatMonitoringRangeLabel(a)} → akhir{" "}
                  {a.parameter === "tds"
                    ? `${a.value.toFixed(0)} ppm`
                    : a.parameter === "temperature"
                      ? `${a.value.toFixed(1)} °C`
                      : a.value.toFixed(2)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Summary card (AT-07) */}
      <Card>
        <CardHeader>
          <CardTitle>Ringkasan Sesi (AT-07)</CardTitle>
          <CardDescription>
            Nilai akhir menggunakan pembacaan valid terakhir per parameter
            sebelum sesi ditutup. Data gagal/hilang dikecualikan dari ringkasan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!liveSummary.hasValidData ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
              Hasil tidak tersedia — tidak ada pembacaan valid yang tercatat
              pada sesi ini ({liveSummary.totalReadings} paket total).
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {(
                [
                  {
                    label: "Derajat Keasaman (pH)",
                    unit: "pH",
                    digits: 2,
                    accent: "text-teal-800",
                    data: liveSummary.ph,
                  },
                  {
                    label: "Total Padatan Terlarut (TDS)",
                    unit: "ppm",
                    digits: 0,
                    accent: "text-sky-800",
                    data: liveSummary.tds,
                  },
                  {
                    label: "Suhu Air",
                    unit: "°C",
                    digits: 1,
                    accent: "text-amber-800",
                    data: liveSummary.temperature,
                  },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2"
                >
                  <p className={`text-xs font-semibold ${item.accent}`}>
                    {item.label}
                  </p>
                  <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {formatNumber(item.data.finalValue, item.digits)}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      {item.unit}
                    </span>
                  </p>
                  <div className="space-y-0.5 text-[11px] text-slate-600">
                    <p>
                      Min–Maks:{" "}
                      <strong className="font-mono text-slate-800">
                        {formatNumber(item.data.min, item.digits)} –{" "}
                        {formatNumber(item.data.max, item.digits)} {item.unit}
                      </strong>
                    </p>
                    <p>
                      Data valid:{" "}
                      <strong className="font-mono text-slate-800">
                        {item.data.validCount}
                      </strong>{" "}
                      / {liveSummary.totalReadings} paket
                    </p>
                    <p>
                      Waktu nilai akhir:{" "}
                      <span className="font-mono">
                        {item.data.finalAt
                          ? `${formatWibTime(item.data.finalAt)} WIB`
                          : "—"}
                      </span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Time-series charts & accessible table */}
      <ParameterCharts
        readings={readings}
        monitoringRanges={session.monitoringRangeSnapshot}
      />

      {/* Notes + command audit */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Catatan Operator</CardTitle>
            <CardDescription>
              Status stabilitas dan keterangan lapangan sesi ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={!user?.canOperate}
              placeholder="Belum ada catatan operator."
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={isStabilized}
                  onChange={(e) => setIsStabilized(e.target.checked)}
                  disabled={!user?.canOperate}
                  className="h-4 w-4 accent-teal-700"
                />
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Pembacaan dinyatakan stabil oleh operator
              </label>
              {user?.canOperate && (
                <Button
                  size="sm"
                  onClick={handleSaveNotes}
                  disabled={savingNotes}
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingNotes ? "Menyimpan..." : "Simpan Catatan"}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Riwayat Perintah Sesi</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {commands.length === 0 ? (
              <p className="text-xs text-slate-500">Tidak ada perintah.</p>
            ) : (
              commands.map((cmd) => (
                <div
                  key={cmd._id}
                  className="rounded-lg border border-slate-200/80 bg-slate-50 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {cmd.action}
                    </span>
                    <CommandStatusBadge status={cmd.deliveryStatus} />
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                    {cmd.commandId}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {formatWibDateTime(cmd.createdAt)}
                    {cmd.ackAt ? ` → ACK ${formatWibTime(cmd.ackAt)}` : ""}
                  </p>
                  {cmd.errorReason && (
                    <p className="mt-1 text-[11px] text-rose-700">
                      {cmd.errorReason}
                    </p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
