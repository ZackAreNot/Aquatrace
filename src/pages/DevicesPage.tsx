import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cpu,
  Droplet,
  Edit3,
  Plus,
  Radio,
  RefreshCw,
  Sliders,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import meter from "@/assets/meter.webp";
import { DeviceGaugeCard } from "@/components/DeviceGaugeCard";
import { DeviceSuperChart } from "@/components/DeviceSuperChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import {
  CommandStatusBadge,
  OnlineBadge,
  SessionStatusBadge,
  SimulationBadge,
} from "@/components/ui/status-badges";
import {
  extractErrorMessage,
  formatRelativeTime,
  formatWibDateTime,
  formatWibTime,
} from "@/lib/utils";

type SensorKey = "ph" | "tds" | "temperature";

const ACTUATOR_LABELS: Record<string, string> = {
  drain_servo: "Servo Saluran Buang (Buang Sampel)",
  sample_diverter: "Pengarah Sampel Otomatis",
};

function makeClientCommandId(prefix: string): string {
  return `CLI-${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase();
}

function ActuatorStateBadge({ state }: { state: "idle" | "busy" | "error" }) {
  if (state === "busy") {
    return <Badge variant="warning">Sedang bekerja</Badge>;
  }
  if (state === "error") {
    return <Badge variant="danger">Gangguan</Badge>;
  }
  return <Badge variant="success">Siaga</Badge>;
}

export function DevicesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useQuery(api.users.getCurrentUser);
  const devices = useQuery(api.devices.list);

  const registerDevice = useMutation(api.devices.register);
  const updateCalibration = useMutation(api.devices.updateCalibration);
  const updateDeviceInfo = useMutation(api.devices.updateDeviceInfo);
  const requestSync = useMutation(api.devices.requestSync);
  const triggerActuator = useMutation(api.commands.triggerActuator);

  const paramDeviceId = searchParams.get("device");
  const selectedDeviceId = useMemo(() => {
    if (!devices || devices.length === 0) return null;
    const matched = devices.find((d) => d._id === paramDeviceId);
    if (matched) return matched._id;
    const firstOnline = devices.find((d) => d.isOnline);
    return (firstOnline ?? devices[0])._id;
  }, [devices, paramDeviceId]);

  useEffect(() => {
    if (!devices || devices.length === 0 || !selectedDeviceId) return;
    if (paramDeviceId !== selectedDeviceId) {
      setSearchParams({ device: selectedDeviceId }, { replace: true });
    }
  }, [devices, paramDeviceId, selectedDeviceId, setSearchParams]);

  const detail = useQuery(
    api.devices.get,
    selectedDeviceId ? { deviceId: selectedDeviceId } : "skip",
  );

  // Seamless fallback when the active Convex deployment has not synced the
  // enriched api.devices.get payload yet (e.g. only Vite dev was restarted).
  const needsSessionFallback = Boolean(
    detail && !Array.isArray(detail.recentReadings),
  );
  const fallbackSessions = useQuery(
    api.sessions.listSessions,
    needsSessionFallback && !detail?.activeSession && selectedDeviceId
      ? { deviceId: selectedDeviceId, limit: 1 }
      : "skip",
  );
  const fallbackSessionId =
    detail?.activeSession?._id ?? fallbackSessions?.[0]?._id ?? null;
  const fallbackSessionDetail = useQuery(
    api.sessions.getSessionDetail,
    needsSessionFallback && fallbackSessionId
      ? { sessionId: fallbackSessionId }
      : "skip",
  );

  const resolvedLatestSession =
    detail?.latestSession ??
    detail?.activeSession ??
    fallbackSessionDetail?.session ??
    fallbackSessions?.[0] ??
    null;

  const resolvedRecentReadings = useMemo(() => {
    if (Array.isArray(detail?.recentReadings)) {
      return detail.recentReadings;
    }
    if (Array.isArray(fallbackSessionDetail?.readings)) {
      return fallbackSessionDetail.readings.slice(-24);
    }
    return [];
  }, [detail?.recentReadings, fallbackSessionDetail?.readings]);

  const resolvedLatestReading =
    detail?.latestReading ??
    (resolvedRecentReadings.length > 0
      ? resolvedRecentReadings[resolvedRecentReadings.length - 1]
      : null);

  const resolvedLatestSummary =
    detail?.latestSummary ??
    fallbackSessionDetail?.liveSummary ??
    resolvedLatestSession?.summary ??
    null;

  const resolvedMonitoringRanges =
    detail?.monitoringRanges ??
    resolvedLatestSession?.monitoringRangeSnapshot ??
    null;

  const resolvedRecentCommands = Array.isArray(detail?.recentCommands)
    ? detail.recentCommands
    : [];

  const resolvedPendingCommandCount =
    typeof detail?.pendingCommandCount === "number"
      ? detail.pendingCommandCount
      : resolvedRecentCommands.filter(
          (c) => c.deliveryStatus === "queued" || c.deliveryStatus === "sent",
        ).length;

  // Register device state
  const [regOpen, setRegOpen] = useState(false);
  const [deviceCode, setDeviceCode] = useState("AQ-ESP32-01");
  const [label, setLabel] = useState("Unit Portabel Lab #1");
  const [isSimulated, setIsSimulated] = useState(false);
  const [firmwareVersion, setFirmwareVersion] = useState("fw-1.0.0");
  const [actuatorType, setActuatorType] = useState("drain_servo");
  const [submitting, setSubmitting] = useState(false);

  // Edit device info state
  const [editOpen, setEditOpen] = useState(false);
  const [editLabel, setEditLabel] = useState("");
  const [editFirmware, setEditFirmware] = useState("");
  const [editActuator, setEditActuator] = useState("drain_servo");

  // Calibration state
  const [calDevice, setCalDevice] = useState<{
    id: Id<"devices">;
    code: string;
  } | null>(null);
  const [calSensor, setCalSensor] = useState<SensorKey>("ph");
  const [calReference, setCalReference] = useState("");
  const [calDeviation, setCalDeviation] = useState("");
  const [calNotes, setCalNotes] = useState("");

  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const selectDevice = (id: Id<"devices">) => {
    setSearchParams({ device: id });
  };

  const openCalibration = (sensor: SensorKey = "ph") => {
    if (!detail) return;
    setCalDevice({ id: detail._id, code: detail.deviceCode });
    setCalSensor(sensor);
    const existing = detail.calibrations[sensor];
    setCalReference(existing?.reference ?? "");
    setCalDeviation(existing?.deviationNote ?? "");
    setCalNotes(existing?.notes ?? "");
  };

  const openEditDevice = () => {
    if (!detail) return;
    setEditLabel(detail.label);
    setEditFirmware(detail.firmwareVersion ?? "");
    setEditActuator(detail.actuatorType);
    setEditOpen(true);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await registerDevice({
        deviceCode,
        label,
        isSimulated,
        firmwareVersion: firmwareVersion || undefined,
        actuatorType,
      });
      toast.success(`Perangkat ${deviceCode.toUpperCase()} terdaftar.`);
      setRegOpen(false);
      setSearchParams({ device: res.deviceId });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEditSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSubmitting(true);
    try {
      await updateDeviceInfo({
        deviceId: detail._id,
        label: editLabel,
        firmwareVersion: editFirmware || undefined,
        actuatorType: editActuator,
      });
      toast.success("Informasi perangkat diperbarui.");
      setEditOpen(false);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCalibration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!calDevice) return;
    setSubmitting(true);
    try {
      await updateCalibration({
        deviceId: calDevice.id,
        sensor: calSensor,
        calibratedAt: Date.now(),
        reference: calReference,
        deviationNote: calDeviation,
        notes: calNotes || undefined,
      });
      toast.success(`Kalibrasi ${calSensor.toUpperCase()} tersimpan.`);
      setCalDevice(null);
      setCalReference("");
      setCalDeviation("");
      setCalNotes("");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSync = async (deviceId: Id<"devices">) => {
    setActionBusy("sync");
    try {
      await requestSync({ deviceId });
      toast.info("Perintah sinkronisasi dikirim ke perangkat.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setActionBusy(null);
    }
  };

  const handleTriggerActuator = async () => {
    if (!detail) return;
    setActionBusy("actuator");
    try {
      const res = await triggerActuator({
        deviceId: detail._id,
        clientCommandId: makeClientCommandId("DRAIN"),
      });
      toast.info(
        `Perintah Buang Sampel dikirim ke ${detail.deviceCode} (${res.commandId}).`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setActionBusy(null);
    }
  };

  // Compute live telemetry readout across rawDiagnostics / latestReading / latestSummary
  const telemetry = useMemo(() => {
    if (!detail) return null;

    const raw = detail.rawDiagnostics;
    const reading = resolvedLatestReading;
    const summary = resolvedLatestSummary;
    const session = resolvedLatestSession;

    const useRaw =
      Boolean(raw) &&
      (!detail.activeSession ||
        (raw?.receivedAt ?? 0) > (reading?.receivedAt ?? 0));

    let phValue: number | null = null;
    let tdsValue: number | null = null;
    let tempValue: number | null = null;
    let phQuality: string | undefined;
    let tdsQuality: string | undefined;
    let tempQuality: string | undefined;
    let sourceLabel = "Menunggu pembacaan sensor";

    if (useRaw && raw) {
      phValue = raw.computedPh ?? null;
      tdsValue = raw.computedTdsPpm ?? null;
      tempValue = raw.temperatureC ?? null;
      sourceLabel = `Diagnostik langsung · ${formatWibTime(raw.receivedAt)} WIB`;
    } else if (reading) {
      phQuality = reading.quality.ph;
      tdsQuality = reading.quality.tds;
      tempQuality = reading.quality.temperature;
      phValue =
        phQuality === "valid" || phQuality === "out_of_sensor_range"
          ? reading.ph
          : null;
      tdsValue =
        tdsQuality === "valid" || tdsQuality === "out_of_sensor_range"
          ? reading.tdsPpm
          : null;
      tempValue =
        tempQuality === "valid" || tempQuality === "out_of_sensor_range"
          ? reading.temperatureC
          : null;
      sourceLabel = detail.activeSession
        ? `Live · ${detail.activeSession.sessionCode} · ${formatWibTime(reading.receivedAt)} WIB`
        : session
          ? `Sesi terakhir · ${session.sessionCode} · ${formatWibTime(reading.receivedAt)} WIB`
          : `Pembacaan terakhir · ${formatWibTime(reading.receivedAt)} WIB`;
    } else if (summary?.hasValidData) {
      phValue = summary.ph.finalValue;
      tdsValue = summary.tds.finalValue;
      tempValue = summary.temperature.finalValue;
      sourceLabel = session
        ? `Ringkasan sesi terakhir · ${session.sessionCode}`
        : "Ringkasan sesi terakhir";
    }

    const tdsScaleMax = tdsValue !== null && tdsValue > 1000 ? 1500 : 1000;
    const tempScaleMin =
      tempValue !== null && tempValue < 0
        ? Math.floor(tempValue / 10) * 10
        : 0;
    const tempScaleMax =
      tempValue !== null && tempValue > 50
        ? Math.ceil(tempValue / 10) * 10
        : 50;

    return {
      phValue,
      tdsValue,
      tempValue,
      phQuality,
      tdsQuality,
      tempQuality,
      tdsScaleMax,
      tempScaleMin,
      tempScaleMax,
      sourceLabel,
    };
  }, [detail, resolvedLatestReading, resolvedLatestSummary, resolvedLatestSession]);

  const hasRunningSession = Boolean(
    detail?.activeSession &&
      ["pending", "active", "finishing", "disconnected"].includes(
        detail.activeSession.status,
      ),
  );

  const canDrain = Boolean(
    user?.canOperate &&
      detail?.isOnline &&
      !detail.needsSync &&
      !hasRunningSession &&
      (detail.actuatorState ?? "idle") !== "busy",
  );

  const drainDisabledReason = !user?.canOperate
    ? "Mode Peninjau hanya dapat melihat data."
    : !detail?.isOnline
      ? "Perangkat sedang offline."
      : detail.needsSync
        ? "Jalankan sinkronisasi perangkat terlebih dahulu."
        : hasRunningSession
          ? "Nonaktif selama sesi pengukuran masih berjalan."
          : (detail?.actuatorState ?? "idle") === "busy"
            ? "Siklus aktuator sedang berlangsung."
            : null;

  return (
    <div className="page-stack">
      <div className="page-toolbar">
        <p className="text-xs font-medium text-[#526b79]">
          Panel monitoring sensor pH, TDS, suhu air, diagnostik probe, dan
          kontrol aktuator per perangkat.
        </p>
        {user?.canOperate && (
          <Button size="sm" onClick={() => setRegOpen(true)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Tambah perangkat
          </Button>
        )}
      </div>

      {devices === undefined ? (
        <div className="page-panel h-64 animate-pulse bg-[#f4f8f9]" />
      ) : devices.length === 0 ? (
        <div className="page-panel-flush">
          <div className="page-empty">
            <img src={meter} alt="" />
            <strong>Belum ada perangkat terdaftar</strong>
            <p>
              Daftarkan ESP32 fisik atau aktifkan perangkat simulasi untuk mulai
              memantau sensor dan menjalankan sesi.
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Device Switcher Strip */}
          <div
            className="device-switcher"
            role="group"
            aria-label="Pilih perangkat yang dipantau"
          >
            {devices.map((d) => {
              const selected = d._id === selectedDeviceId;
              return (
                <button
                  key={d._id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => selectDevice(d._id)}
                  className="device-tab"
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      d.isOnline ? "bg-[#2f7264]" : "bg-[#c77066]"
                    }`}
                  />
                  <span className="font-mono text-xs font-bold">
                    {d.deviceCode}
                  </span>
                  <span className="max-w-[140px] truncate text-[11px] opacity-80">
                    {d.label}
                  </span>
                  {d.isSimulated && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        selected
                          ? "bg-white/15 text-white"
                          : "bg-[#d8edf0] text-[#24566d]"
                      }`}
                    >
                      Simulasi
                    </span>
                  )}
                  {d.activeSession && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                        selected
                          ? "bg-[#3c9bbd] text-white"
                          : "bg-[#dff0f4] text-[#1f556e]"
                      }`}
                    >
                      Aktif
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {detail === undefined ? (
            <div className="page-panel h-72 animate-pulse bg-[#f4f8f9]" />
          ) : detail === null ? (
            <div className="page-panel p-8 text-center text-sm text-[#526b79]">
              Data perangkat tidak ditemukan.
            </div>
          ) : (
            <>
              {/* Device Telemetry Header */}
              <section
                className="page-panel flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
                aria-label="Informasi dan tindakan perangkat"
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#eaf2f4] text-[#284c60]">
                      <Cpu className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h2 className="font-mono text-lg font-bold tracking-tight text-[#17394c]">
                      {detail.deviceCode}
                    </h2>
                    <OnlineBadge online={detail.isOnline} />
                    <SimulationBadge isSimulated={detail.isSimulated} />
                    <span className="rounded-full bg-[#f4f9fa] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#526b79]">
                      aquatrace/{detail.deviceCode}/+
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#526b79]">
                    <span className="font-bold text-[#17394c]">
                      {detail.label}
                    </span>
                    <span>Firmware {detail.firmwareVersion ?? "--"}</span>
                    <span>Terlihat {formatRelativeTime(detail.lastSeenAt)}</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#226381]">
                      <Radio className="h-3 w-3" aria-hidden="true" />
                      {telemetry?.sourceLabel}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {user?.canOperate && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={openEditDevice}
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        Ubah
                      </Button>
                      {(detail.needsSync || detail.isOnline) && (
                        <Button
                          size="sm"
                          variant={detail.needsSync ? "secondary" : "outline"}
                          disabled={actionBusy === "sync"}
                          onClick={() => void handleSync(detail._id)}
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${actionBusy === "sync" ? "motion-safe:animate-spin" : ""}`}
                            aria-hidden="true"
                          />
                          Sinkronkan
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openCalibration("ph")}
                      >
                        <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                        Kalibrasi
                      </Button>
                    </>
                  )}

                  {detail.activeSession ? (
                    <Button size="sm" asChild>
                      <Link to={`/sampling?session=${detail.activeSession._id}`}>
                        Buka sesi
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : (
                    user?.canOperate && (
                      <Button size="sm" asChild>
                        <Link to={`/sampling?deviceId=${detail._id}`}>
                          Mulai sampling
                          <ArrowRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </Link>
                      </Button>
                    )
                  )}
                </div>
              </section>

              {/* Contextual Sync / Disconnected Alert */}
              {(detail.needsSync ||
                detail.activeSession?.status === "disconnected") && (
                <div
                  role="alert"
                  className="page-notice page-notice-warn justify-between"
                >
                  <span className="inline-flex items-center gap-2">
                    <AlertTriangle
                      className="h-4 w-4 shrink-0 text-[#c78a44]"
                      aria-hidden="true"
                    />
                    {detail.activeSession?.status === "disconnected"
                      ? `Koneksi perangkat terputus saat sesi ${detail.activeSession.sessionCode} berjalan. Jalankan sinkronisasi saat perangkat kembali online atau buka halaman Sampling untuk menutup sesi secara lokal.`
                      : "Perangkat memerlukan sinkronisasi status sebelum sesi pengukuran baru atau kontrol aktuator dapat dijalankan."}
                  </span>
                  {detail.activeSession && (
                    <Link
                      to={`/sampling?session=${detail.activeSession._id}`}
                      className="font-extrabold text-[#1f556e] underline underline-offset-2"
                    >
                      Buka sesi
                    </Link>
                  )}
                </div>
              )}

              {/* Band 1: 3 Blynk-style Sensor Gauge Widgets */}
              <section
                className="device-gauges-grid"
                aria-label="Pembacaan sensor utama"
              >
                <DeviceGaugeCard
                  channelCode="CH-1"
                  label="pH Air"
                  unit="pH"
                  value={telemetry?.phValue ?? null}
                  digits={2}
                  scaleMin={0}
                  scaleMax={14}
                  color="#254f73"
                  trackTint="rgb(37 79 115 / 0.18)"
                  health={detail.sensorStatus?.ph ?? "unknown"}
                  quality={telemetry?.phQuality}
                  rangeMin={resolvedMonitoringRanges?.phMin}
                  rangeMax={resolvedMonitoringRanges?.phMax}
                  sessionMin={resolvedLatestSummary?.ph.min}
                  sessionMax={resolvedLatestSummary?.ph.max}
                  rawMv={detail.rawDiagnostics?.phMv}
                  calibration={detail.calibrations?.ph}
                  canOperate={Boolean(user?.canOperate)}
                  onCalibrate={() => openCalibration("ph")}
                />

                <DeviceGaugeCard
                  channelCode="CH-2"
                  label="TDS"
                  unit="ppm"
                  value={telemetry?.tdsValue ?? null}
                  digits={0}
                  scaleMin={0}
                  scaleMax={telemetry?.tdsScaleMax ?? 1000}
                  color="#3c9bbd"
                  trackTint="rgb(60 155 189 / 0.2)"
                  health={detail.sensorStatus?.tds ?? "unknown"}
                  quality={telemetry?.tdsQuality}
                  rangeMin={resolvedMonitoringRanges?.tdsMin}
                  rangeMax={resolvedMonitoringRanges?.tdsMax}
                  sessionMin={resolvedLatestSummary?.tds.min}
                  sessionMax={resolvedLatestSummary?.tds.max}
                  rawMv={detail.rawDiagnostics?.tdsMv}
                  calibration={detail.calibrations?.tds}
                  canOperate={Boolean(user?.canOperate)}
                  onCalibrate={() => openCalibration("tds")}
                />

                <DeviceGaugeCard
                  channelCode="CH-3"
                  label="Suhu Air"
                  unit="°C"
                  value={telemetry?.tempValue ?? null}
                  digits={1}
                  scaleMin={telemetry?.tempScaleMin ?? 0}
                  scaleMax={telemetry?.tempScaleMax ?? 50}
                  color="#c78a44"
                  trackTint="rgb(199 138 68 / 0.2)"
                  health={detail.sensorStatus?.temperature ?? "unknown"}
                  quality={telemetry?.tempQuality}
                  rangeMin={resolvedMonitoringRanges?.tempMin}
                  rangeMax={resolvedMonitoringRanges?.tempMax}
                  sessionMin={resolvedLatestSummary?.temperature.min}
                  sessionMax={resolvedLatestSummary?.temperature.max}
                  calibration={detail.calibrations?.temperature}
                  canOperate={Boolean(user?.canOperate)}
                  onCalibrate={() => openCalibration("temperature")}
                />
              </section>

              {/* Band 2: SuperChart (8 cols) + Actuator/Session & Diagnostics (4 cols) */}
              <div className="device-blynk-grid">
                <div className="device-blynk-main">
                  <DeviceSuperChart
                    readings={resolvedRecentReadings}
                    monitoringRanges={resolvedMonitoringRanges}
                    sessionLabel={
                      resolvedLatestSession
                        ? `${resolvedLatestSession.sessionCode} · ${resolvedLatestSession.locationSnapshot.name}`
                        : null
                    }
                    isLive={Boolean(
                      detail.activeSession &&
                        detail.activeSession.status === "active",
                    )}
                    isSimulated={detail.isSimulated}
                  />
                </div>

                <div className="device-blynk-side">
                  {/* Actuator Control & Session Summary Card */}
                  <section
                    className="page-panel space-y-3.5"
                    aria-labelledby="actuator-panel-title"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2
                          id="actuator-panel-title"
                          className="text-sm font-extrabold tracking-tight text-[#17394c]"
                        >
                          Kontrol Aktuator &amp; Sesi
                        </h2>
                        <p className="text-xs text-[#526b79]">
                          {ACTUATOR_LABELS[detail.actuatorType] ??
                            detail.actuatorType}
                        </p>
                      </div>
                      <ActuatorStateBadge state={detail.actuatorState ?? "idle"} />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#f4f9fa] px-3 py-2 text-xs">
                      <span className="text-[#526b79]">Terakhir dipicu</span>
                      <span className="font-mono font-semibold text-[#17394c]">
                        {detail.lastActuatorAt
                          ? formatWibDateTime(detail.lastActuatorAt)
                          : "Belum pernah"}
                      </span>
                    </div>

                    {user?.canOperate && (
                      <div className="space-y-1.5">
                        <Button
                          type="button"
                          variant="secondary"
                          className="w-full"
                          disabled={!canDrain || actionBusy === "actuator"}
                          onClick={() => void handleTriggerActuator()}
                        >
                          <Droplet className="h-3.5 w-3.5" aria-hidden="true" />
                          {actionBusy === "actuator"
                            ? "Mengirim perintah..."
                            : "Buang sampel"}
                        </Button>
                        {drainDisabledReason && (
                          <p className="text-[11px] font-medium text-[#6b8492]">
                            {drainDisabledReason}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="space-y-2 border-t border-dashed border-[#d7e2e7] pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#17394c]">
                          {detail.activeSession
                            ? "Sesi aktif"
                            : "Sesi terakhir"}
                        </span>
                        {resolvedLatestSession && (
                          <SessionStatusBadge
                            status={resolvedLatestSession.status}
                            finishAckDelayed={
                              resolvedLatestSession.finishAckDelayed
                            }
                          />
                        )}
                      </div>

                      {resolvedLatestSession ? (
                        <div className="space-y-1 text-xs">
                          <p className="font-bold text-[#17394c]">
                            {resolvedLatestSession.locationSnapshot.name}
                          </p>
                          <p className="font-mono text-[11px] text-[#526b79]">
                            {resolvedLatestSession.sessionCode} ·{" "}
                            {formatWibDateTime(resolvedLatestSession.startedAt)}
                          </p>
                          <Link
                            to={
                              detail.activeSession
                                ? `/sampling?session=${detail.activeSession._id}`
                                : `/history/${resolvedLatestSession._id}`
                            }
                            className="inline-flex items-center gap-1 pt-0.5 text-xs font-extrabold text-[#226381] hover:underline"
                          >
                            {detail.activeSession
                              ? "Pantau sesi langsung"
                              : "Lihat detail sesi"}
                            <ArrowRight
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      ) : (
                        <p className="text-xs text-[#6b8492]">
                          Belum ada sesi tercatat untuk perangkat ini.
                        </p>
                      )}
                    </div>
                  </section>

                  {/* Raw ADC Diagnostics Card */}
                  <section
                    className="page-panel space-y-3"
                    aria-labelledby="diag-panel-title"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2
                          id="diag-panel-title"
                          className="text-sm font-extrabold tracking-tight text-[#17394c]"
                        >
                          Diagnostik Probe Mentah
                        </h2>
                        <p className="font-mono text-[11px] text-[#526b79]">
                          aquatrace/{detail.deviceCode}/diag
                        </p>
                      </div>
                      <Activity
                        className="h-4 w-4 shrink-0 text-[#3c9bbd]"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="diag-tile-grid">
                      <div className="rounded-xl bg-[#f4f9fa] px-2.5 py-2">
                        <span className="block text-[10px] font-semibold text-[#6b8492]">
                          pH Probe
                        </span>
                        <span className="font-mono text-xs font-bold text-[#17394c] tabular-nums">
                          {detail.rawDiagnostics?.phMv != null
                            ? `${Math.round(detail.rawDiagnostics.phMv)} mV`
                            : "--"}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#f4f9fa] px-2.5 py-2">
                        <span className="block text-[10px] font-semibold text-[#6b8492]">
                          TDS Probe
                        </span>
                        <span className="font-mono text-xs font-bold text-[#17394c] tabular-nums">
                          {detail.rawDiagnostics?.tdsMv != null
                            ? `${Math.round(detail.rawDiagnostics.tdsMv)} mV`
                            : "--"}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#f4f9fa] px-2.5 py-2">
                        <span className="block text-[10px] font-semibold text-[#6b8492]">
                          DS18B20
                        </span>
                        <span className="font-mono text-xs font-bold text-[#17394c] tabular-nums">
                          {detail.rawDiagnostics?.temperatureC != null
                            ? `${detail.rawDiagnostics.temperatureC.toFixed(1)} °C`
                            : "--"}
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#526b79]">
                      {detail.rawDiagnostics
                        ? `Pembaruan mentah terakhir ${formatWibDateTime(detail.rawDiagnostics.receivedAt)}`
                        : "Belum ada paket diagnostik pra-sesi yang masuk."}
                    </p>
                  </section>
                </div>
              </div>

              {/* Band 3: Device Command Log */}
              <section
                className="page-panel-flush"
                aria-labelledby="cmd-log-title"
              >
                <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#d7e2e7] px-6 py-4">
                  <div className="flex items-center gap-2">
                    <h2
                      id="cmd-log-title"
                      className="text-sm font-extrabold tracking-tight text-[#17394c]"
                    >
                      Log Perintah Perangkat
                    </h2>
                    <Badge variant="neutral">
                      {resolvedRecentCommands.length}
                    </Badge>
                    {resolvedPendingCommandCount > 0 && (
                      <Badge variant="info">
                        {resolvedPendingCommandCount} menunggu
                      </Badge>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-[#526b79]">
                    {detail.deviceCode}
                  </span>
                </div>

                {resolvedRecentCommands.length === 0 ? (
                  <p className="px-6 py-6 text-xs text-[#6b8492]">
                    Belum ada riwayat perintah untuk perangkat ini.
                  </p>
                ) : (
                  <div className="aqua-table-wrap" tabIndex={0}>
                    <table className="aqua-table min-w-[540px]">
                      <thead>
                        <tr>
                          <th scope="col">Aksi</th>
                          <th scope="col">ID Perintah</th>
                          <th scope="col">Waktu</th>
                          <th scope="col">Status</th>
                          <th scope="col">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resolvedRecentCommands.map((cmd) => (
                          <tr key={cmd._id}>
                            <td className="font-mono text-xs font-bold text-[#17394c]">
                              {cmd.action}
                            </td>
                            <td className="font-mono text-[11px] text-[#526b79]">
                              {cmd.commandId}
                            </td>
                            <td className="font-mono text-xs text-[#526b79] tabular-nums">
                              {formatWibDateTime(cmd.createdAt)}
                            </td>
                            <td>
                              <CommandStatusBadge status={cmd.deliveryStatus} />
                            </td>
                            <td className="text-xs text-[#7c3c33]">
                              {cmd.errorReason ?? "--"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      )}

      {/* Register device dialog */}
      <Dialog open={regOpen} onOpenChange={setRegOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Daftarkan Perangkat</DialogTitle>
            <DialogDescription>
              ID perangkat digunakan pada topik MQTT{" "}
              <code className="font-mono text-[#17394c]">
                aquatrace/&#123;deviceId&#125;/...
              </code>
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dev-code">ID perangkat</Label>
              <Input
                id="dev-code"
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value)}
                placeholder="AQ-ESP32-01"
                className="font-mono uppercase"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dev-label">Label</Label>
              <Input
                id="dev-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dev-fw">Firmware</Label>
                <Input
                  id="dev-fw"
                  value={firmwareVersion}
                  onChange={(e) => setFirmwareVersion(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dev-act">Aktuator</Label>
                <Select
                  id="dev-act"
                  value={actuatorType}
                  onChange={(e) => setActuatorType(e.target.value)}
                >
                  <option value="drain_servo">Servo Saluran Buang</option>
                  <option value="sample_diverter">Pengarah Sampel</option>
                </Select>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#17394c]">
              <input
                type="checkbox"
                checked={isSimulated}
                onChange={(e) => setIsSimulated(e.target.checked)}
                className="h-4 w-4 accent-[#284c60]"
              />
              Jadikan perangkat simulasi (seluruh data berlabel Simulasi)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRegOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit device info dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ubah Perangkat - {detail?.deviceCode}</DialogTitle>
            <DialogDescription>
              Perbarui label tampilan, versi firmware, atau tipe aktuator.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-label">Label</Label>
              <Input
                id="edit-label"
                value={editLabel}
                onChange={(e) => setEditLabel(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-fw">Firmware</Label>
                <Input
                  id="edit-fw"
                  value={editFirmware}
                  onChange={(e) => setEditFirmware(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-act">Aktuator</Label>
                <Select
                  id="edit-act"
                  value={editActuator}
                  onChange={(e) => setEditActuator(e.target.value)}
                >
                  <option value="drain_servo">Servo Saluran Buang</option>
                  <option value="sample_diverter">Pengarah Sampel</option>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Calibration dialog */}
      <Dialog
        open={calDevice !== null}
        onOpenChange={(open) => !open && setCalDevice(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kalibrasi - {calDevice?.code}</DialogTitle>
            <DialogDescription>
              Catat acuan uji dan selisih pembacaan terbaru (AT-09).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCalibration} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cal-sensor">Sensor</Label>
              <Select
                id="cal-sensor"
                value={calSensor}
                onChange={(e) => {
                  const next = e.target.value as SensorKey;
                  setCalSensor(next);
                  const existing = detail?.calibrations[next];
                  setCalReference(existing?.reference ?? "");
                  setCalDeviation(existing?.deviationNote ?? "");
                  setCalNotes(existing?.notes ?? "");
                }}
              >
                <option value="ph">Probe pH (E-201-C)</option>
                <option value="tds">TDS Meter V1.0</option>
                <option value="temperature">Suhu Air (DS18B20)</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-ref">Acuan / buffer</Label>
              <Input
                id="cal-ref"
                value={calReference}
                onChange={(e) => setCalReference(e.target.value)}
                placeholder="Buffer pH 4.01 & 6.86"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-dev">Selisih hasil</Label>
              <Input
                id="cal-dev"
                value={calDeviation}
                onChange={(e) => setCalDeviation(e.target.value)}
                placeholder="±0.05 pH"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-notes">Catatan (opsional)</Label>
              <Textarea
                id="cal-notes"
                value={calNotes}
                onChange={(e) => setCalNotes(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setCalDevice(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
