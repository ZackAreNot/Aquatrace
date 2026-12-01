import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  Archive,
  ArchiveRestore,
  Edit3,
  Plus,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SimulationBadge } from "@/components/ui/status-badges";
import {
  extractErrorMessage,
  formatNumber,
  formatWibDateTime,
} from "@/lib/utils";

function makePinIcon(color: string) {
  return L.divIcon({
    className: "aquatrace-pin",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="${color}" stroke="#ffffff" stroke-width="1.8">
        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
        <circle cx="12" cy="9" r="2.7" fill="#ffffff" stroke="none"/>
      </svg>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 26],
    popupAnchor: [0, -24],
  });
}

function MapClickHandler({
  enabled,
  onPick,
}: {
  enabled: boolean;
  onPick: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (!enabled) return;
      onPick(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      );
    },
  });
  return null;
}

interface LocationFormState {
  editingId: Id<"locations"> | null;
  name: string;
  latitude: string;
  longitude: string;
  description: string;
  phMin: string;
  phMax: string;
  tdsMin: string;
  tdsMax: string;
  tempMin: string;
  tempMax: string;
}

const EMPTY_FORM: LocationFormState = {
  editingId: null,
  name: "",
  latitude: "-7.282356",
  longitude: "112.794925",
  description: "",
  phMin: "6.5",
  phMax: "8.5",
  tdsMin: "",
  tdsMax: "500",
  tempMin: "",
  tempMax: "",
};

