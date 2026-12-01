import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Droplet,
  Loader2,
  MapPin,
  Play,
  RefreshCw,
  Save,
  ShieldAlert,
  Square,
  Thermometer,
  Waves,
  WifiOff,
  Wrench,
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
import { Label, Select, Textarea } from "@/components/ui/input";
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
  formatRelativeTime,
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

  const paramSessionId = searchParams.get("session") as Id<"samplingSessions"> | null;
  const paramLocationId = searchParams.get("locationId") ?? "";
  const paramDeviceId = searchParams.get("deviceId") ?? "";

  const [selectedLocationId, setSelectedLocationId] = useState(paramLocationId);
  const [selectedDeviceId, setSelectedDeviceId] = useState(paramDeviceId);
  const [activeSessionId, setActiveSessionId] =
    useState<Id<"samplingSessions"> | null>(paramSessionId);

  // Sync URL ?session= param or auto-attach to an existing running session on page reload (U-01)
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
  }, [paramSessionId, dashboardSummary?.activeSessions, activeSessionId, setSearchParams]);

  // Pre-select first available location / device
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
  const actuatorCommands = useQuery(
    api.commands.listByDevice,
    actuatorDeviceId ? { deviceId: actuatorDeviceId, limit: 6 } : "skip",
  );

  const [notesDraft, setNotesDraft] = useState("");
  const [stabilizedDraft, setStabilizedDraft] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [lastActuatorCmdId, setLastActuatorCmdId] = useState<string | null>(null);
  const startIdempotencyRef = useRef<string | null>(null);

  // Sync notes draft when switching session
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
    const ready =
      hasLocation && hasDevice && isOnline && isIdle && synced && authorized;
    return {
      hasLocation,
      hasDevice,
      isOnline,
      isIdle,
      synced,
      authorized,
      ready,
    };
  }, [selectedLocation, selectedDevice, user?.canOperate]);

  const handleStart = async () => {
    if (!selectedLocationId || !selectedDeviceId) return;
    setBusy("start");
    const cmdId =
      startIdempotencyRef.current ?? makeClientCommandId("START");
    startIdempotencyRef.current = cmdId;
    try {
      const res = await startSession({
        locationId: selectedLocationId as Id<"locations">,
        deviceId: selectedDeviceId as Id<"devices">,
        clientCommandId: cmdId,
      });
      setActiveSessionId(res.sessionId);
      setSearchParams({ session: res.sessionId });
      toast.info(
        res.deduplicated
          ? `Perintah Mulai sudah tercatat (${res.sessionCode}).`
          : `Perintah Mulai dikirim (${res.sessionCode}). Menunggu konfirmasi perangkat...`,
      );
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
      if (res.alreadyCompleted) {
        toast.success("Sesi sudah selesai.");
      } else {
        toast.info("Perintah Akhiri dikirim. Menunggu konfirmasi perangkat...");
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
        reason: "Ditutup operator saat perangkat tidak merespons",
      });
      toast.warning(
        "Sesi ditutup dan data yang masuk telah diringkas. Perangkat perlu sinkronisasi sebelum sesi berikutnya.",
      );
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
      toast.success("Catatan operator & status stabilitas tersimpan.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const handleTriggerActuator = async (reuseLastId = false) => {
    const targetDevice = sessionDetail?.device ?? selectedDevice;
    if (!targetDevice) return;
    setBusy(reuseLastId ? "actuator-replay" : "actuator");
    const cmdId =
      reuseLastId && lastActuatorCmdId
        ? lastActuatorCmdId
        : makeClientCommandId("DRAIN");
    try {
      const res = await triggerActuator({
        deviceId: targetDevice._id,
        clientCommandId: cmdId,
      });
      setLastActuatorCmdId(res.commandId);
      if (res.deduplicated) {
        toast.info(
          `Perintah ${res.commandId} sudah pernah diproses (${res.deliveryStatus}) — tidak memicu gerakan kedua (AT-10).`,
        );
      } else {
        toast.info(
          `Perintah Buang Sampel (${res.commandId}) dikirim ke ${targetDevice.deviceCode}.`,
        );
      }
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
    toast.success(`File CSV untuk ${session.sessionCode} diunduh.`);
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
  const actuatorBlockedBySession =
    Boolean(targetActuatorDevice?.activeSessionId) || isSessionRunning;

  return (
    <div className="space-y-6">
      {/* Control Setup Panel (shown when starting new session or viewing setup) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Kontrol Sesi Pengukuran</CardTitle>
                <CardDescription>
                  Pilih titik asal sampel dan perangkat online, lalu tekan Mulai
                  untuk mengunci alat dan membuka sesi (AT-03, AT-04).
                </CardDescription>
              </div>
              {currentSession && !isSessionRunning && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setActiveSessionId(null);
                    setSearchParams({});
                  }}
                >
                  Siapkan Sesi Baru
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sampling-location">Titik Asal Air</Label>
                <Select
                  id="sampling-location"
                  value={selectedLocationId}
                  onChange={(e) => setSelectedLocationId(e.target.value)}
                  disabled={isSessionRunning || !user?.canOperate}
                >
                  <option value="">-- Pilih Lokasi --</option>
                  {locations?.map((loc) => (
                    <option key={loc._id} value={loc._id}>
                      {loc.name} ({loc.latitude.toFixed(4)},{" "}
                      {loc.longitude.toFixed(4)})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sampling-device">Perangkat Ukur</Label>
                <Select
                  id="sampling-device"
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  disabled={isSessionRunning || !user?.canOperate}
                >
                  <option value="">-- Pilih Perangkat --</option>
                  {devices?.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.deviceCode} — {d.label}{" "}
                      {d.isSimulated ? "[Simulasi]" : ""}{" "}
                      ({d.isOnline ? "Online" : "Offline"})
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Readiness & Calibration reminder (AT-03, AT-09) */}
            {selectedDevice && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedDevice.deviceCode}
                    </span>
                    <OnlineBadge online={selectedDevice.isOnline} />
                    <SimulationBadge isSimulated={selectedDevice.isSimulated} />
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Kontak terakhir: {formatRelativeTime(selectedDevice.lastSeenAt)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
                  <span>
                    Kalibrasi pH:{" "}
                    <strong>
                      {selectedDevice.calibrations.ph
                        ? formatWibDateTime(
                            selectedDevice.calibrations.ph.calibratedAt,
                          )
                        : "Belum dicatat"}
                    </strong>
                  </span>
                  <span>
                    TDS:{" "}
                    <strong>
                      {selectedDevice.calibrations.tds
                        ? formatWibDateTime(
                            selectedDevice.calibrations.tds.calibratedAt,
                          )
                        : "Belum dicatat"}
                    </strong>
                  </span>
                  <span>
                    Suhu:{" "}
                    <strong>
                      {selectedDevice.calibrations.temperature
                        ? formatWibDateTime(
                            selectedDevice.calibrations.temperature.calibratedAt,
                          )
                        : "Belum dicatat"}
                    </strong>
                  </span>
                </div>

                {!readiness.ready && !isSessionRunning && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {!readiness.authorized
                        ? "Akun Peninjau tidak memiliki izin memulai sesi."
                        : !readiness.hasLocation
                          ? "Pilih titik lokasi aktif terlebih dahulu."
                          : !readiness.isOnline
                            ? "Perangkat sedang offline (>30 detik tanpa heartbeat)."
                            : !readiness.synced
                              ? "Perangkat memerlukan sinkronisasi status sebelum sesi baru."
                              : "Perangkat sedang dipakai oleh sesi lain."}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Primary Start / Finish actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {!isSessionRunning ? (
                <Button
                  size="lg"
                  onClick={handleStart}
                  disabled={!readiness.ready || busy !== null}
                >
                  <Play className="h-4 w-4" />
                  {busy === "start" ? "Mengirim Perintah..." : "Mulai Pengukuran"}
                </Button>
              ) : (
                <>
                  {currentSession.status === "active" && (
                    <Button
                      size="lg"
                      variant="destructive"
                      onClick={handleFinish}
                      disabled={busy !== null || !user?.canOperate}
                    >
                      <Square className="h-4 w-4" />
                      {busy === "finish"
                        ? "Mengirim Akhiri..."
                        : "Akhiri Sesi"}
                    </Button>
                  )}

                  {currentSession.status === "finishing" &&
                    currentSession.finishAckDelayed &&
                    user?.canOperate && (
                      <Button
                        size="lg"
                        variant="warning"
                        onClick={handleFinish}
                        disabled={busy !== null}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Coba Lagi Akhiri
                      </Button>
                    )}

                  {(currentSession.status === "disconnected" ||
                    sessionDetail?.device?.needsSync) &&
                    user?.canOperate &&
                    sessionDetail?.device && (
                      <Button
                        variant="outline"
                        onClick={async () => {
                          setBusy("sync");
                          try {
                            await requestSync({
                              deviceId: sessionDetail.device!._id,
                            });
                            toast.info("Perintah sinkronisasi dikirim.");
                          } catch (err) {
                            toast.error(extractErrorMessage(err));
                          } finally {
                            setBusy(null);
                          }
                        }}
                        disabled={busy !== null}
                      >
                        <RefreshCw className="h-4 w-4" />
                        Sinkronkan Perangkat
                      </Button>
                    )}

                  {(currentSession.status === "disconnected" ||
                    (currentSession.status === "finishing" &&
                      currentSession.finishAckDelayed)) &&
                    user?.canOperate && (
                      <Button
                        variant="outline"
                        className="border-rose-200 text-rose-700 hover:bg-rose-50"
                        onClick={handleForceClose}
                        disabled={busy !== null}
                      >
                        Tutup Sesi Secara Lokal
                      </Button>
                    )}
                </>
              )}

              {currentSession && (
                <Button
                  variant="outline"
                  size="lg"
                  onClick={handleExportCsv}
                  disabled={!sessionDetail?.readings.length}
                >
                  <Download className="h-4 w-4" />
                  Unduh CSV
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Actuator control card (AT-10, §8) */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Wrench className="h-4 w-4 text-teal-700" />
              Kontrol Aktuator (AT-10)
            </CardTitle>
            <CardDescription>
              Servo saluran buang. Nonaktif selama sesi berjalan; periksa wadah
              secara visual setelah siklus selesai (§8).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {targetActuatorDevice ? (
              <>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="font-mono font-semibold text-slate-800">
                    {targetActuatorDevice.deviceCode}
                  </span>
                  <span className="capitalize text-slate-600">
                    Status:{" "}
                    <strong>
                      {targetActuatorDevice.actuatorState === "idle"
                        ? "Siaga"
                        : targetActuatorDevice.actuatorState === "busy"
                          ? "Bergerak..."
                          : "Gagal / Timeout"}
                    </strong>
                  </span>
                </div>

                {actuatorBlockedBySession && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                    Tombol Buang Sampel dikunci selama sesi pengukuran berlangsung.
                    Akhiri sesi terlebih dahulu.
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  <Button
                    variant="outline"
                    className="w-full border-teal-300 text-teal-800 hover:bg-teal-50"
                    disabled={
                      !user?.canOperate ||
                      !targetActuatorDevice.isOnline ||
                      targetActuatorDevice.needsSync ||
                      actuatorBlockedBySession ||
                      targetActuatorDevice.actuatorState === "busy" ||
                      busy !== null
                    }
                    onClick={() => handleTriggerActuator(false)}
                  >
                    <Droplet className="h-4 w-4" />
                    {busy === "actuator"
                      ? "Mengirim..."
                      : "Buang Sampel (1 Siklus)"}
                  </Button>

                  {lastActuatorCmdId && user?.canOperate && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-[11px] text-slate-600"
                      disabled={busy !== null}
                      onClick={() => handleTriggerActuator(true)}
                    >
                      Uji Kirim Ulang Command ID Sama (U-07)
                    </Button>
                  )}
                </div>

                {actuatorCommands &&
                  actuatorCommands.filter((c) => c.action === "ACTUATOR_DRAIN")
                    .length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-100 pt-2">
                      <p className="font-semibold text-slate-700">
                        Riwayat Perintah Aktuator
                      </p>
                      {actuatorCommands
                        .filter((c) => c.action === "ACTUATOR_DRAIN")
                        .slice(0, 3)
                        .map((cmd) => (
                          <div
                            key={cmd._id}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="truncate font-mono text-slate-500">
                              {formatWibTime(cmd.createdAt)}
                            </span>
                            <CommandStatusBadge status={cmd.deliveryStatus} />
                          </div>
                        ))}
                    </div>
                  )}
              </>
            ) : (
              <p className="text-slate-500">
                Pilih perangkat untuk melihat kontrol aktuator.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Live Session Section */}
      {currentSession && sessionDetail && (
        <div className="space-y-5">
          {/* Session State Banner */}
          <Card
            className={
              currentSession.status === "active"
                ? "border-teal-300 bg-teal-50/40"
                : currentSession.status === "disconnected" ||
                    currentSession.status === "failed"
                  ? "border-rose-300 bg-rose-50/50"
                  : currentSession.status === "pending" ||
                      currentSession.status === "finishing"
                    ? "border-amber-300 bg-amber-50/50"
                    : "border-emerald-300 bg-emerald-50/40"
            }
          >
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-bold text-slate-900">
                    {currentSession.sessionCode}
                  </span>
                  <SessionStatusBadge
                    status={currentSession.status}
                    finishAckDelayed={currentSession.finishAckDelayed}
                  />
                  <SimulationBadge isSimulated={currentSession.isSimulated} />
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-teal-700" />
                    {currentSession.locationSnapshot.name} (
                    {currentSession.locationSnapshot.latitude.toFixed(4)},{" "}
                    {currentSession.locationSnapshot.longitude.toFixed(4)})
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Cpu className="h-3.5 w-3.5 text-slate-500" />
                    {currentSession.deviceCode}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    Mulai: {formatWibDateTime(currentSession.startedAt)}
                  </span>
                </div>
                {currentSession.status === "pending" && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-amber-800">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menunggu konfirmasi START dari ESP32 (batas waktu 15 detik).
                    Data sesi sebelumnya tidak ditampilkan.
                  </p>
                )}
                {currentSession.status === "finishing" && (
                  <p className="text-xs font-medium text-amber-900">
                    {currentSession.finishAckDelayed
                      ? "Konfirmasi berhenti dari perangkat terlambat (>15 detik). Gunakan tombol Coba Lagi Akhiri atau periksa koneksi."
                      : "Perintah berhenti dikirim. Menunggu konfirmasi dari perangkat..."}
                  </p>
                )}
                {currentSession.status === "disconnected" && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-rose-800">
                    <WifiOff className="h-3.5 w-3.5" />
                    Koneksi perangkat terputus di tengah sesi. Seluruh pembacaan
                    yang sudah masuk tetap dipertahankan; sinkronkan perangkat
                    saat kembali online.
                  </p>
                )}
                {currentSession.status === "failed" && (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-rose-800">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {currentSession.failureReason ?? "Sesi gagal dimulai."}
                  </p>
                )}
              </div>

              {currentSession.status === "completed" && (
                <Button asChild size="sm" variant="outline">
                  <Link to={`/history/${currentSession._id}`}>
                    Buka Halaman Detail Sesi →
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>

          {/* Out-of-monitoring-range alerts (AT-09) */}
          {sessionDetail.liveSummary.outOfRangeAlerts.length > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Peringatan: Nilai Valid Di Luar Rentang Pemantauan (AT-09)
                </p>
                <div className="flex flex-wrap gap-2">
                  {sessionDetail.liveSummary.outOfRangeAlerts.map((a) => (
                    <span
                      key={a.parameter}
                      className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-amber-900 ring-1 ring-amber-300"
                    >
                      {formatMonitoringRangeLabel(a)} → terbaca{" "}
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

          {/* 3 Live Metric Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* pH Card */}
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
                    <Droplet className="h-4 w-4" />
                    pH Air
                  </span>
                  {latestReading ? (
                    <QualityBadge quality={latestReading.quality.ph} />
                  ) : (
                    <span className="text-[11px] text-slate-400">Menunggu</span>
                  )}
                </div>
                <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {currentSession.status === "pending"
                    ? "—"
                    : latestReading &&
                        (latestReading.quality.ph === "valid" ||
                          latestReading.quality.ph === "out_of_sensor_range")
                      ? formatNumber(latestReading.ph, 2)
                      : "—"}
                  <span className="ml-1.5 text-sm font-normal text-slate-400">
                    pH
                  </span>
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Min–Maks:{" "}
                    <strong className="font-mono text-slate-700">
                      {formatNumber(sessionDetail.liveSummary.ph.min, 2)} –{" "}
                      {formatNumber(sessionDetail.liveSummary.ph.max, 2)}
                    </strong>
                  </span>
                  <span className="font-mono">
                    {latestReading
                      ? formatWibTime(latestReading.measuredAt)
                      : "—"}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* TDS Card */}
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800">
                    <Waves className="h-4 w-4" />
                    TDS (Padatan Terlarut)
                  </span>
                  {latestReading ? (
                    <QualityBadge quality={latestReading.quality.tds} />
                  ) : (
                    <span className="text-[11px] text-slate-400">Menunggu</span>
                  )}
                </div>
                <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {currentSession.status === "pending"
                    ? "—"
                    : latestReading &&
                        (latestReading.quality.tds === "valid" ||
                          latestReading.quality.tds === "out_of_sensor_range")
                      ? formatNumber(latestReading.tdsPpm, 0)
                      : "—"}
                  <span className="ml-1.5 text-sm font-normal text-slate-400">
                    ppm
                  </span>
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Min–Maks:{" "}
                    <strong className="font-mono text-slate-700">
                      {formatNumber(sessionDetail.liveSummary.tds.min, 0)} –{" "}
                      {formatNumber(sessionDetail.liveSummary.tds.max, 0)}
                    </strong>
                  </span>
                  <span className="font-mono">
                    {latestReading
                      ? formatWibTime(latestReading.measuredAt)
                      : "—"}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Temperature Card */}
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <Thermometer className="h-4 w-4" />
                    Suhu Air
                  </span>
                  {latestReading ? (
                    <QualityBadge quality={latestReading.quality.temperature} />
                  ) : (
                    <span className="text-[11px] text-slate-400">Menunggu</span>
                  )}
                </div>
                <p className="mt-3 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {currentSession.status === "pending"
                    ? "—"
                    : latestReading &&
                        (latestReading.quality.temperature === "valid" ||
                          latestReading.quality.temperature ===
                            "out_of_sensor_range")
                      ? formatNumber(latestReading.temperatureC, 1)
                      : "—"}
                  <span className="ml-1.5 text-sm font-normal text-slate-400">
                    °C
                  </span>
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Min–Maks:{" "}
                    <strong className="font-mono text-slate-700">
                      {formatNumber(
                        sessionDetail.liveSummary.temperature.min,
                        1,
                      )}{" "}
                      –{" "}
                      {formatNumber(
                        sessionDetail.liveSummary.temperature.max,
                        1,
                      )}
                    </strong>
                  </span>
                  <span className="font-mono">
                    {latestReading
                      ? formatWibTime(latestReading.measuredAt)
                      : "—"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Live Charts + Accessible Table */}
          <ParameterCharts
            readings={
              currentSession.status === "pending" ? [] : sessionDetail.readings
            }
            monitoringRanges={currentSession.monitoringRangeSnapshot}
          />

          {/* Notes + Command Log */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Catatan Operator &amp; Stabilitas</CardTitle>
                <CardDescription>
                  Catat kondisi wadah, pembilasan probe, dan nyatakan apakah
                  angka sudah stabil sebelum menutup sesi (PRD §5).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Contoh: Air agak keruh pascahujan, probe sudah dibilas akuades, angka pH stabil setelah 60 detik."
                  disabled={!user?.canOperate}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={stabilizedDraft}
                      onChange={(e) => setStabilizedDraft(e.target.checked)}
                      disabled={!user?.canOperate}
                      className="h-4 w-4 accent-teal-700"
                    />
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Pembacaan dinyatakan sudah stabil oleh operator
                  </label>

                  {user?.canOperate && (
                    <Button
                      size="sm"
                      onClick={handleSaveNotes}
                      disabled={busy === "notes"}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {busy === "notes" ? "Menyimpan..." : "Simpan Catatan"}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Log Perintah &amp; Konfirmasi (ACK)</CardTitle>
                <CardDescription>
                  Jejak perintah kontrol sesi ini untuk audit idempotensi.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {sessionDetail.commands.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada perintah tercatat.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {sessionDetail.commands.map((cmd) => (
                      <div
                        key={cmd._id}
                        className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs"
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
                          Dikirim: {formatWibTime(cmd.createdAt)}
                          {cmd.ackAt
                            ? ` · ACK: ${formatWibTime(cmd.ackAt)}`
                            : ""}
                        </p>
                        {cmd.errorReason && (
                          <p className="mt-1 text-[11px] font-medium text-rose-700">
                            {cmd.errorReason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {!currentSession && (
        <Card>
          <CardContent className="p-10 text-center">
            <Activity className="mx-auto mb-2.5 h-8 w-8 text-slate-400" />
            <p className="text-sm font-semibold text-slate-800">
              Belum ada sesi live yang dibuka
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              Pilih lokasi dan perangkat yang online di atas lalu klik{" "}
              <strong>Mulai Pengukuran</strong>. Jika perangkat fisik belum
              siap, buka tombol <strong>Simulator Perangkat</strong> di pojok
              kanan atas.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
