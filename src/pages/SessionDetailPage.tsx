import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, ArrowLeft, Download } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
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
    return <div className="page-panel h-48 animate-pulse" />;
  }

  if (detail === null) {
    return (
      <div className="page-panel p-10 text-center text-sm text-[#526b79]">
        Sesi tidak ditemukan.{" "}
        <Link
          to="/history"
          className="font-bold text-[#226381] hover:underline"
        >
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
    <div className="page-stack">
      <div className="page-toolbar items-start">
        <div className="space-y-1.5">
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#226381] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke riwayat
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-lg font-bold text-[#17394c]">
              {session.sessionCode}
            </h2>
            <SessionStatusBadge
              status={session.status}
              finishAckDelayed={session.finishAckDelayed}
            />
            <SimulationBadge isSimulated={session.isSimulated} />
          </div>
          <p className="text-xs text-[#526b79]">
            <strong className="text-[#17394c]">
              {session.locationSnapshot.name}
            </strong>{" "}
            ({session.locationSnapshot.latitude.toFixed(5)},{" "}
            {session.locationSnapshot.longitude.toFixed(5)}) ·{" "}
            <span className="font-mono">{session.deviceCode}</span> ·{" "}
            {session.operatorName} · {formatWibDateTime(session.startedAt)}
            {session.endedAt ? ` — ${formatWibTime(session.endedAt)} WIB` : ""}
          </p>
        </div>

        <Button size="sm" onClick={handleExportCsv}>
          <Download className="h-3.5 w-3.5" />
          Unduh CSV
        </Button>
      </div>

      {liveSummary.outOfRangeAlerts.length > 0 && (
        <div role="alert" className="page-notice page-notice-warn">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#c78a44]" />
          <span>Di luar rentang pemantauan:</span>
          {liveSummary.outOfRangeAlerts.map((a) => (
            <span key={a.parameter} className="font-mono text-xs">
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

      {!liveSummary.hasValidData ? (
        <div className="page-panel p-8 text-center text-sm text-[#526b79]">
          Hasil tidak tersedia ({liveSummary.totalReadings} paket, 0 valid).
        </div>
      ) : (
        <div className="metric-strip">
          {[
            {
              label: "pH Air",
              unit: "pH",
              digits: 2,
              dot: "#254f73",
              data: liveSummary.ph,
            },
            {
              label: "TDS",
              unit: "ppm",
              digits: 0,
              dot: "#3c9bbd",
              data: liveSummary.tds,
            },
            {
              label: "Suhu Air",
              unit: "°C",
              digits: 1,
              dot: "#c78a44",
              data: liveSummary.temperature,
            },
          ].map((item) => (
            <div key={item.label} className="metric-cell">
              <p className="inline-flex items-center gap-2 text-xs font-bold text-[#526b79]">
                <span
                  className="metric-dot"
                  style={{ backgroundColor: item.dot }}
                />
                {item.label}
              </p>
              <p className="mt-2 font-mono text-3xl font-bold tracking-tight text-[#17394c] tabular-nums">
                {formatNumber(item.data.finalValue, item.digits)}
                <span className="ml-1.5 text-xs font-medium text-[#526b79]">
                  {item.unit}
                </span>
              </p>
              <p className="mt-1.5 font-mono text-[11px] text-[#526b79]">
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

      <ParameterCharts
        readings={readings}
        monitoringRanges={session.monitoringRangeSnapshot}
      />

      <div className="page-panel space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-[#17394c]">
            Catatan operator
          </h3>
          <button
            type="button"
            onClick={() => setShowLogs((v) => !v)}
            className="text-xs font-bold text-[#226381] hover:underline cursor-pointer"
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
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#3d5a6a]">
            <input
              type="checkbox"
              checked={isStabilized}
              onChange={(e) => setIsStabilized(e.target.checked)}
              disabled={!user?.canOperate}
              className="h-4 w-4 accent-[#284c60]"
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
              {savingNotes ? "Menyimpan…" : "Simpan catatan"}
            </Button>
          )}
        </div>

        {showLogs && (
          <div className="dashed-list border-t border-dashed border-[#d7e2e7] pt-3 text-xs">
            {commands.length === 0 ? (
              <p className="py-2 text-[#526b79]">Tidak ada perintah.</p>
            ) : (
              commands.map((cmd) => (
                <div
                  key={cmd._id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#17394c]">
                      {cmd.action}
                    </span>
                    <span className="font-mono text-[11px] text-[#526b79]">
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
