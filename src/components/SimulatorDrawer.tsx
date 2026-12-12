import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { FlaskConical, Radio, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import vials from "@/assets/sample-vials.webp";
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

  const [tab, setTab] = useState<"auto" | "tests">("auto");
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

  useEffect(() => {
    if (!currentSim?.activeSession) return;
    const sid = currentSim.activeSession._id;
    const known = nextSeqMapRef.current[sid] ?? 0;
    if (currentSim.lastSeq >= known) {
      nextSeqMapRef.current[sid] = currentSim.lastSeq;
    }
  }, [currentSim?.activeSession?._id, currentSim?.lastSeq]);

  // Auto-heartbeat loop
  useEffect(() => {
    if (!autoHeartbeat || !currentSim) return;
    const deviceId = currentSim.device._id;
    const runBeat = () => {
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

  // Auto-ACK pending commands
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
      const nextSeq =
        (nextSeqMapRef.current[sessionId] ?? currentSim.lastSeq) + 1;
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
        // Ignore transient errors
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
        `Data awal siap (${res.createdLocations} lokasi, ${res.createdDevice ? "1 perangkat virtual" : "perangkat sudah ada"}).`,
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
      toast.error("Mulai sesi aktif terlebih dahulu.");
      return;
    }

    setBusyAction(overrideCode ? "wrong" : "one");
    try {
      const sid = session?._id ?? "manual";
      const nextSeq = (nextSeqMapRef.current[sid] ?? currentSim.lastSeq) + 1;
      if (!overrideCode) nextSeqMapRef.current[sid] = nextSeq;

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
        toast.info(`Paket seq #${nextSeq} duplikat diabaikan.`);
      } else {
        toast.warning(`Paket ditolak (${res.reason ?? "SESSION_MISMATCH"}).`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleDuplicateTest = async () => {
    if (!currentSim?.activeSession) {
      toast.error("Mulai sesi aktif terlebih dahulu.");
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
        `10x seq #${res.seq}: ${res.inserted} tersimpan, ${res.duplicates} duplikat disaring.`,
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
      toast.success(`ACK "${result}" terkirim.`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setBusyAction(null);
    }
  };

  if (!open) return null;

  return (
    <aside className="sim-drawer" aria-label="Simulator perangkat ESP32">
      <div className="sim-drawer-head">
        <div className="flex items-center gap-2.5">
          <FlaskConical className="h-4 w-4 text-[#a0d4df]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-extrabold tracking-tight">
              Simulator ESP32
            </h2>
            <p className="text-[11px] text-[#c4dfe6]">
              Perangkat virtual internal
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup simulator"
          className="grid h-8 w-8 place-items-center rounded-full text-[#d4e9ee] transition-colors hover:bg-white/12 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="sim-drawer-body">
        {!simDevices || simDevices.length === 0 ? (
          <div className="sim-card page-empty">
            <img src={vials} alt="" />
            <strong>Belum ada perangkat simulasi</strong>
            <p>
              Buat perangkat virtual dan 3 lokasi contoh untuk mencoba alur
              platform tanpa hardware.
            </p>
            <Button
              size="sm"
              onClick={handleSeedDemo}
              disabled={busyAction === "seed"}
              className="mt-2"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {busyAction === "seed" ? "Menyiapkan…" : "Siapkan Data Awal"}
            </Button>
          </div>
        ) : (
          <>
            {/* Active simulated device summary */}
            <div className="sim-card">
              {simDevices.length > 1 && (
                <Select
                  aria-label="Pilih perangkat simulasi"
                  value={currentSim?.device._id ?? ""}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                >
                  {simDevices.map((item) => (
                    <option key={item.device._id} value={item.device._id}>
                      {item.device.deviceCode} — {item.device.label}
                    </option>
                  ))}
                </Select>
              )}

              {currentSim && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-sm font-semibold text-[#17394c]">
                      {currentSim.device.deviceCode}
                    </p>
                    <p className="text-[11px] text-[#526b79]">
                      {formatRelativeTime(currentSim.device.lastSeenAt)}
                    </p>
                  </div>
                  <OnlineBadge online={currentSim.device.isOnline} />
                </div>
              )}

              {currentSim?.activeSession && (
                <div className="flex items-center justify-between gap-2 border-t border-dashed border-[#d7e2e7] pt-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[11px] font-semibold text-[#17394c]">
                      {currentSim.activeSession.sessionCode}
                    </p>
                    <p className="truncate text-[11px] text-[#526b79]">
                      {currentSim.activeSession.locationSnapshot.name} · Seq #
                      {currentSim.lastSeq}
                    </p>
                  </div>
                  <SessionStatusBadge
                    status={currentSim.activeSession.status}
                    finishAckDelayed={currentSim.activeSession.finishAckDelayed}
                  />
                </div>
              )}
            </div>

            {/* Pending commands (manual ACK when auto-ack off) */}
            {currentSim && currentSim.pendingCommands.length > 0 && (
              <div className="rounded-2xl bg-[#f7ecd9] p-3.5 space-y-2.5">
                <p className="text-xs font-extrabold text-[#674921]">
                  Menunggu ACK ({currentSim.pendingCommands.length})
                </p>
                {currentSim.pendingCommands.map((cmd) => (
                  <div
                    key={cmd._id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white/85 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#17394c]">
                        {cmd.action}
                      </span>
                      <CommandStatusBadge status={cmd.deliveryStatus} />
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        disabled={busyAction === `ack-${cmd.commandId}`}
                        onClick={() =>
                          handleManualAck(
                            currentSim.device._id,
                            cmd.commandId,
                            cmd.action === "START" ? "accepted" : "completed",
                          )
                        }
                      >
                        Terima
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-[11px] text-[#7c3c33] hover:bg-[#fae4dc]"
                        disabled={busyAction === `ack-${cmd.commandId}`}
                        onClick={() =>
                          handleManualAck(
                            currentSim.device._id,
                            cmd.commandId,
                            "failed",
                          )
                        }
                      >
                        Tolak
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pill switcher matching dashboard */}
            <div
              className="pill-switch grid grid-cols-2"
              role="group"
              aria-label="Mode panel simulator"
            >
              <button
                type="button"
                aria-pressed={tab === "auto"}
                onClick={() => setTab("auto")}
              >
                Otomasi
              </button>
              <button
                type="button"
                aria-pressed={tab === "tests"}
                onClick={() => setTab("tests")}
              >
                Uji Skenario
              </button>
            </div>

            {currentSim && tab === "auto" && (
              <div className="sim-card">
                <div className="space-y-3">
                  <label className="flex cursor-pointer items-center justify-between font-semibold text-[#17394c]">
                    <span>Auto-Heartbeat (10 dtk)</span>
                    <input
                      type="checkbox"
                      checked={autoHeartbeat}
                      onChange={(e) => setAutoHeartbeat(e.target.checked)}
                      className="h-4 w-4 accent-[#284c60]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between font-semibold text-[#17394c]">
                    <span>Auto-ACK Perintah</span>
                    <input
                      type="checkbox"
                      checked={autoAck}
                      onChange={(e) => setAutoAck(e.target.checked)}
                      className="h-4 w-4 accent-[#284c60]"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between font-semibold text-[#17394c]">
                    <span>Auto-Kirim Data Live</span>
                    <input
                      type="checkbox"
                      checked={autoTelemetry}
                      onChange={(e) => setAutoTelemetry(e.target.checked)}
                      className="h-4 w-4 accent-[#284c60]"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between border-t border-dashed border-[#d7e2e7] pt-3">
                  <span className="font-semibold text-[#526b79]">
                    Interval paket
                  </span>
                  <div className="pill-switch pill-switch-light">
                    {[2, 3, 5].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={intervalSec === sec}
                        onClick={() => setIntervalSec(sec)}
                        className="!px-2.5 !py-1 !text-[11px]"
                      >
                        {sec}d
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-dashed border-[#d7e2e7] pt-3">
                  <p className="font-bold text-[#17394c]">Nilai Dasar Sensor</p>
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
                      <Label htmlFor="sim-tds">TDS</Label>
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
                      <Label htmlFor="sim-temp">Suhu</Label>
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
                </div>
              </div>
            )}

            {currentSim && tab === "tests" && (
              <>
                <div className="sim-card">
                  <div className="space-y-1.5">
                    <Label htmlFor="sim-fault">
                      Simulasi Sensor Lepas (AT-05)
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
                      <option value="none">Semua normal</option>
                      <option value="ph">pH terlepas (fault)</option>
                      <option value="tds">TDS terlepas (fault)</option>
                      <option value="temperature">Suhu terlepas (fault)</option>
                    </Select>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between font-semibold text-[#17394c]">
                    <span>Simulasikan pH basa tinggi (~9,3)</span>
                    <input
                      type="checkbox"
                      checked={outOfRangeMode}
                      onChange={(e) => setOutOfRangeMode(e.target.checked)}
                      className="h-4 w-4 accent-[#284c60]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between font-semibold text-[#17394c]">
                    <span>Jam ESP32 belum sinkron</span>
                    <input
                      type="checkbox"
                      checked={useServerFallbackTime}
                      onChange={(e) =>
                        setUseServerFallbackTime(e.target.checked)
                      }
                      className="h-4 w-4 accent-[#284c60]"
                    />
                  </label>
                </div>

                <div className="sim-card">
                  <p className="font-bold text-[#17394c]">Aksi Uji Langsung</p>
                  <div className="flex flex-col gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start rounded-xl"
                      disabled={busyAction !== null}
                      onClick={() => handleManualTelemetry()}
                    >
                      Kirim 1 Paket Telemetri
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start rounded-xl"
                      disabled={busyAction !== null}
                      onClick={handleDuplicateTest}
                    >
                      Kirim 10x Duplikat Seq (U-03)
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start rounded-xl"
                      disabled={busyAction !== null}
                      onClick={() => handleManualTelemetry("S-SALAH-9999")}
                    >
                      Kirim ID Sesi Salah (U-03)
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start rounded-xl"
                      disabled={busyAction !== null}
                      onClick={async () => {
                        setBusyAction("hb");
                        try {
                          await sendHeartbeat({
                            deviceId: currentSim.device._id,
                            reconcile: true,
                            keepActiveSession: true,
                          });
                          toast.success("Perangkat online & sinkron.");
                        } catch (err) {
                          toast.error(extractErrorMessage(err));
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                    >
                      Sambungkan &amp; Sinkronkan Ulang
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start rounded-xl border-[#ebd0c7] text-[#7c3c33] hover:bg-[#fae4dc]"
                      disabled={busyAction !== null}
                      onClick={async () => {
                        setBusyAction("disc");
                        setAutoHeartbeat(false);
                        try {
                          await simulateDisconnect({
                            deviceId: currentSim.device._id,
                          });
                          toast.warning("Simulasi koneksi terputus (U-04).");
                        } catch (err) {
                          toast.error(extractErrorMessage(err));
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                    >
                      Putus Koneksi (U-04)
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="justify-start rounded-xl"
                      disabled={
                        busyAction !== null || !currentSim.activeSession
                      }
                      onClick={async () => {
                        setBusyAction("stop");
                        try {
                          const res = await simulateLocalStop({
                            deviceId: currentSim.device._id,
                          });
                          if (res.stopped) {
                            toast.info(
                              `Tombol STOP fisik mengakhiri ${res.sessionCode}.`,
                            );
                          }
                        } catch (err) {
                          toast.error(extractErrorMessage(err));
                        } finally {
                          setBusyAction(null);
                        }
                      }}
                    >
                      Tekan Tombol STOP Fisik
                    </Button>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <div className="sim-drawer-foot">
        <Radio
          className={`h-3.5 w-3.5 ${autoHeartbeat ? "text-[#3c9bbd]" : "text-[#9cb1bc]"}`}
          aria-hidden="true"
        />
        Semua data simulator otomatis berlabel Simulasi
      </div>
    </aside>
  );
}
