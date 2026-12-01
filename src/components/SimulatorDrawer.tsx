import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  FlaskConical,
  HeartPulse,
  Play,
  PowerOff,
  Radio,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  CommandStatusBadge,
  OnlineBadge,
  SessionStatusBadge,
} from "@/components/ui/status-badges";
import { extractErrorMessage, formatRelativeTime } from "@/lib/utils";

interface SimulatorDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function SimulatorDrawer({ open, onClose }: SimulatorDrawerProps) {
  const simDevices = useQuery(api.simulator.getSimulatorState);
  const ensureDemoSeed = useMutation(api.simulator.ensureDemoSeed);
  const sendHeartbeat = useMutation(api.simulator.sendHeartbeat);
  const ackCommand = useMutation(api.simulator.ackCommand);
  const sendTelemetry = useMutation(api.simulator.sendTelemetry);
  const sendDuplicateBatch = useMutation(api.simulator.sendDuplicateBatch);
  const simulateDisconnect = useMutation(api.simulator.simulateDisconnect);
  const simulateLocalStop = useMutation(api.simulator.simulateLocalStopButton);

  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [autoHeartbeat, setAutoHeartbeat] = useState<boolean>(true);
  const [autoAck, setAutoAck] = useState<boolean>(true);
  const [autoTelemetry, setAutoTelemetry] = useState<boolean>(true);
  const [intervalSec, setIntervalSec] = useState<number>(3);
  const [faultSensor, setFaultSensor] = useState<
    "none" | "ph" | "tds" | "temperature"
  >("none");
  const [outOfRangeMode, setOutOfRangeMode] = useState<boolean>(false);
  const [useServerFallbackTime, setUseServerFallbackTime] =
    useState<boolean>(false);
  const [basePh, setBasePh] = useState<number>(7.1);
  const [baseTds, setBaseTds] = useState<number>(290);
  const [baseTemp, setBaseTemp] = useState<number>(27.5);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const ackedCmdIdsRef = useRef<Set<string>>(new Set());
  const nextSeqMapRef = useRef<Record<string, number>>({});

  // Auto-select first simulated device
  useEffect(() => {
    if (!simDevices || simDevices.length === 0) return;
    const stillExists = simDevices.some(
      (s) => s.device._id === selectedDeviceId,
    );
    if (!stillExists) {
      setSelectedDeviceId(simDevices[0].device._id);
    }
  }, [simDevices, selectedDeviceId]);

  const currentSim =
    simDevices?.find((s) => s.device._id === selectedDeviceId) ??
    simDevices?.[0] ??
    null;

  // Keep local seq counter synced with backend lastSeq
  useEffect(() => {
    if (!currentSim?.activeSession) return;
    const sid = currentSim.activeSession._id;
    const known = nextSeqMapRef.current[sid] ?? 0;
    if (currentSim.lastSeq >= known) {
      nextSeqMapRef.current[sid] = currentSim.lastSeq;
    }
  }, [currentSim?.activeSession?._id, currentSim?.lastSeq]);

  // Auto-heartbeat loop (10s per PRD §5)
  useEffect(() => {
    if (!autoHeartbeat || !currentSim) return;
    const deviceId = currentSim.device._id;
    const runBeat = () => {
      // Only send heartbeat automatically if device isn't intentionally waiting for sync after disconnect
      if (currentSim.device.needsSync && !currentSim.device.isOnline) return;
      void sendHeartbeat({
        deviceId,
        sensorStatus: {
          ph: faultSensor === "ph" ? "fault" : "ok",
          tds: faultSensor === "tds" ? "fault" : "ok",
          temperature: faultSensor === "temperature" ? "fault" : "ok",
        },
      }).catch(() => {});
    };

    const timer = window.setInterval(runBeat, 10_000);
    return () => window.clearInterval(timer);
  }, [
    autoHeartbeat,
    currentSim?.device._id,
    currentSim?.device.needsSync,
    currentSim?.device.isOnline,
    faultSensor,
    sendHeartbeat,
  ]);

