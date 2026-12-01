import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  Activity,
  AlertTriangle,
  Cpu,
  Plus,
  RefreshCw,
  Sliders,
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
  formatWibDateTime,
} from "@/lib/utils";

const ACTUATOR_NAME: Record<string, string> = {
  drain_servo: "Servo Saluran Buang (Buang Sampel)",
  sample_diverter: "Pengarah Sampel Otomatis",
};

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
      toast.success(
        `Catatan kalibrasi sensor ${calSensor.toUpperCase()} tersimpan.`,
      );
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
      const res = await requestSync({ deviceId });
      toast.info(`Perintah sinkronisasi (${res.commandId}) dikirim ke perangkat.`);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          Pantau identitas perangkat unik, status sensor, sesi aktif, dan catatan
          kalibrasi terakhir sebelum pengukuran (AT-03, AT-09).
        </p>
        {user?.canOperate && (
          <Button size="sm" onClick={() => setRegOpen(true)}>
            <Plus className="h-4 w-4" />
            Daftarkan Perangkat
          </Button>
        )}
      </div>

      {devices === undefined ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-60 animate-pulse rounded-xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : devices.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <Cpu className="mx-auto mb-3 h-8 w-8 text-slate-400" />
            <p className="text-sm font-semibold text-slate-800">
              Belum ada perangkat terdaftar
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Daftarkan ESP32 fisik atau buat perangkat simulasi untuk mulai
              menguji alur sampling.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {devices.map((d) => (
            <Card key={d._id} className="flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="font-mono text-base">
                        {d.deviceCode}
                      </CardTitle>
                      <OnlineBadge online={d.isOnline} />
                      <SimulationBadge isSimulated={d.isSimulated} />
                    </div>
                    <CardDescription className="mt-1">
                      {d.label} · Firmware: {d.firmwareVersion ?? "—"}
                    </CardDescription>
                  </div>
                  <span className="text-right font-mono text-[11px] text-slate-500">
                    {formatRelativeTime(d.lastSeenAt)}
                  </span>
                </div>
              </CardHeader>

              <CardContent className="flex-1 space-y-4">
                {d.needsSync && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      Perlu sinkronisasi status setelah putus koneksi
                    </span>
                    {user?.canOperate && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 border-rose-300 bg-white text-rose-800"
                        onClick={() => handleSync(d._id)}
                      >
                        <RefreshCw className="h-3 w-3" />
                        Kirim SYNC
                      </Button>
                    )}
                  </div>
                )}

                {/* Active session indicator */}
                {d.activeSession ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/60 px-3 py-2.5 text-xs">
                    <div>
                      <p className="font-semibold text-teal-950">
                        Sedang dipakai · {d.activeSession.locationName}
                      </p>
                      <p className="font-mono text-[11px] text-teal-800">
                        {d.activeSession.sessionCode} ·{" "}
                        {d.activeSession.operatorName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <SessionStatusBadge
                        status={d.activeSession.status}
                        finishAckDelayed={d.activeSession.finishAckDelayed}
                      />
                      <Link
                        to={`/sampling?session=${d.activeSession._id}`}
                        className="font-semibold text-teal-800 hover:underline"
                      >
                        Buka →
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
                    <span>Status penggunaan: Siaga (siap dipilih)</span>
                    {user?.canOperate && d.isOnline && !d.needsSync && (
                      <Link
                        to={`/sampling?deviceId=${d._id}`}
                        className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        Mulai Sesi
                      </Link>
                    )}
                  </div>
                )}

                {/* Sensor status & calibrations */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      { key: "ph", title: "Probe pH", sub: "E-201-C / PH-4502C" },
                      { key: "tds", title: "Sensor TDS", sub: "TDS Meter V1.0" },
                      {
                        key: "temperature",
                        title: "Suhu Air",
                        sub: "DS18B20 Waterproof",
                      },
                    ] as const
                  ).map((s) => {
                    const cal = d.calibrations[s.key];
                    return (
                      <div
                        key={s.key}
                        className="rounded-lg border border-slate-200/90 bg-white p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-slate-900">
                            {s.title}
                          </span>
                          <SensorHealthBadge health={d.sensorStatus[s.key]} />
                        </div>
                        <p className="text-[10px] text-slate-400">{s.sub}</p>
                        {cal ? (
                          <div className="border-t border-slate-100 pt-1.5 text-[11px] text-slate-600 space-y-0.5">
                            <p className="font-medium text-slate-800">
                              {cal.reference}
                            </p>
                            <p>Selisih: {cal.deviationNote}</p>
                            <p className="text-[10px] text-slate-400">
                              {formatWibDateTime(cal.calibratedAt)}
                            </p>
                          </div>
                        ) : (
                          <p className="border-t border-slate-100 pt-1.5 text-[11px] text-amber-700">
                            Belum ada catatan kalibrasi
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Actuator info & calibration button */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5 text-slate-400" />
                    Aktuator:{" "}
                    <strong className="text-slate-800">
                      {ACTUATOR_NAME[d.actuatorType] ?? d.actuatorType}
                    </strong>
                  </span>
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
                      Catat Kalibrasi
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Register device dialog */}
      <Dialog open={regOpen} onOpenChange={setRegOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Daftarkan Perangkat Baru</DialogTitle>
            <DialogDescription>
              Setiap perangkat memiliki ID unik agar data dari perangkat kedua
              dan seterusnya tetap terpisah (PRD §2).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dev-code">ID Unik Perangkat *</Label>
              <Input
                id="dev-code"
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value)}
                placeholder="AQ-ESP32-01"
                className="font-mono uppercase"
                required
              />
              <p className="text-[11px] text-slate-500">
                Cocokkan dengan topik MQTT{" "}
                <code>aquatrace/{deviceCode.toUpperCase() || "{deviceId}"}/...</code>
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dev-label">Label Perangkat *</Label>
              <Input
                id="dev-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Unit Portabel Lab #1"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dev-fw">Versi Firmware</Label>
                <Input
                  id="dev-fw"
                  value={firmwareVersion}
                  onChange={(e) => setFirmwareVersion(e.target.value)}
                  placeholder="fw-1.0.0"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dev-act">Mekanisme Aktuator</Label>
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
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-violet-200 bg-violet-50/70 p-3 text-xs text-violet-900">
              <input
                type="checkbox"
                checked={isSimulated}
                onChange={(e) => setIsSimulated(e.target.checked)}
                className="h-4 w-4 accent-violet-700"
              />
              <span>
                <strong>Perangkat Simulasi</strong> — Dapat dikendalikan lewat
                panel Simulator Internal dan seluruh datanya diberi label
                Simulasi.
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRegOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Mendaftarkan..." : "Daftarkan"}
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
            <DialogTitle>
              Catat Kalibrasi — {calDevice?.code}
            </DialogTitle>
            <DialogDescription>
              Simpan tanggal kalibrasi, acuan uji (buffer pH / standar TDS /
              termometer pembanding), serta selisih pembacaan (AT-09, §9).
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
                <option value="ph">Probe pH (E-201-C / PH-4502C)</option>
                <option value="tds">TDS Meter V1.0</option>
                <option value="temperature">Suhu Air (DS18B20)</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-ref">Acuan Uji / Larutan Buffer *</Label>
              <Input
                id="cal-ref"
                value={calReference}
                onChange={(e) => setCalReference(e.target.value)}
                placeholder={
                  calSensor === "ph"
                    ? "Buffer pH 4.01 & 6.86"
                    : calSensor === "tds"
                      ? "Larutan standar NaCl 342 ppm"
                      : "Termometer lab digital"
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-dev">Selisih Hasil terhadap Pembanding *</Label>
              <Input
                id="cal-dev"
                value={calDeviation}
                onChange={(e) => setCalDeviation(e.target.value)}
                placeholder={
                  calSensor === "ph"
                    ? "+0.04 pH"
                    : calSensor === "tds"
                      ? "-6 ppm"
                      : "+0.1 °C"
                }
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cal-notes">Catatan Tambahan</Label>
              <Textarea
                id="cal-notes"
                value={calNotes}
                onChange={(e) => setCalNotes(e.target.value)}
                placeholder="Misal: Probe dibilas akuades, pembacaan stabil setelah 45 detik."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCalDevice(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Menyimpan..." : "Simpan Kalibrasi"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