function parseOptionalNumber(val: string): number | undefined {
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

export function LocationsPage() {
  const user = useQuery(api.users.getCurrentUser);
  const [includeArchived, setIncludeArchived] = useState(false);
  const locations = useQuery(api.locations.list, { includeArchived });
  const createLocation = useMutation(api.locations.create);
  const updateLocation = useMutation(api.locations.update);
  const setArchived = useMutation(api.locations.setArchived);

  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [tileErrorCount, setTileErrorCount] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<LocationFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const mapCenter = useMemo<[number, number]>(() => {
    if (locations && locations.length > 0) {
      return [locations[0].latitude, locations[0].longitude];
    }
    return [-7.282356, 112.794925];
  }, [locations]);

  const openCreateModal = (lat?: number, lng?: number) => {
    setForm({
      ...EMPTY_FORM,
      latitude: lat !== undefined ? String(lat) : EMPTY_FORM.latitude,
      longitude: lng !== undefined ? String(lng) : EMPTY_FORM.longitude,
    });
    setDialogOpen(true);
  };

  const openEditModal = (loc: NonNullable<typeof locations>[number]) => {
    setForm({
      editingId: loc._id,
      name: loc.name,
      latitude: String(loc.latitude),
      longitude: String(loc.longitude),
      description: loc.description ?? "",
      phMin:
        loc.monitoringRanges?.phMin !== undefined
          ? String(loc.monitoringRanges.phMin)
          : "",
      phMax:
        loc.monitoringRanges?.phMax !== undefined
          ? String(loc.monitoringRanges.phMax)
          : "",
      tdsMin:
        loc.monitoringRanges?.tdsMin !== undefined
          ? String(loc.monitoringRanges.tdsMin)
          : "",
      tdsMax:
        loc.monitoringRanges?.tdsMax !== undefined
          ? String(loc.monitoringRanges.tdsMax)
          : "",
      tempMin:
        loc.monitoringRanges?.tempMin !== undefined
          ? String(loc.monitoringRanges.tempMin)
          : "",
      tempMax:
        loc.monitoringRanges?.tempMax !== undefined
          ? String(loc.monitoringRanges.tempMax)
          : "",
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      toast.error("Koordinat harus berupa angka yang valid.");
      return;
    }

    const ranges = {
      phMin: parseOptionalNumber(form.phMin),
      phMax: parseOptionalNumber(form.phMax),
      tdsMin: parseOptionalNumber(form.tdsMin),
      tdsMax: parseOptionalNumber(form.tdsMax),
      tempMin: parseOptionalNumber(form.tempMin),
      tempMax: parseOptionalNumber(form.tempMax),
    };
    const hasAnyRange = Object.values(ranges).some((v) => v !== undefined);

    setSaving(true);
    try {
      if (form.editingId) {
        await updateLocation({
          locationId: form.editingId,
          name: form.name,
          latitude: lat,
          longitude: lng,
          description: form.description || undefined,
          monitoringRanges: hasAnyRange ? ranges : undefined,
        });
        toast.success("Lokasi diperbarui.");
      } else {
        await createLocation({
          name: form.name,
          latitude: lat,
          longitude: lng,
          description: form.description || undefined,
          monitoringRanges: hasAnyRange ? ranges : undefined,
        });
        toast.success("Lokasi baru ditambahkan.");
      }
      setDialogOpen(false);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (
    locationId: Id<"locations">,
    nextArchived: boolean,
  ) => {
    try {
      await setArchived({ locationId, archived: nextArchived });
      toast.success(
        nextArchived
          ? "Lokasi diarsipkan (riwayat tetap bisa dibuka)."
          : "Lokasi dipulihkan.",
      );
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      {/* Minimal toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("map")}
              className={`rounded-md px-3.5 py-1.5 font-medium transition-colors cursor-pointer ${
                viewMode === "map"
                  ? "bg-white text-blue-700 shadow-2xs"
                  : "text-slate-600"
              }`}
            >
              Peta
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`rounded-md px-3.5 py-1.5 font-medium transition-colors cursor-pointer ${
                viewMode === "list"
                  ? "bg-white text-blue-700 shadow-2xs"
                  : "text-slate-600"
              }`}
            >
              Daftar ({locations?.length ?? 0})
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-500">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="accent-blue-600"
            />
            Arsip
          </label>
        </div>

        {user?.canOperate && (
          <Button size="sm" onClick={() => openCreateModal()}>
            <Plus className="h-4 w-4" />
            Lokasi
          </Button>
        )}
      </div>

      {/* Tile error fallback banner */}
      {tileErrorCount >= 3 && viewMode === "map" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-4 w-4" />
            Peta gagal memuat sebagian ubin. Gunakan tampilan daftar sebagai
            alternatif.
          </span>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className="font-medium text-blue-700 hover:underline cursor-pointer"
          >
            Buka Daftar
          </button>
        </div>
      )}

      {viewMode === "map" ? (
        <div className="space-y-2">
          <div className="h-[520px] w-full overflow-hidden rounded-2xl border border-slate-200/75 bg-white">
            <MapContainer
              center={mapCenter}
              zoom={15}
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                eventHandlers={{
                  tileerror: () => setTileErrorCount((c) => c + 1),
                }}
              />
              <MapClickHandler
                enabled={Boolean(user?.canOperate)}
                onPick={(lat, lng) => openCreateModal(lat, lng)}
              />

              {locations?.map((loc) => {
                const pinColor = loc.archived
                  ? "#94a3b8"
                  : loc.activeSessionId
                    ? "#059669"
                    : "#2563eb";

                return (
                  <Marker
                    key={loc._id}
                    position={[loc.latitude, loc.longitude]}
                    icon={makePinIcon(pinColor)}
                  >
                    <Popup>
                      <div className="min-w-[200px] space-y-2 text-xs">
                        <p className="text-sm font-semibold text-slate-900">
                          {loc.name}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                        </p>
                        {loc.latestCompletedSession?.summary?.hasValidData ? (
                          <div className="border-t border-slate-100 pt-2 space-y-0.5">
                            <p className="font-mono text-slate-800">
                              pH{" "}
                              {formatNumber(
                                loc.latestCompletedSession.summary.ph
                                  .finalValue,
                                2,
                              )}{" "}
                              ·{" "}
                              {formatNumber(
                                loc.latestCompletedSession.summary.tds
                                  .finalValue,
                                0,
                              )}{" "}
                              ppm ·{" "}
                              {formatNumber(
                                loc.latestCompletedSession.summary.temperature
                                  .finalValue,
                                1,
                              )}{" "}
                              °C
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {formatWibDateTime(
                                loc.latestCompletedSession.endedAt ??
                                  loc.latestCompletedSession.startedAt,
                              )}
                              {loc.latestCompletedSession.isSimulated
                                ? " · Simulasi"
                                : ""}
                            </p>
                          </div>
                        ) : (
                          <p className="text-slate-400">Belum ada hasil sesi.</p>
                        )}
                        <div className="flex items-center gap-3 pt-1">
                          <Link
                            to={`/history?locationId=${loc._id}`}
                            className="font-medium text-blue-600 hover:underline"
                          >
                            Riwayat ({loc.sessionCount})
                          </Link>
                          {user?.canOperate && !loc.archived && (
                            <Link
                              to={`/sampling?locationId=${loc._id}`}
                              className="font-medium text-slate-700 hover:underline"
                            >
                              Ukur →
                            </Link>
                          )}
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
          {user?.canOperate && (
            <p className="text-xs text-slate-400">
              Tips: klik titik mana saja di peta untuk menambah lokasi baru.
            </p>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/75 bg-white">
          {locations === undefined ? (
            <div className="h-32 animate-pulse bg-slate-50" />
          ) : locations.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Belum ada titik lokasi.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {locations.map((loc) => (
                <div
                  key={loc._id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/history?locationId=${loc._id}`}
                        className="text-sm font-semibold text-slate-900 hover:text-blue-600"
                      >
                        {loc.name}
                      </Link>
                      {loc.archived && <Badge variant="neutral">Arsip</Badge>}
                      {loc.activeSessionId && (
                        <Badge variant="default">Aktif</Badge>
                      )}
                      {loc.latestCompletedSession?.isSimulated && (
                        <SimulationBadge isSimulated />
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-slate-400">
                      {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)} ·{" "}
                      {loc.sessionCount} sesi
                      {loc.latestCompletedSession?.summary?.hasValidData && (
                        <span className="ml-2 text-slate-600">
                          · Terakhir: pH{" "}
                          {formatNumber(
                            loc.latestCompletedSession.summary.ph.finalValue,
                            2,
                          )}
                          ,{" "}
                          {formatNumber(
                            loc.latestCompletedSession.summary.tds.finalValue,
                            0,
                          )}{" "}
                          ppm,{" "}
                          {formatNumber(
                            loc.latestCompletedSession.summary.temperature
                              .finalValue,
                            1,
                          )}{" "}
                          °C
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <Link
                      to={`/history?locationId=${loc._id}`}
                      className="font-medium text-blue-600 hover:underline"
                    >
                      Riwayat
                    </Link>
                    {user?.canOperate && !loc.archived && (
                      <Link
                        to={`/sampling?locationId=${loc._id}`}
                        className="font-medium text-slate-700 hover:text-blue-600"
                      >
                        Ukur
                      </Link>
                    )}
                    {user?.canOperate && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(loc)}
                          title="Ubah lokasi"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleArchive(loc._id, !loc.archived)
                          }
                          title={loc.archived ? "Pulihkan" : "Arsipkan"}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                        >
                          {loc.archived ? (
                            <ArchiveRestore className="h-3.5 w-3.5" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Location Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {form.editingId ? "Ubah Lokasi" : "Tambah Lokasi"}
            </DialogTitle>
            <DialogDescription>
              Perubahan titik tidak mengubah snapshot lokasi pada sesi lama.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="loc-name">Nama Lokasi</Label>
              <Input
                id="loc-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Danau Kampus"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="loc-lat">Latitude</Label>
                <Input
                  id="loc-lat"
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={(e) =>
                    setForm({ ...form, latitude: e.target.value })
                  }
                  className="font-mono"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="loc-lng">Longitude</Label>
                <Input
                  id="loc-lng"
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={(e) =>
                    setForm({ ...form, longitude: e.target.value })
                  }
                  className="font-mono"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-desc">Keterangan (opsional)</Label>
              <Textarea
                id="loc-desc"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Catatan singkat titik pengambilan air..."
              />
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <p className="text-xs font-medium text-slate-700">
                Rentang Pemantauan Opsional (AT-09)
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div>
                  <Label htmlFor="ph-min">pH Min</Label>
                  <Input
                    id="ph-min"
                    type="number"
                    step="0.1"
                    value={form.phMin}
                    onChange={(e) =>
                      setForm({ ...form, phMin: e.target.value })
                    }
                    className="mt-1 h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor="ph-max">pH Maks</Label>
                  <Input
                    id="ph-max"
                    type="number"
                    step="0.1"
                    value={form.phMax}
                    onChange={(e) =>
                      setForm({ ...form, phMax: e.target.value })
                    }
                    className="mt-1 h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor="tds-min">TDS Min</Label>
                  <Input
                    id="tds-min"
                    type="number"
                    step="1"
                    value={form.tdsMin}
                    onChange={(e) =>
                      setForm({ ...form, tdsMin: e.target.value })
                    }
                    className="mt-1 h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor="tds-max">TDS Maks</Label>
                  <Input
                    id="tds-max"
                    type="number"
                    step="1"
                    value={form.tdsMax}
                    onChange={(e) =>
                      setForm({ ...form, tdsMax: e.target.value })
                    }
                    className="mt-1 h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor="temp-min">Suhu Min</Label>
                  <Input
                    id="temp-min"
                    type="number"
                    step="0.5"
                    value={form.tempMin}
                    onChange={(e) =>
                      setForm({ ...form, tempMin: e.target.value })
                    }
                    className="mt-1 h-8 font-mono text-xs"
                  />
                </div>
                <div>
                  <Label htmlFor="temp-max">Suhu Maks</Label>
                  <Input
                    id="temp-max"
                    type="number"
                    step="0.5"
                    value={form.tempMax}
                    onChange={(e) =>
                      setForm({ ...form, tempMax: e.target.value })
                    }
                    className="mt-1 h-8 font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
