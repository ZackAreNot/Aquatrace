import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "convex/react";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { Archive, ArchiveRestore, Edit3, Plus, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import fieldMap from "@/assets/field-map.webp";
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

function makePinIcon(color: string, active = false) {
  return L.divIcon({
    className: "aquatrace-pin",
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;filter:drop-shadow(0 4px 8px rgba(10,28,39,0.52));">
      ${active ? `<span style="position:absolute;inset:2px;border-radius:9999px;background:${color};opacity:0.35;"></span>` : ""}
      <svg width="28" height="28" viewBox="0 0 24 24" fill="${color}" stroke="#ffffff" stroke-width="2.1">
        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
        <circle cx="12" cy="9" r="2.8" fill="#ffffff" stroke="none"/>
      </svg>
    </div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 30],
    popupAnchor: [0, -28],
  });
}

type BasemapMode = "satellite" | "clean" | "osm";
type TileLayerName = "base" | "roads" | "places";

const DEFAULT_CENTER: L.LatLngTuple = [-7.282356, 112.794925];
const OSM_CREDIT = '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const LABEL_CREDIT = `Labels &copy; Esri, HERE, Garmin, the GIS User Community, and ${OSM_CREDIT}`;

function InitialLocationView({ center }: { center: L.LatLngTuple | undefined }) {
  const map = useMap();
  const initialized = useRef(false);

  useEffect(() => {
    if (!center || initialized.current) return;
    initialized.current = true;
    map.setView(center, map.getZoom(), { animate: false });
  }, [map, center]);

  return null;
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
      const { lat, lng } = e.latlng.wrap();
      onPick(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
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
  const [basemap, setBasemap] = useState<BasemapMode>("satellite");
  const [showLabels, setShowLabels] = useState(true);
  const [tileFailures, setTileFailures] = useState<
    Partial<Record<TileLayerName, boolean>>
  >({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<LocationFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const initialLocation = locations?.[0];
  const mapCenter: L.LatLngTuple | undefined = initialLocation
    ? [initialLocation.latitude, initialLocation.longitude]
    : locations
      ? DEFAULT_CENTER
      : undefined;

  const tileEvents = useMemo(() => {
    const forLayer = (layer: TileLayerName): L.LeafletEventHandlerFnMap => {
      const setFailed = (failed: boolean) =>
        setTileFailures((previous) =>
          Boolean(previous[layer]) === failed
            ? previous
            : { ...previous, [layer]: failed },
        );
      return {
        loading: () => setFailed(false),
        tileerror: () => setFailed(true),
      };
    };
    return {
      base: forLayer("base"),
      roads: forLayer("roads"),
      places: forLayer("places"),
    };
  }, []);

  const labelsFailed =
    basemap === "satellite" &&
    showLabels &&
    (tileFailures.roads || tileFailures.places);

  function changeView(mode: typeof viewMode) {
    if (mode === viewMode) return;
    setTileFailures({});
    setViewMode(mode);
  }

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
    <div className="page-stack">
      <p className="page-subtitle">
        Titik asal pengambilan sampel air, rentang pemantauan, dan riwayat per
        lokasi.
      </p>

      <div className="page-toolbar">
        <div className="flex flex-wrap items-center gap-3">
          <div className="pill-switch" role="group" aria-label="Mode tampilan lokasi">
            <button
              type="button"
              aria-pressed={viewMode === "map"}
              onClick={() => changeView("map")}
            >
              Peta
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "list"}
              onClick={() => changeView("list")}
            >
              Daftar ({locations?.length ?? 0})
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#526b79]">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#284c60]"
            />
            Tampilkan arsip
          </label>
        </div>

        {user?.canOperate && (
          <Button size="sm" onClick={() => openCreateModal()}>
            <Plus className="h-3.5 w-3.5" />
            Tambah lokasi
          </Button>
        )}
      </div>

      {viewMode === "map" && (tileFailures.base || labelsFailed) && (
        <div className="page-notice page-notice-warn justify-between">
          <span className="inline-flex items-center gap-2" role="status">
            <WifiOff aria-hidden="true" className="h-4 w-4 shrink-0" />
            {tileFailures.base
              ? "Peta gagal memuat sebagian ubin. Coba ganti mode peta atau buka daftar."
              : "Sebagian label jalan atau tempat gagal dimuat."}
          </span>
          {tileFailures.base && (
            <button
              type="button"
              onClick={() => changeView("list")}
              className="font-extrabold text-[#1f556e] underline underline-offset-2 cursor-pointer"
            >
              Buka daftar
            </button>
          )}
        </div>
      )}

      {viewMode === "map" ? (
        <div className="space-y-2">
          <div className="map-shell" data-basemap={basemap}>
            {/* Floating basemap switcher */}
            <div
              className="map-style-bar"
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <div
                className="map-style-pills"
                role="group"
                aria-label="Mode peta"
              >
                {(
                  [
                    { id: "satellite", label: "Satelit" },
                    { id: "clean", label: "Peta" },
                    { id: "osm", label: "OSM" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={basemap === item.id}
                    onClick={() => {
                      if (basemap === item.id) return;
                      setTileFailures({});
                      setBasemap(item.id);
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {basemap === "satellite" && (
                <button
                  type="button"
                  className="map-label-toggle"
                  aria-pressed={showLabels}
                  onClick={() => {
                    setTileFailures(({ base }) => ({ base }));
                    setShowLabels((value) => !value);
                  }}
                  title="Tampilkan atau sembunyikan nama jalan dan tempat"
                >
                  Label
                </button>
              )}
            </div>

            <MapContainer
              center={mapCenter ?? DEFAULT_CENTER}
              zoom={16}
              maxZoom={21}
              worldCopyJump
              className="h-full w-full"
            >
              <InitialLocationView center={mapCenter} />
              {basemap === "satellite" && (
                <>
                  <TileLayer
                    key="esri-satellite"
                    attribution="Imagery &copy; Esri, Vantor, Earthstar Geographics, and the GIS User Community"
                    url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                    maxNativeZoom={19}
                    maxZoom={21}
                    eventHandlers={tileEvents.base}
                  />
                  {showLabels && (
                    <>
                      <TileLayer
                        key="esri-transport-labels"
                        attribution={LABEL_CREDIT}
                        url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
                        maxNativeZoom={19}
                        maxZoom={21}
                        pane="shadowPane"
                        eventHandlers={tileEvents.roads}
                      />
                      <TileLayer
                        key="esri-place-labels"
                        attribution={LABEL_CREDIT}
                        url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
                        maxNativeZoom={19}
                        maxZoom={21}
                        pane="shadowPane"
                        eventHandlers={tileEvents.places}
                      />
                    </>
                  )}
                </>
              )}

              {basemap === "clean" && (
                <TileLayer
                  key="esri-world-topo"
                  attribution={`Tiles &copy; <a href="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer">Esri and data contributors</a>, including ${OSM_CREDIT}`}
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}"
                  maxNativeZoom={19}
                  maxZoom={21}
                  eventHandlers={tileEvents.base}
                />
              )}

              {basemap === "osm" && (
                <TileLayer
                  key="osm-standard"
                  attribution={`&copy; ${OSM_CREDIT}`}
                  url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                  maxNativeZoom={19}
                  maxZoom={21}
                  eventHandlers={tileEvents.base}
                />
              )}

              <MapClickHandler
                enabled={Boolean(user?.canOperate)}
                onPick={(lat, lng) => openCreateModal(lat, lng)}
              />

              {locations?.map((loc) => {
                const isSat = basemap === "satellite";
                const pinColor = loc.archived
                  ? "#8ea3ae"
                  : loc.activeSessionId
                    ? "#35b49b"
                    : isSat
                      ? "#3c9bbd"
                      : "#284c60";

                return (
                  <Marker
                    key={loc._id}
                    position={[loc.latitude, loc.longitude]}
                    alt={loc.name}
                    title={loc.name}
                    icon={makePinIcon(pinColor, Boolean(loc.activeSessionId))}
                  >
                    <Popup>
                      <div className="min-w-[205px] space-y-2 text-xs text-[#17394c]">
                        <p className="text-sm font-extrabold">{loc.name}</p>
                        <p className="font-mono text-[11px] text-[#526b79]">
                          {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                        </p>
                        {loc.latestCompletedSession?.summary?.hasValidData ? (
                          <div className="border-t border-dashed border-[#d7e2e7] pt-2 space-y-0.5">
                            <p className="font-mono font-semibold text-[#17394c]">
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
                            <p className="text-[10px] text-[#526b79]">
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
                          <p className="text-[#526b79]">
                            Belum ada hasil sesi.
                          </p>
                        )}
                        <div className="flex items-center gap-3 pt-1">
                          <Link
                            to={`/history?locationId=${loc._id}`}
                            className="font-bold text-[#226381] hover:underline"
                          >
                            Riwayat ({loc.sessionCount})
                          </Link>
                          {user?.canOperate && !loc.archived && (
                            <Link
                              to={`/sampling?locationId=${loc._id}`}
                              className="font-bold text-[#17394c] hover:underline"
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
            <p className="px-1 text-xs font-medium text-[#526b79]">
              Klik titik mana saja pada peta untuk menambahkan lokasi sampel
              baru.
            </p>
          )}
        </div>
      ) : (
        <div className="page-panel-flush">
          {locations === undefined ? (
            <div className="h-36 animate-pulse bg-[#f4f8f9]" />
          ) : locations.length === 0 ? (
            <div className="page-empty">
              <img src={fieldMap} alt="" />
              <strong>Belum ada titik lokasi</strong>
              <p>
                Tambahkan lokasi pertama lewat tombol di atas atau klik langsung
                pada peta.
              </p>
            </div>
          ) : (
            <div className="dashed-list">
              {locations.map((loc) => (
                <div
                  key={loc._id}
                  className="flex flex-col gap-3 px-6 py-4 transition-colors hover:bg-[#f5f9fa] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/history?locationId=${loc._id}`}
                        className="text-sm font-extrabold text-[#17394c] hover:text-[#226381] hover:underline"
                      >
                        {loc.name}
                      </Link>
                      {loc.archived && <Badge variant="neutral">Arsip</Badge>}
                      {loc.activeSessionId && (
                        <Badge variant="default">Sesi aktif</Badge>
                      )}
                      {loc.latestCompletedSession?.isSimulated && (
                        <SimulationBadge isSimulated />
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-[#526b79]">
                      {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)} ·{" "}
                      {loc.sessionCount} sesi
                      {loc.latestCompletedSession?.summary?.hasValidData && (
                        <span className="ml-2 font-semibold text-[#17394c]">
                          · pH{" "}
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
                    {loc.description && (
                      <p className="text-xs text-[#526b79]">{loc.description}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 text-xs">
                    <Link
                      to={`/history?locationId=${loc._id}`}
                      className="font-bold text-[#226381] hover:underline"
                    >
                      Riwayat
                    </Link>
                    {user?.canOperate && !loc.archived && (
                      <Link
                        to={`/sampling?locationId=${loc._id}`}
                        className="rounded-full bg-[#e2f1f4] px-3 py-1 font-bold text-[#1f4e65] transition-colors hover:bg-[#cfe7ec]"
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
                          aria-label={`Ubah lokasi ${loc.name}`}
                          className="icon-action"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleArchive(loc._id, !loc.archived)
                          }
                          title={loc.archived ? "Pulihkan" : "Arsipkan"}
                          aria-label={
                            loc.archived
                              ? `Pulihkan lokasi ${loc.name}`
                              : `Arsipkan lokasi ${loc.name}`
                          }
                          className="icon-action"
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
              <Label htmlFor="loc-name">Nama lokasi</Label>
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
                placeholder="Catatan singkat titik pengambilan air…"
              />
            </div>

            <div className="space-y-2.5 border-t border-dashed border-[#d7e2e7] pt-3.5">
              <p className="text-xs font-extrabold text-[#17394c]">
                Rentang pemantauan opsional (AT-09)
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
                {saving ? "Menyimpan…" : "Simpan"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
