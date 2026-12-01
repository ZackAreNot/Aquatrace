import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  AlertTriangle,
  Download,
  Droplet,
  Play,
  RefreshCw,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import {
  CommandStatusBadge,
  OnlineBadge,
  QualityBadge,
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
  formatWibDate,
  formatWibDateTime,
  formatWibTime,
} from "@/lib/utils";

function makeClientCommandId(prefix: string): string {
  return `CLI-${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase();
}

export function LiveSamplingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useQuery(api.users.getCurrentUser);
  const locations = useQuery(api.locations.list, { includeArchived: false });
  const devices = useQuery(api.devices.list);
  const dashboardSummary = useQuery(api.sessions.getDashboardSummary);

  const startSession = useMutation(api.sessions.startSession);
  const requestFinishSession = useMutation(api.sessions.requestFinishSession);
  const forceCloseSession = useMutation(api.sessions.forceCloseSession);
  const updateSessionNotes = useMutation(api.sessions.updateSessionNotes);
  const triggerActuator = useMutation(api.commands.triggerActuator);
  const requestSync = useMutation(api.devices.requestSync);

  const paramSessionId = searchParams.get(
    "session",
  ) as Id<"samplingSessions"> | null;
  const paramLocationId = searchParams.get("locationId") ?? "";
  const paramDeviceId = searchParams.get("deviceId") ?? "";

  const [selectedLocationId, setSelectedLocationId] = useState(paramLocationId);
  const [selectedDeviceId, setSelectedDeviceId] = useState(paramDeviceId);
  const [activeSessionId, setActiveSessionId] =
    useState<Id<"samplingSessions"> | null>(paramSessionId);

  useEffect(() => {
    if (paramSessionId) {
      setActiveSessionId(paramSessionId);
      return;
    }
    if (
      !activeSessionId &&
      dashboardSummary?.activeSessions &&
      dashboardSummary.activeSessions.length > 0
    ) {
      const firstRunning = dashboardSummary.activeSessions[0]._id;
      setActiveSessionId(firstRunning);
      setSearchParams({ session: firstRunning }, { replace: true });
    }
  }, [
    paramSessionId,
    dashboardSummary?.activeSessions,
    activeSessionId,
    setSearchParams,
  ]);

  useEffect(() => {
    if (!selectedLocationId && locations && locations.length > 0) {
      setSelectedLocationId(paramLocationId || locations[0]._id);
    }
  }, [locations, selectedLocationId, paramLocationId]);

  useEffect(() => {
    if (!selectedDeviceId && devices && devices.length > 0) {
      const online = devices.find((d) => d.isOnline);
      setSelectedDeviceId(paramDeviceId || online?._id || devices[0]._id);
    }
  }, [devices, selectedDeviceId, paramDeviceId]);

  const sessionDetail = useQuery(
    api.sessions.getSessionDetail,
    activeSessionId ? { sessionId: activeSessionId } : "skip",
  );

  const selectedDevice = useMemo(
    () => devices?.find((d) => d._id === selectedDeviceId) ?? null,
    [devices, selectedDeviceId],
  );
  const selectedLocation = useMemo(
    () => locations?.find((l) => l._id === selectedLocationId) ?? null,
    [locations, selectedLocationId],
  );

  const actuatorDeviceId = sessionDetail?.device?._id ?? selectedDevice?._id;
  const deviceCommands = useQuery(
    api.commands.listByDevice,
    actuatorDeviceId ? { deviceId: actuatorDeviceId, limit: 6 } : "skip",
  );

  const [notesDraft, setNotesDraft] = useState("");
  const [stabilizedDraft, setStabilizedDraft] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showLogs, setShowLogs] = useState(false);
  const startIdempotencyRef = useRef<string | null>(null);

  const loadedSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!sessionDetail?.session) return;
    if (loadedSessionIdRef.current !== sessionDetail.session._id) {
      loadedSessionIdRef.current = sessionDetail.session._id;
      setNotesDraft(sessionDetail.session.notes ?? "");
      setStabilizedDraft(sessionDetail.session.isStabilized);
    }
  }, [sessionDetail?.session]);

  const readiness = useMemo(() => {
    const hasLocation = Boolean(selectedLocation && !selectedLocation.archived);
    const hasDevice = Boolean(selectedDevice);
    const isOnline = Boolean(selectedDevice?.isOnline);
    const isIdle = Boolean(selectedDevice && !selectedDevice.activeSession);
    const synced = Boolean(selectedDevice && !selectedDevice.needsSync);
    const authorized = Boolean(user?.canOperate);
    return {
      hasLocation,
      hasDevice,
      isOnline,
      isIdle,
      synced,
      authorized,
      ready:
        hasLocation && hasDevice && isOnline && isIdle && synced && authorized,
    };
  }, [selectedLocation, selectedDevice, user?.canOperate]);

  const handleStart = async () => {
    if (!selectedLocationId || !selectedDeviceId) return;
    setBusy("start");
    const cmdId = startIdempotencyRef.current ?? makeClientCommandId("START");
    startIdempotencyRef.current = cmdId;
    try {
      const res = await startSession({
        locationId: selectedLocationId as Id<"locations">,
        deviceId: selectedDeviceId as Id<"devices">,
        clientCommandId: cmdId,
      });
      setActiveSessionId(res.sessionId);
      setSearchParams({ session: res.sessionId });
      toast.info(`Perintah Mulai dikirim (${res.sessionCode}).`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      startIdempotencyRef.current = null;
      setBusy(null);
    }
  };

  const handleFinish = async () => {
    if (!sessionDetail?.session) return;
    setBusy("finish");
    try {
      const res = await requestFinishSession({
        sessionId: sessionDetail.session._id,
      });
      if (!res.alreadyCompleted) {
        toast.info("Perintah Akhiri dikirim. Menunggu konfirmasi...");
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleForceClose = async () => {
    if (!sessionDetail?.session) return;
    setBusy("force-close");
    try {
      await forceCloseSession({
        sessionId: sessionDetail.session._id,
        reason: "Ditutup lokal saat perangkat tidak merespons",
      });
      toast.warning("Sesi ditutup lokal. Sinkronkan perangkat sebelum sesi baru.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveNotes = async () => {
    if (!sessionDetail?.session) return;
    setBusy("notes");
    try {
      await updateSessionNotes({
        sessionId: sessionDetail.session._id,
        notes: notesDraft,
        isStabilized: stabilizedDraft,
      });
      toast.success("Catatan tersimpan.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleTriggerActuator = async () => {
    const targetDevice = sessionDetail?.device ?? selectedDevice;
    if (!targetDevice) return;
    setBusy("actuator");
    try {
      const res = await triggerActuator({
        deviceId: targetDevice._id,
        clientCommandId: makeClientCommandId("DRAIN"),
      });
      toast.info(
        `Perintah Buang Sampel dikirim ke ${targetDevice.deviceCode} (${res.commandId}).`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleExportCsv = () => {
    if (!sessionDetail) return;
    const { session, readings } = sessionDetail;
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

  const currentSession = sessionDetail?.session ?? null;
  const isSessionRunning =
    currentSession !== null &&
    (currentSession.status === "pending" ||
      currentSession.status === "active" ||
      currentSession.status === "finishing" ||
      currentSession.status === "disconnected");

  const latestReading =
    sessionDetail && sessionDetail.readings.length > 0
      ? sessionDetail.readings[sessionDetail.readings.length - 1]
      : null;

  const targetActuatorDevice = sessionDetail?.device ?? selectedDevice;
  const canDrain =
    Boolean(user?.canOperate) &&
    Boolean(targetActuatorDevice?.isOnline) &&
    !targetActuatorDevice?.needsSync &&
    !targetActuatorDevice?.activeSessionId &&
    !isSessionRunning &&
    targetActuatorDevice?.actuatorState !== "busy";

  const latestActuatorCmd = deviceCommands?.find(
    (c) => c.action === "ACTUATOR_DRAIN",
  );

  return (
    <div className="space-y-6">
      {/* Compact single control bar */}
      <div className="rounded-2xl border border-slate-200/75 bg-white p-5 space-y-3.5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              aria-label="Titik lokasi"
              value={selectedLocationId}
              onChange={(e) => setSelectedLocationId(e.target.value)}
              disabled={isSessionRunning || !user?.canOperate}
            >
              <option value="">Pilih lokasi sampel...</option>
              {locations?.map((loc) => (
                <option key={loc._id} value={loc._id}>
                  {loc.name}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Perangkat ukur"
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              disabled={isSessionRunning || !user?.canOperate}
            >
              <option value="">Pilih perangkat...</option>
              {devices?.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.deviceCode} — {d.isOnline ? "Online" : "Offline"}
                  {d.isSimulated ? " (Simulasi)" : ""}
                </option>
              ))}
            </Select>
          </div>

          {/* Primary session CTA */}
          <div className="flex flex-wrap items-center gap-2">
            {!isSessionRunning ? (
              <Button
                onClick={handleStart}
                disabled={!readiness.ready || busy !== null}
              >
                <Play className="h-3.5 w-3.5" />
                {busy === "start" ? "Memulai..." : "Mulai"}
              </Button>
            ) : currentSession.status === "active" ? (
              <Button
                variant="destructive"
                onClick={handleFinish}
                disabled={busy !== null || !user?.canOperate}
              >
                <Square className="h-3.5 w-3.5" />
                Akhiri Sesi
              </Button>
            ) : currentSession.status === "finishing" &&
              currentSession.finishAckDelayed &&
              user?.canOperate ? (
              <Button
                variant="warning"
                onClick={handleFinish}
                disabled={busy !== null}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Coba Lagi
              </Button>
            ) : null}

            {user?.canOperate && targetActuatorDevice && (
              <Button
                variant="outline"
                onClick={handleTriggerActuator}
                disabled={!canDrain || busy !== null}
                title={
                  isSessionRunning
                    ? "Nonaktif selama sesi berjalan"
                    : "Buka saluran buang 1 siklus (AT-10)"
                }
              >
                <Droplet className="h-3.5 w-3.5 text-blue-600" />
                Buang Sampel
              </Button>
            )}
          </div>
        </div>

        {/* Concise readiness / device status line */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          {selectedDevice ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <OnlineBadge online={selectedDevice.isOnline} />
              <SimulationBadge isSimulated={selectedDevice.isSimulated} />
              <span>
                Kalibrasi pH:{" "}
                {selectedDevice.calibrations.ph
                  ? formatWibDate(selectedDevice.calibrations.ph.calibratedAt)
                  : "Belum"}
              </span>
              {latestActuatorCmd && (
                <span className="inline-flex items-center gap-1.5">
                  · Aktuator:{" "}
                  <CommandStatusBadge status={latestActuatorCmd.deliveryStatus} />
                </span>
              )}
            </div>
          ) : (
            <span>Pilih perangkat untuk melihat kesiapan.</span>
          )}

          {!readiness.ready && !isSessionRunning && selectedDevice && (
            <span className="text-amber-700">
              {!readiness.authorized
                ? "Mode Peninjau (read-only)"
                : !readiness.isOnline
                  ? "Perangkat offline"
                  : !readiness.synced
                    ? "Perlu sinkronisasi"
                    : !readiness.isIdle
                      ? "Perangkat sedang dipakai"
                      : "Pilih lokasi aktif"}
            </span>
          )}
        </div>
      </div>

      {/* Live Session View */}
      {currentSession && sessionDetail ? (
        <div className="space-y-6">
          {/* Clean Session Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-mono text-base font-semibold text-slate-900">
                  {currentSession.sessionCode}
                </h2>
                <SessionStatusBadge
                  status={currentSession.status}
                  finishAckDelayed={currentSession.finishAckDelayed}
                />
                <SimulationBadge isSimulated={currentSession.isSimulated} />
              </div>
              <p className="text-xs text-slate-500">
                {currentSession.locationSnapshot.name} ·{" "}
                <span className="font-mono">{currentSession.deviceCode}</span> ·
                Mulai {formatWibDateTime(currentSession.startedAt)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(currentSession.status === "disconnected" ||
                sessionDetail.device?.needsSync) &&
                user?.canOperate &&
                sessionDetail.device && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      setBusy("sync");
                      try {
                        await requestSync({
                          deviceId: sessionDetail.device!._id,
                        });
                        toast.info("Sinkronisasi diminta.");
                      } catch (err) {
                        toast.error(extractErrorMessage(err));
                      } finally {
                        setBusy(null);
                      }
                    }}
                    disabled={busy !== null}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Sinkronkan
                  </Button>
                )}

              {(currentSession.status === "disconnected" ||
                (currentSession.status === "finishing" &&
                  currentSession.finishAckDelayed)) &&
                user?.canOperate && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={handleForceClose}
                    disabled={busy !== null}
                  >
                    Tutup Lokal
                  </Button>
                )}

              {sessionDetail.readings.length > 0 && (
                <Button size="sm" variant="outline" onClick={handleExportCsv}>
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </Button>
              )}

              {currentSession.status === "completed" && (
                <Link
                  to={`/history/${currentSession._id}`}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Detail sesi →
                </Link>
              )}
            </div>
          </div>

          {/* Contextual state alerts (only when relevant) */}
          {currentSession.status === "pending" && (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
              Menunggu konfirmasi perangkat (batas 15 detik). Pembacaan sesi lama
              tidak ditampilkan.
            </p>
          )}
          {currentSession.status === "disconnected" && (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-xs text-rose-800">
              Koneksi perangkat terputus. Data tersimpan tetap aman; sinkronkan
              saat kembali online.
            </p>
          )}
          {currentSession.status === "failed" && (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {currentSession.failureReason ?? "Sesi gagal dimulai."}
            </p>
          )}
          {sessionDetail.liveSummary.outOfRangeAlerts.length > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span className="font-medium">Di luar rentang pemantauan:</span>
              {sessionDetail.liveSummary.outOfRangeAlerts.map((a) => (
                <span key={a.parameter} className="font-mono">
                  {formatMonitoringRangeLabel(a)} (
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

          {/* Unified 3-metric live readout bar */}
          <div className="grid grid-cols-1 divide-y divide-slate-100 rounded-2xl border border-slate-200/75 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[
              {
                label: "pH Air",
                unit: "pH",
                digits: 2,
                value:
                  latestReading &&
                  (latestReading.quality.ph === "valid" ||
                    latestReading.quality.ph === "out_of_sensor_range")
                    ? latestReading.ph
                    : null,
                quality: latestReading?.quality.ph,
                min: sessionDetail.liveSummary.ph.min,
                max: sessionDetail.liveSummary.ph.max,
              },
              {
                label: "TDS",
                unit: "ppm",
                digits: 0,
                value:
                  latestReading &&
                  (latestReading.quality.tds === "valid" ||
                    latestReading.quality.tds === "out_of_sensor_range")
                    ? latestReading.tdsPpm
                    : null,
                quality: latestReading?.quality.tds,
                min: sessionDetail.liveSummary.tds.min,
                max: sessionDetail.liveSummary.tds.max,
              },
              {
                label: "Suhu Air",
                unit: "°C",
                digits: 1,
                value:
                  latestReading &&
                  (latestReading.quality.temperature === "valid" ||
                    latestReading.quality.temperature === "out_of_sensor_range")
                    ? latestReading.temperatureC
                    : null,
                quality: latestReading?.quality.temperature,
                min: sessionDetail.liveSummary.temperature.min,
                max: sessionDetail.liveSummary.temperature.max,
              },
            ].map((m) => (
              <div key={m.label} className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    {m.label}
                  </span>
                  {m.quality && currentSession.status !== "pending" ? (
                    <QualityBadge quality={m.quality} />
                  ) : (
                    <span className="text-[11px] text-slate-400">—</span>
                  )}
                </div>
                <p className="mt-2.5 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
                  {currentSession.status === "pending"
                    ? "—"
                    : formatNumber(m.value, m.digits)}
                  <span className="ml-1.5 text-xs font-normal text-slate-400">
                    {m.unit}
                  </span>
                </p>
                <p className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-mono">
                    {formatNumber(m.min, m.digits)} –{" "}
                    {formatNumber(m.max, m.digits)}
                  </span>
                  <span className="font-mono">
                    {latestReading
                      ? formatWibTime(latestReading.measuredAt)
                      : "—"}
                  </span>
                </p>
              </div>
            ))}
          </div>

          {/* Charts / Table tabbed panel */}
          <ParameterCharts
            readings={
              currentSession.status === "pending" ? [] : sessionDetail.readings
            }
            monitoringRanges={currentSession.monitoringRangeSnapshot}
          />

          {/* Compact Notes & collapsible Command Log */}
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
                  ? "Sembunyikan log perintah"
                  : `Log perintah (${sessionDetail.commands.length})`}
              </button>
            </div>

            <Textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder="Catat kondisi sampel, pembilasan probe, atau kestabilan pembacaan..."
              disabled={!user?.canOperate}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={stabilizedDraft}
                  onChange={(e) => setStabilizedDraft(e.target.checked)}
                  disabled={!user?.canOperate}
                  className="h-4 w-4 accent-blue-600"
                />
                Pembacaan dinyatakan sudah stabil
              </label>

              {user?.canOperate && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleSaveNotes}
                  disabled={busy === "notes"}
                >
                  {busy === "notes" ? "Menyimpan..." : "Simpan Catatan"}
                </Button>
              )}
            </div>

            {showLogs && (
              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-3 text-xs">
                {sessionDetail.commands.length === 0 ? (
                  <p className="py-2 text-slate-400">Belum ada perintah.</p>
                ) : (
                  sessionDetail.commands.map((cmd) => (
                    <div
                      key={cmd._id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-medium text-slate-800">
                          {cmd.action}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatWibTime(cmd.createdAt)}
                        </span>
                        {cmd.errorReason && (
                          <span className="text-rose-600">
                            · {cmd.errorReason}
                          </span>
                        )}
                      </div>
                      <CommandStatusBadge status={cmd.deliveryStatus} />
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200/75 bg-white p-12 text-center text-sm text-slate-400">
          Pilih lokasi dan perangkat online di atas lalu klik{" "}
          <strong className="font-medium text-slate-700">Mulai</strong> untuk
          memulai pengukuran.
        </div>
      )}
    </div>
  );
}