  // Auto-ACK pending commands (mimics ESP32 confirming START, FINISH, ACTUATOR_DRAIN, SYNC)
  useEffect(() => {
    if (!autoAck || !currentSim) return;
    if (!currentSim.device.isOnline && currentSim.device.needsSync) return;

    for (const cmd of currentSim.pendingCommands) {
      if (ackedCmdIdsRef.current.has(cmd.commandId)) continue;
      ackedCmdIdsRef.current.add(cmd.commandId);

      const delayMs = cmd.action === "ACTUATOR_DRAIN" ? 1200 : 650;
      window.setTimeout(async () => {
        try {
          await ackCommand({
            deviceId: currentSim.device._id,
            commandId: cmd.commandId,
            result: cmd.action === "START" ? "accepted" : "completed",
            keepActiveSessionOnSync: true,
          });
        } catch {
          ackedCmdIdsRef.current.delete(cmd.commandId);
        }
      }, delayMs);
    }
  }, [
    autoAck,
    currentSim?.device._id,
    currentSim?.device.isOnline,
    currentSim?.device.needsSync,
    currentSim?.pendingCommands,
    ackCommand,
  ]);

  // Auto-telemetry loop when session is ACTIVE
  useEffect(() => {
    if (
      !autoTelemetry ||
      !currentSim ||
      !currentSim.activeSession ||
      currentSim.activeSession.status !== "active"
    ) {
      return;
    }

    const deviceId = currentSim.device._id;
    const sessionId = currentSim.activeSession._id;
    const sessionCode = currentSim.activeSession.sessionCode;

    const emitOne = async () => {
      const nextSeq = (nextSeqMapRef.current[sessionId] ?? currentSim.lastSeq) + 1;
      nextSeqMapRef.current[sessionId] = nextSeq;

      const jitter = (amp: number) => (Math.random() - 0.5) * 2 * amp;
      const phVal = outOfRangeMode
        ? Number((9.3 + jitter(0.15)).toFixed(2))
        : Number((basePh + jitter(0.18)).toFixed(2));
      const tdsVal = outOfRangeMode
        ? Math.round(680 + jitter(25))
        : Math.round(baseTds + jitter(16));
      const tempVal = Number((baseTemp + jitter(0.35)).toFixed(1));

      try {
        await sendTelemetry({
          deviceId,
          sessionCode,
          seq: nextSeq,
          measuredAt: useServerFallbackTime ? undefined : Date.now(),
          ph: faultSensor === "ph" ? null : phVal,
          tdsPpm: faultSensor === "tds" ? null : tdsVal,
          temperatureC: faultSensor === "temperature" ? null : tempVal,
          quality: {
            ph: faultSensor === "ph" ? "fault" : "valid",
            tds: faultSensor === "tds" ? "fault" : "valid",
            temperature: faultSensor === "temperature" ? "fault" : "valid",
          },
        });
      } catch {
        // Ignore transient errors if session just finished
      }
    };

    const timer = window.setInterval(() => {
      void emitOne();
    }, intervalSec * 1000);

    return () => window.clearInterval(timer);
  }, [
    autoTelemetry,
    currentSim?.device._id,
    currentSim?.activeSession?._id,
    currentSim?.activeSession?.status,
    currentSim?.activeSession?.sessionCode,
    currentSim?.lastSeq,
    intervalSec,
    faultSensor,
    outOfRangeMode,
    useServerFallbackTime,
    basePh,
    baseTds,
    baseTemp,
    sendTelemetry,
  ]);

