import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AlertTriangle, ArrowLeft, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  const [showLogs, setShowLogs] = useState(false);

  useEffect(() => {
    if (!detail?.session) return;
    setNotes(detail.session.notes ?? "");
    setIsStabilized(detail.session.isStabilized);
  }, [
    detail?.session?._id,
    detail?.session?.notes,
    detail?.session?.isStabilized,
  ]);

  if (detail === undefined) {
    return <div className="h-48 animate-pulse rounded-2xl bg-white" />;
  }

  if (detail === null) {
    return (
      <div className="rounded-2xl border border-slate-200/75 bg-white p-10 text-center text-sm text-slate-500">
        Sesi tidak ditemukan.{" "}
        <Link to="/history" className="text-blue-600 hover:underline">
          Kembali ke riwayat
        </Link>
      </div>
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
    toast.success(`CSV ${session.sessionCode} diunduh.`);
  };

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await updateSessionNotes({
        sessionId: session._id,
        notes,
        isStabilized,
      });
      toast.success("Catatan disimpan.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Clean Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            to="/history"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Riwayat
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-lg font-semibold text-slate-900">
              {session.sessionCode}
            </h2>
            <SessionStatusBadge
              status={session.status}
              finishAckDelayed={session.finishAckDelayed}
            />
            <SimulationBadge isSimulated={session.isSimulated} />
          </div>
          <p className="text-xs text-slate-500">
            {session.locationSnapshot.name} (
            {session.locationSnapshot.latitude.toFixed(5)},{" "}
            {session.locationSnapshot.longitude.toFixed(5)}) ·{" "}
            <span className="font-mono">{session.deviceCode}</span> ·{" "}
            {session.operatorName} · {formatWibDateTime(session.startedAt)}
            {session.endedAt ? ` — ${formatWibTime(session.endedAt)} WIB` : ""}
          </p>
        </div>

        <Button size="sm" variant="outline" onClick={handleExportCsv}>
          <Download className="h-3.5 w-3.5" />
          Unduh CSV
        </Button>
      </div>

      {/* Out of monitoring range alert */}
      {liveSummary.outOfRangeAlerts.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span className="font-medium">Di luar rentang pemantauan:</span>
          {liveSummary.outOfRangeAlerts.map((a) => (
            <span key={a.parameter} className="font-mono">
              {formatMonitoringRangeLabel(a)} (akhir{" "}
              {a.parameter === "tds"
                ? `${a.value.toFixed(0)} ppm`
                : a.parameter === "temperature"
                  ? `${a.value.toFixed(1)} °C`
                  : a.value.toFixed(2)}
              )
            </span>
          ))}
        </div>
      )}

      {/* Unified summary bar */}
      <div className="rounded-2xl border border-slate-200/75 bg-white">
        {!liveSummary.hasValidData ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Hasil tidak tersedia ({liveSummary.totalReadings} paket, 0 valid).
          </div>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-slate-100 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[
              {
                label: "pH Air",
                unit: "pH",
                digits: 2,
                data: liveSummary.ph,
              },
              {
                label: "TDS",
                unit: "ppm",
                digits: 0,
                data: liveSummary.tds,
              },
              {
                label: "Suhu Air",
                unit: "°C",
                digits: 1,
                data: liveSummary.temperature,
              },
            ].map((item) => (
              <div key={item.label} className="p-5">
                <p className="text-xs text-slate-500">{item.label}</p>
                <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {formatNumber(item.data.finalValue, item.digits)}
                  <span className="ml-1 text-xs font-normal text-slate-400">
                    {item.unit}
                  </span>
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                  {formatNumber(item.data.min, item.digits)} –{" "}
                  {formatNumber(item.data.max, item.digits)} ·{" "}
                  {item.data.validCount} valid
                  {item.data.finalAt
                    ? ` · ${formatWibTime(item.data.finalAt)}`
                    : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Charts / Table */}
      <ParameterCharts
        readings={readings}
        monitoringRanges={session.monitoringRangeSnapshot}
      />

      {/* Notes & Command History */}
      <div className="rounded-2xl border border-slate-200/75 bg-white p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Catatan Operator
          </h3>
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
          >
            {showLogs
              ? "Sembunyikan log"
              : `Log perintah (${commands.length})`}
          </button>
        </div>

        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={!user?.canOperate}
          placeholder="Belum ada catatan operator."
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={isStabilized}
              onChange={(e) => setIsStabilized(e.target.checked)}
              disabled={!user?.canOperate}
              className="h-4 w-4 accent-blue-600"
            />
            Pembacaan dinyatakan stabil
          </label>
          {user?.canOperate && (
            <Button
              size="sm"
              variant="secondary"
              onClick={handleSaveNotes}
              disabled={savingNotes}
            >
              {savingNotes ? "Menyimpan..." : "Simpan"}
            </Button>
          )}
        </div>

        {showLogs && (
          <div className="divide-y divide-slate-100 border-t border-slate-100 pt-3 text-xs">
            {commands.length === 0 ? (
              <p className="py-2 text-slate-400">Tidak ada perintah.</p>
            ) : (
              commands.map((cmd) => (
                <div
                  key={cmd._id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-medium text-slate-800">
                      {cmd.action}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatWibDateTime(cmd.createdAt)}
                    </span>
                  </div>
                  <CommandStatusBadge status={cmd.deliveryStatus} />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
