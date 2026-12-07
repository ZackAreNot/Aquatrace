import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { Plus, RefreshCw, Sliders } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import meter from "@/assets/meter.webp";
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
  OnlineBadge,
  SensorHealthBadge,
  SessionStatusBadge,
  SimulationBadge,
} from "@/components/ui/status-badges";
import {
  extractErrorMessage,
  formatRelativeTime,
  formatWibDate,
  formatWibTime,
} from "@/lib/utils";

export function DevicesPage() {
  const user = useQuery(api.users.getCurrentUser);
  const devices = useQuery(api.devices.list);
  const registerDevice = useMutation(api.devices.register);
  const updateCalibration = useMutation(api.devices.updateCalibration);
  const requestSync = useMutation(api.devices.requestSync);

  const [regOpen, setRegOpen] = useState(false);
  const [deviceCode, setDeviceCode] = useState("AQ-ESP32-01");
  const [label, setLabel] = useState("Unit Portabel Lab #1");
  const [isSimulated, setIsSimulated] = useState(false);
  const [firmwareVersion, setFirmwareVersion] = useState("fw-1.0.0");
  const [actuatorType, setActuatorType] = useState("drain_servo");
  const [submitting, setSubmitting] = useState(false);

  const [calDevice, setCalDevice] = useState<{
    id: Id<"devices">;
    code: string;
  } | null>(null);
  const [calSensor, setCalSensor] = useState<"ph" | "tds" | "temperature">(
    "ph",
  );
  const [calReference, setCalReference] = useState("");
  const [calDeviation, setCalDeviation] = useState("");
  const [calNotes, setCalNotes] = useState("");

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await registerDevice({
        deviceCode,
        label,
        isSimulated,
        firmwareVersion: firmwareVersion || undefined,
        actuatorType,
      });
      toast.success(`Perangkat ${deviceCode.toUpperCase()} terdaftar.`);
      setRegOpen(false);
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
    try {
      await requestSync({ deviceId });
      toast.info("Perintah sinkronisasi dikirim ke perangkat.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-toolbar">
        <p className="text-xs font-medium text-[#526b79]">
          Status koneksi MQTT, kesehatan probe pH/TDS/suhu, dan catatan
          kalibrasi terakhir.
        </p>
        {user?.canOperate && (
          <Button size="sm" onClick={() => setRegOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Tambah perangkat
          </Button>
        )}
      </div>

      <div className="page-panel-flush">
        {devices === undefined ? (
          <div className="h-44 animate-pulse bg-[#f4f8f9]" />
        ) : devices.length === 0 ? (
          <div className="page-empty">
            <img src={meter} alt="" />
            <strong>Belum ada perangkat terdaftar</strong>
            <p>
              Daftarkan ESP32 fisik atau aktifkan perangkat simulasi untuk mulai
              mengukur.
            </p>
          </div>
        ) : (
          <div className="dashed-list">
            {devices.map((d) => (
              <div key={d._id} className="space-y-3.5 px-6 py-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#17394c]">
                        {d.deviceCode}
                      </span>
                      <OnlineBadge online={d.isOnline} />
                      <SimulationBadge isSimulated={d.isSimulated} />
                    </div>
                    <p className="text-xs text-[#526b79]">
                      {d.label} · Firmware {d.firmwareVersion ?? "—"} ·{" "}
                      {formatRelativeTime(d.lastSeenAt)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {d.needsSync && user?.canOperate && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleSync(d._id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sinkronkan
                      </Button>
                    )}
                    {user?.canOperate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setCalDevice({ id: d._id, code: d.deviceCode });
                          setCalSensor("ph");
                          setCalReference("");
                          setCalDeviation("");
                          setCalNotes("");
                        }}
                      >
                        <Sliders className="h-3.5 w-3.5" />
                        Kalibrasi
                      </Button>
                    )}
                  </div>
                </div>

                {/* Inline sensor & calibration pills */}
                <div className="flex flex-wrap gap-2 text-xs">
                  {(
                    [
                      { key: "ph", label: "pH" },
                      { key: "tds", label: "TDS" },
                      { key: "temperature", label: "Suhu" },
                    ] as const
                  ).map((s) => {
                    const cal = d.calibrations[s.key];
                    return (
                      <div
                        key={s.key}
                        className="inline-flex flex-wrap items-center gap-2 rounded-full bg-[#f1f7f9] px-3 py-1.5"
                      >
                        <span className="font-extrabold text-[#17394c]">
                          {s.label}
                        </span>
                        <SensorHealthBadge health={d.sensorStatus[s.key]} />
                        <span className="text-[11px] text-[#526b79]">
                          {cal
                            ? `· ${formatWibDate(cal.calibratedAt)} (${cal.deviationNote})`
                            : "· Belum dikalibrasi"}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {d.rawDiagnostics && (
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <span className="font-medium text-slate-500">
                      Diagnostik mentah · {formatWibTime(d.rawDiagnostics.receivedAt)}
                    </span>
                    <span>
                      pH probe:{" "}
                      <span className="font-medium">
                        {d.rawDiagnostics.phMv != null
                          ? `${Math.round(d.rawDiagnostics.phMv)} mV`
                          : "—"}
                      </span>
                      {d.rawDiagnostics.computedPh != null && (
                        <span className="text-slate-400">
                          {" "}
                          (pH {d.rawDiagnostics.computedPh.toFixed(2)})
                        </span>
                      )}
                    </span>
                    <span>
                      TDS probe:{" "}
                      <span className="font-medium">
                        {d.rawDiagnostics.tdsMv != null
                          ? `${Math.round(d.rawDiagnostics.tdsMv)} mV`
                          : "—"}
                      </span>
                      {d.rawDiagnostics.computedTdsPpm != null && (
                        <span className="text-slate-400">
                          {" "}
                          ({Math.round(d.rawDiagnostics.computedTdsPpm)} ppm)
                        </span>
                      )}
                    </span>
                    <span>
                      Suhu:{" "}
                      <span className="font-medium">
                        {d.rawDiagnostics.temperatureC != null
                          ? `${d.rawDiagnostics.temperatureC.toFixed(2)} °C`
                          : "—"}
                      </span>
                    </span>
                  </div>
                )}

                {d.activeSession && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                    <SessionStatusBadge
                      status={d.activeSession.status}
                      finishAckDelayed={d.activeSession.finishAckDelayed}
                    />
                    <span className="text-[#526b79]">
                      Dipakai di{" "}
                      <strong className="text-[#17394c]">
                        {d.activeSession.locationName}
                      </strong>{" "}
                      ({d.activeSession.sessionCode})
                    </span>
                    <Link
                      to={`/sampling?session=${d.activeSession._id}`}
                      className="font-extrabold text-[#226381] hover:underline"
                    >
                      Buka →
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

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
                {submitting ? "Menyimpan…" : "Simpan"}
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
            <DialogTitle>Kalibrasi — {calDevice?.code}</DialogTitle>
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
                onChange={(e) =>
                  setCalSensor(e.target.value as "ph" | "tds" | "temperature")
                }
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
                {submitting ? "Menyimpan…" : "Simpan"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