  const handleSeedDemo = async () => {
    setBusyAction("seed");
    try {
      const res = await ensureDemoSeed({});
      toast.success(
        `Data simulasi siap (${res.createdLocations} lokasi baru, ${res.createdDevice ? "1 perangkat virtual dibuat" : "perangkat sudah ada"}).`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleManualTelemetry = async (overrideCode?: string) => {
    if (!currentSim) return;
    const session = currentSim.activeSession;
    const targetCode = overrideCode ?? session?.sessionCode;
    if (!targetCode) {
      toast.error("Tidak ada sesi aktif pada perangkat simulasi ini.");
      return;
    }

    setBusyAction(overrideCode ? "wrong-session" : "send-one");
    try {
      const sid = session?._id ?? "manual";
      const nextSeq =
        (nextSeqMapRef.current[sid] ?? currentSim.lastSeq) + 1;
      if (!overrideCode) {
        nextSeqMapRef.current[sid] = nextSeq;
      }

      const res = await sendTelemetry({
        deviceId: currentSim.device._id,
        sessionCode: targetCode,
        seq: nextSeq,
        measuredAt: useServerFallbackTime ? undefined : Date.now(),
        ph: faultSensor === "ph" ? null : Number(basePh.toFixed(2)),
        tdsPpm: faultSensor === "tds" ? null : Math.round(baseTds),
        temperatureC:
          faultSensor === "temperature" ? null : Number(baseTemp.toFixed(1)),
        quality: {
          ph: faultSensor === "ph" ? "fault" : "valid",
          tds: faultSensor === "tds" ? "fault" : "valid",
          temperature: faultSensor === "temperature" ? "fault" : "valid",
        },
      });

      if (res.status === "inserted") {
        toast.success(`Paket seq #${nextSeq} tersimpan.`);
      } else if (res.status === "duplicate") {
        toast.info(`Paket seq #${nextSeq} diabaikan (duplikat).`);
      } else {
        toast.warning(
          `Paket ditolak backend (${res.reason ?? "SESSION_MISMATCH"}) — isolasi sesi berhasil!`,
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicateTest = async () => {
    if (!currentSim?.activeSession) {
      toast.error("Mulai sesi aktif terlebih dahulu untuk uji duplikat.");
      return;
    }
    setBusyAction("dup");
    try {
      const sid = currentSim.activeSession._id;
      const testSeq = (nextSeqMapRef.current[sid] ?? currentSim.lastSeq) + 1;
      nextSeqMapRef.current[sid] = testSeq;
      const res = await sendDuplicateBatch({
        deviceId: currentSim.device._id,
        sessionCode: currentSim.activeSession.sessionCode,
        seq: testSeq,
        count: 10,
      });
      toast.success(
        `Uji U-03 (10x seq #${res.seq}): ${res.inserted} tersimpan, ${res.duplicates} duplikat disaring.`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleManualAck = async (
    deviceId: Id<"devices">,
    commandId: string,
    result: "accepted" | "completed" | "failed",
  ) => {
    setBusyAction(`ack-${commandId}`);
    try {
      await ackCommand({
        deviceId,
        commandId,
        result,
        reason: result === "failed" ? "Simulasi penolakan firmware" : undefined,
        keepActiveSessionOnSync: true,
      });
      toast.success(`ACK "${result}" dikirim untuk ${commandId}.`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-violet-200 bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-violet-100 bg-violet-50/80 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white">
            <FlaskConical className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-violet-950">
              Simulator Perangkat ESP32
            </h2>
            <p className="text-[11px] text-violet-700">
              Seluruh data diberi label Simulasi (PRD §1)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel simulator"
          className="rounded-lg p-1.5 text-violet-700 hover:bg-violet-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {!simDevices || simDevices.length === 0 ? (
          <div className="rounded-xl border border-dashed border-violet-300 bg-violet-50/50 p-5 text-center">
            <FlaskConical className="mx-auto mb-2 h-8 w-8 text-violet-500" />
            <p className="font-semibold text-slate-800">
              Belum ada perangkat simulasi
            </p>
            <p className="mt-1 text-slate-600">
              Buat perangkat virtual &amp; 3 titik contoh untuk mencoba seluruh alur
              platform selagi ESP32 fisik dirakit.
            </p>
            <Button
              className="mt-4 w-full bg-violet-700 hover:bg-violet-800"
              onClick={handleSeedDemo}
              disabled={busyAction === "seed"}
            >
              <Sparkles className="h-4 w-4" />
              Siapkan Data Awal Simulasi
            </Button>
          </div>
        ) : (
          <>
            {/* Device selector */}
            <div className="space-y-1.5">
              <Label htmlFor="sim-device-select">Perangkat Virtual Aktif</Label>
              <Select
                id="sim-device-select"
                value={currentSim?.device._id ?? ""}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
              >
                {simDevices.map((item) => (
                  <option key={item.device._id} value={item.device._id}>
                    {item.device.deviceCode} — {item.device.label}
                  </option>
                ))}
              </Select>
            </div>

            {currentSim && (
              <>
                {/* Live status box */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {currentSim.device.deviceCode}
                    </span>
                    <OnlineBadge online={currentSim.device.isOnline} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Terakhir kontak:{" "}
                      {formatRelativeTime(currentSim.device.lastSeenAt)}
                    </span>
                    {currentSim.device.needsSync && (
                      <span className="font-semibold text-rose-700">
                        Perlu Sinkronisasi
                      </span>
                    )}
                  </div>
                  {currentSim.activeSession ? (
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                      <div>
                        <p className="font-mono text-[11px] font-semibold text-slate-800">
                          {currentSim.activeSession.sessionCode}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {currentSim.activeSession.locationSnapshot.name} · Seq #
                          {currentSim.lastSeq}
                        </p>
                      </div>
                      <SessionStatusBadge
                        status={currentSim.activeSession.status}
                        finishAckDelayed={
                          currentSim.activeSession.finishAckDelayed
                        }
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Status: Siaga (tidak ada sesi berjalan)
                    </p>
                  )}
                </div>

                {/* Automation toggles */}
                <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
                  <p className="font-semibold text-slate-800">
                    Otomasi Firmware Virtual
                  </p>
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <HeartPulse className="h-3.5 w-3.5 text-emerald-600" />
                      Auto-Heartbeat (tiap 10 dtk)
                    </span>
                    <input
                      type="checkbox"
                      checked={autoHeartbeat}
                      onChange={(e) => setAutoHeartbeat(e.target.checked)}
                      className="h-4 w-4 accent-teal-700"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <Check className="h-3.5 w-3.5 text-teal-600" />
                      Auto-ACK Perintah (matikan untuk uji timeout 15d)
                    </span>
                    <input
                      type="checkbox"
                      checked={autoAck}
                      onChange={(e) => setAutoAck(e.target.checked)}
                      className="h-4 w-4 accent-teal-700"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <Activity className="h-3.5 w-3.5 text-sky-600" />
                      Auto-Kirim Telemetri saat Sesi Aktif
                    </span>
                    <input
                      type="checkbox"
                      checked={autoTelemetry}
                      onChange={(e) => setAutoTelemetry(e.target.checked)}
                      className="h-4 w-4 accent-teal-700"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-slate-600">Interval paket:</span>
                    <div className="flex gap-1">
                      {[2, 3, 5].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setIntervalSec(sec)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            intervalSec === sec
                              ? "bg-teal-700 text-white"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                          }`}
                        >
                          {sec} dtk
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Pending commands (for manual ACK testing) */}
                {currentSim.pendingCommands.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                    <p className="font-semibold text-amber-900">
                      Perintah Menunggu ACK ({currentSim.pendingCommands.length})
                    </p>
                    {currentSim.pendingCommands.map((cmd) => (
                      <div
                        key={cmd._id}
                        className="rounded-lg border border-amber-200 bg-white p-2 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-slate-900">
                            {cmd.action}
                          </span>
                          <CommandStatusBadge status={cmd.deliveryStatus} />
                        </div>
                        <p className="truncate font-mono text-[10px] text-slate-500">
                          {cmd.commandId}
                        </p>
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            className="h-7 flex-1 text-[11px]"
                            disabled={busyAction === `ack-${cmd.commandId}`}
                            onClick={() =>
                              handleManualAck(
                                currentSim.device._id,
                                cmd.commandId,
                                cmd.action === "START"
                                  ? "accepted"
                                  : "completed",
                              )
                            }
                          >
                            ACK Sukses
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 flex-1 text-[11px]"
                            disabled={busyAction === `ack-${cmd.commandId}`}
                            onClick={() =>
                              handleManualAck(
                                currentSim.device._id,
                                cmd.commandId,
                                "failed",
                              )
                            }
                          >
                            ACK Gagal
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Sensor parameters & fault injection */}
                <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
                  <p className="font-semibold text-slate-800">
                    Nilai Dasar &amp; Injeksi Gangguan Sensor
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label htmlFor="sim-ph">pH</Label>
                      <Input
                        id="sim-ph"
                        type="number"
                        step="0.1"
                        value={basePh}
                        onChange={(e) => setBasePh(Number(e.target.value))}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label htmlFor="sim-tds">TDS (ppm)</Label>
                      <Input
                        id="sim-tds"
                        type="number"
                        step="10"
                        value={baseTds}
                        onChange={(e) => setBaseTds(Number(e.target.value))}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <Label htmlFor="sim-temp">Suhu (°C)</Label>
                      <Input
                        id="sim-temp"
                        type="number"
                        step="0.5"
                        value={baseTemp}
                        onChange={(e) => setBaseTemp(Number(e.target.value))}
                        className="mt-1 h-8 font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="sim-fault">
                      Simulasi Sensor Terlepas (AT-05 / U-03)
                    </Label>
                    <Select
                      id="sim-fault"
                      value={faultSensor}
                      onChange={(e) =>
                        setFaultSensor(
                          e.target.value as
                            | "none"
                            | "ph"
                            | "tds"
                            | "temperature",
                        )
                      }
                      className="h-8 text-xs"
                    >
                      <option value="none">Semua sensor normal</option>
                      <option value="ph">Probe pH terlepas (fault / null)</option>
                      <option value="tds">Sensor TDS terlepas (fault / null)</option>
                      <option value="temperature">
                        Sensor Suhu DS18B20 terlepas (fault / null)
                      </option>
                    </Select>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-2 pt-1">
                    <span className="text-slate-700">
                      Kirim nilai di luar rentang pemantauan (AT-09)
                    </span>
                    <input
                      type="checkbox"
                      checked={outOfRangeMode}
                      onChange={(e) => setOutOfRangeMode(e.target.checked)}
                      className="h-4 w-4 accent-amber-600"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-2">
                    <span className="text-slate-700">
                      Simulasi jam ESP32 belum sinkron (waktu server)
                    </span>
                    <input
                      type="checkbox"
                      checked={useServerFallbackTime}
                      onChange={(e) =>
                        setUseServerFallbackTime(e.target.checked)
                      }
                      className="h-4 w-4 accent-sky-600"
                    />
                  </label>
                </div>

                {/* Quick test actions (U-03, U-04, local buttons) */}
                <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                  <p className="font-semibold text-slate-800">
                    Aksi Uji Penerimaan (U-03, U-04, Tombol Fisik)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyAction !== null}
                      onClick={() => handleManualTelemetry()}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Kirim 1 Paket
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyAction !== null}
                      onClick={handleDuplicateTest}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      10x Duplikat (U-03)
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyAction !== null}
                      onClick={() => handleManualTelemetry("S-SALAH-9999")}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Sesi ID Salah
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyAction !== null}
                      onClick={async () => {
                        setBusyAction("hb");
                        try {
                          await sendHeartbeat({
                            deviceId: currentSim.device._id,
                            reconcile: true,
                            keepActiveSession: true,
                          });
                          toast.success(
                            "Heartbeat & rekonsiliasi status terkirim.",
                          );
                        } catch (err) {
                          toast.error(extractErrorMessage(err));
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-emerald-600" />
                      Online &amp; Sinkron
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-rose-200 text-rose-700 hover:bg-rose-50"
                      disabled={busyAction !== null}
                      onClick={async () => {
                        setBusyAction("disc");
                        setAutoHeartbeat(false);
                        try {
                          await simulateDisconnect({
                            deviceId: currentSim.device._id,
                          });
                          toast.warning(
                            "Simulasi koneksi terputus aktif (Auto-Heartbeat dimatikan).",
                          );
                        } catch (err) {
                          toast.error(extractErrorMessage(err));
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                    >
                      <WifiOff className="h-3.5 w-3.5" />
                      Putus Koneksi (U-04)
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-amber-200 text-amber-800 hover:bg-amber-50"
                      disabled={
                        busyAction !== null || !currentSim.activeSession
                      }
                      onClick={async () => {
                        setBusyAction("local-stop");
                        try {
                          const res = await simulateLocalStop({
                            deviceId: currentSim.device._id,
                          });
                          if (res.stopped) {
                            toast.info(
                              `Tombol fisik STOP mengakhiri sesi ${res.sessionCode}.`,
                            );
                          }
                        } catch (err) {
                          toast.error(extractErrorMessage(err));
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                    >
                      <Square className="h-3.5 w-3.5" />
                      Tombol STOP Fisik
                    </Button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5">
          {autoHeartbeat ? (
            <Radio className="h-3.5 w-3.5 text-emerald-600 animate-pulse" />
          ) : (
            <PowerOff className="h-3.5 w-3.5 text-slate-400" />
          )}
          Engine simulator tetap berjalan saat panel ditutup
        </span>
        {!autoTelemetry && currentSim?.activeSession?.status === "active" && (
          <button
            type="button"
            onClick={() => setAutoTelemetry(true)}
            className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
          >
            <Play className="h-3 w-3" />
            Lanjut
          </button>
        )}
      </div>
    </div>
  );
}
