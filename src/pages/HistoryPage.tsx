import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "convex/react";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImagePlus,
  Plus,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import vials from "@/assets/sample-vials.webp";
import {
  MAX_SESSION_PHOTOS,
  SessionPhotosSection,
  type SessionPhotoItem,
} from "@/components/SessionPhotosSection";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import {
  SessionStatusBadge,
  SimulationBadge,
} from "@/components/ui/status-badges";
import { formatNumber, formatWibDateTime, wibDateBounds } from "@/lib/utils";

type SessionStatus =
  | ""
  | "pending"
  | "active"
  | "finishing"
  | "completed"
  | "failed"
  | "disconnected";

interface LightboxState {
  sessionId: Id<"samplingSessions">;
  index: number;
}

export function HistoryPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useQuery(api.users.getCurrentUser);
  const locations = useQuery(api.locations.list, { includeArchived: true });
  const devices = useQuery(api.devices.list);

  const locationParam = searchParams.get("locationId");
  const locationId = locations?.find(
    (location) => location._id === locationParam,
  )?._id;
  const [deviceId, setDeviceId] = useState("");
  const [status, setStatus] = useState<SessionStatus>("");
  const [dataSource, setDataSource] = useState<"all" | "physical" | "simulated">(
    "all",
  );
  const [startDateStr, setStartDateStr] = useState("");
  const [endDateStr, setEndDateStr] = useState("");
  const [managePhotosSessionId, setManagePhotosSessionId] =
    useState<Id<"samplingSessions"> | null>(null);
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const hasFilters = Boolean(
    locationId ||
      deviceId ||
      status ||
      dataSource !== "all" ||
      startDateStr ||
      endDateStr,
  );

  const sessions = useQuery(
    api.sessions.listSessions,
    locationParam && locations === undefined
      ? "skip"
      : {
          locationId,
          deviceId: deviceId ? (deviceId as Id<"devices">) : undefined,
          status: status || undefined,
          dataSource,
          ...wibDateBounds(startDateStr, endDateStr),
          limit: 150,
        },
  );

  const managePhotosSession = managePhotosSessionId
    ? sessions?.find((s) => s._id === managePhotosSessionId) ?? null
    : null;

  const lightboxSession = lightbox
    ? sessions?.find((s) => s._id === lightbox.sessionId) ?? null
    : null;
  const lightboxPhotos: SessionPhotoItem[] =
    lightboxSession?.sessionPhotos ?? [];
  const activeLightboxIndex = lightbox
    ? Math.min(lightbox.index, Math.max(0, lightboxPhotos.length - 1))
    : 0;
  const activeLightboxPhoto =
    lightboxSession && lightboxPhotos.length > 0
      ? lightboxPhotos[activeLightboxIndex]
      : null;

  const resetFilters = () => {
    setDeviceId("");
    setStatus("");
    setDataSource("all");
    setStartDateStr("");
    setEndDateStr("");
    setSearchParams({});
  };

  return (
    <div className="page-stack">
      <p className="page-subtitle">
        Telusuri sesi tersimpan, unggah &amp; pratinjau foto bukti lokasi, atau
        buka detail sesi untuk ekspor CSV.
      </p>

      <div className="filter-bar grid-cols-2 sm:grid-cols-3 xl:grid-cols-6">
        <Select
          aria-label="Filter lokasi"
          value={locationId ?? ""}
          onChange={(e) => {
            const next = new URLSearchParams(searchParams);
            if (e.target.value) next.set("locationId", e.target.value);
            else next.delete("locationId");
            setSearchParams(next);
          }}
        >
          <option value="">Semua lokasi</option>
          {locations?.map((l) => (
            <option key={l._id} value={l._id}>
              {l.name} {l.archived ? "(Arsip)" : ""}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter perangkat"
          value={deviceId}
          onChange={(e) => setDeviceId(e.target.value)}
        >
          <option value="">Semua perangkat</option>
          {devices?.map((d) => (
            <option key={d._id} value={d._id}>
              {d.deviceCode}
            </option>
          ))}
        </Select>

        <Select
          aria-label="Filter status"
          value={status}
          onChange={(e) => setStatus(e.target.value as SessionStatus)}
        >
          <option value="">Semua status</option>
          <option value="completed">Selesai</option>
          <option value="active">Mengukur</option>
          <option value="pending">Menunggu</option>
          <option value="finishing">Mengakhiri</option>
          <option value="disconnected">Terputus</option>
          <option value="failed">Gagal</option>
        </Select>

        <Select
          aria-label="Filter sumber data"
          value={dataSource}
          onChange={(e) =>
            setDataSource(e.target.value as "all" | "physical" | "simulated")
          }
        >
          <option value="all">Semua data</option>
          <option value="physical">Fisik</option>
          <option value="simulated">Simulasi</option>
        </Select>

        <Input
          aria-label="Dari tanggal"
          type="date"
          value={startDateStr}
          onChange={(e) => setStartDateStr(e.target.value)}
        />

        <Input
          aria-label="Sampai tanggal"
          type="date"
          value={endDateStr}
          onChange={(e) => setEndDateStr(e.target.value)}
        />
      </div>

      {hasFilters && (
        <div className="flex items-center justify-between px-1 text-xs font-semibold text-[#526b79]">
          <span>{sessions?.length ?? 0} sesi ditemukan</span>
          <button
            type="button"
            onClick={resetFilters}
            className="cursor-pointer font-bold text-[#226381] hover:underline"
          >
            Reset filter
          </button>
        </div>
      )}

      <div className="page-panel-flush">
        {sessions === undefined ? (
          <div className="h-44 animate-pulse bg-[#f4f8f9]" />
        ) : sessions.length === 0 ? (
          <div className="page-empty">
            <img src={vials} alt="" />
            <strong>Tidak ada sesi yang sesuai</strong>
            <p>
              Ubah kriteria filter di atas atau mulai pengambilan sampel baru.
            </p>
          </div>
        ) : (
          <div
            className="aqua-table-wrap"
            role="region"
            aria-label="Daftar riwayat sesi"
            tabIndex={0}
          >
            <table className="aqua-table min-w-[880px]">
              <thead>
                <tr>
                  <th scope="col">Lokasi &amp; operator</th>
                  <th scope="col">Kode sesi</th>
                  <th scope="col">Perangkat</th>
                  <th scope="col">Waktu</th>
                  <th scope="col">Status</th>
                  <th scope="col">Bukti foto</th>
                  <th scope="col" className="text-right">
                    Ringkasan akhir
                  </th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => {
                  const initials = s.operatorName
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => Array.from(w)[0])
                    .join("");
                  const photos = s.sessionPhotos ?? [];
                  const visiblePreviews = photos.slice(0, 3);
                  const extraCount = Math.max(0, photos.length - 3);

                  return (
                    <tr
                      key={s._id}
                      onClick={() => navigate(`/history/${s._id}`)}
                      className="is-clickable"
                    >
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span aria-hidden="true" className="operator-avatar">
                            {initials}
                          </span>
                          <div>
                            <Link
                              to={`/history/${s._id}`}
                              aria-label={`${s.locationSnapshot.name}, sesi ${s.sessionCode}`}
                              onClick={(e) => e.stopPropagation()}
                              className="font-extrabold text-[#17394c] hover:underline"
                            >
                              {s.locationSnapshot.name}
                            </Link>
                            <p className="text-[11px] text-[#526b79]">
                              {s.operatorName}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-[#17394c]">
                            {s.sessionCode}
                          </span>
                          <SimulationBadge isSimulated={s.isSimulated} />
                        </div>
                      </td>
                      <td className="font-mono text-xs text-[#526b79]">
                        {s.deviceCode}
                      </td>
                      <td className="font-mono text-xs text-[#526b79] tabular-nums">
                        {formatWibDateTime(s.startedAt)}
                      </td>
                      <td>
                        <SessionStatusBadge
                          status={s.status}
                          finishAckDelayed={s.finishAckDelayed}
                        />
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          {visiblePreviews.length > 0 ? (
                            <>
                              <div className="flex items-center gap-1">
                                {visiblePreviews.map((photo, idx) => (
                                  <button
                                    key={photo.storageId}
                                    type="button"
                                    onClick={() =>
                                      setLightbox({
                                        sessionId: s._id,
                                        index: idx,
                                      })
                                    }
                                    title={
                                      photo.caption ||
                                      `Pratinjau foto ${idx + 1} — ${s.locationSnapshot.name}`
                                    }
                                    aria-label={`Lihat pratinjau foto ${idx + 1} sesi ${s.sessionCode}`}
                                    className="group relative h-9 w-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#d5e3e8] bg-[#eaf2f4] transition-transform hover:scale-105 hover:border-[#3c9bbd]"
                                  >
                                    <img
                                      src={photo.url}
                                      alt={
                                        photo.caption ||
                                        `Foto bukti ${s.locationSnapshot.name}`
                                      }
                                      loading="lazy"
                                      className="h-full w-full object-cover"
                                    />
                                  </button>
                                ))}
                                {extraCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightbox({
                                        sessionId: s._id,
                                        index: 3,
                                      })
                                    }
                                    title={`Lihat ${extraCount} foto lainnya`}
                                    className="inline-flex h-9 min-w-8 cursor-pointer items-center justify-center rounded-lg border border-[#d5e3e8] bg-[#eef5f7] px-1.5 font-mono text-[11px] font-bold text-[#284c60] hover:border-[#3c9bbd] hover:bg-[#e1eff3]"
                                  >
                                    +{extraCount}
                                  </button>
                                )}
                              </div>

                              {user?.canOperate && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setManagePhotosSessionId(s._id)
                                  }
                                  title={
                                    photos.length < MAX_SESSION_PHOTOS
                                      ? "Tambah atau kelola foto bukti"
                                      : "Kelola foto bukti"
                                  }
                                  aria-label={`Kelola foto bukti sesi ${s.sessionCode}`}
                                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-dashed border-[#b7cdd5] bg-[#f6fafb] text-[#284c60] transition-colors hover:border-[#3c9bbd] hover:bg-[#e4f3f7]"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </>
                          ) : user?.canOperate ? (
                            <button
                              type="button"
                              onClick={() => setManagePhotosSessionId(s._id)}
                              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-[#b7cdd5] bg-[#f6fafb] px-2.5 py-1 text-[11px] font-bold text-[#284c60] transition-colors hover:border-[#3c9bbd] hover:bg-[#e4f3f7]"
                            >
                              <ImagePlus
                                className="h-3.5 w-3.5 text-[#3c9bbd]"
                                aria-hidden="true"
                              />
                              Unggah
                            </button>
                          ) : (
                            <span className="text-xs text-[#78919e]">—</span>
                          )}
                        </div>
                      </td>
                      <td className="text-right font-mono tabular-nums">
                        {s.summary?.hasValidData ? (
                          <div>
                            <strong className="text-xs font-bold text-[#17394c]">
                              pH {formatNumber(s.summary.ph.finalValue, 2)}
                            </strong>
                            <p className="text-[11px] text-[#526b79]">
                              {formatNumber(s.summary.tds.finalValue, 0)} ppm ·{" "}
                              {formatNumber(
                                s.summary.temperature.finalValue,
                                1,
                              )}{" "}
                              °C
                            </p>
                          </div>
                        ) : (
                          <span className="font-sans text-[#78919e]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Upload / manage proof photos dialog */}
      <Dialog
        open={managePhotosSession !== null}
        onOpenChange={(open) => !open && setManagePhotosSessionId(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {managePhotosSession && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Foto Bukti — {managePhotosSession.locationSnapshot.name}
                </DialogTitle>
                <DialogDescription>
                  Sesi {managePhotosSession.sessionCode} ·{" "}
                  {managePhotosSession.deviceCode} ·{" "}
                  {formatWibDateTime(managePhotosSession.startedAt)}
                </DialogDescription>
              </DialogHeader>

              <SessionPhotosSection
                sessionId={managePhotosSession._id}
                sessionCode={managePhotosSession.sessionCode}
                locationName={managePhotosSession.locationSnapshot.name}
                latitude={managePhotosSession.locationSnapshot.latitude}
                longitude={managePhotosSession.locationSnapshot.longitude}
                photos={managePhotosSession.sessionPhotos ?? []}
                canOperate={Boolean(user?.canOperate)}
                embedded
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Direct thumbnail preview lightbox */}
      <Dialog
        open={activeLightboxPhoto !== null}
        onOpenChange={(open) => !open && setLightbox(null)}
      >
        <DialogContent className="max-w-3xl">
          {lightboxSession && activeLightboxPhoto && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {activeLightboxPhoto.caption ||
                    `Foto Bukti — ${lightboxSession.locationSnapshot.name}`}
                </DialogTitle>
                <DialogDescription>
                  Sesi {lightboxSession.sessionCode} ·{" "}
                  {lightboxSession.locationSnapshot.name} (
                  {lightboxSession.locationSnapshot.latitude.toFixed(5)},{" "}
                  {lightboxSession.locationSnapshot.longitude.toFixed(5)})
                  {lightboxPhotos.length > 1
                    ? ` · Foto ${activeLightboxIndex + 1} dari ${lightboxPhotos.length}`
                    : ""}
                </DialogDescription>
              </DialogHeader>

              <div className="relative overflow-hidden rounded-xl bg-[#102633]">
                <img
                  src={activeLightboxPhoto.url}
                  alt={
                    activeLightboxPhoto.caption ||
                    `Foto bukti sampling di ${lightboxSession.locationSnapshot.name}`
                  }
                  className="max-h-[65vh] w-full object-contain"
                />

                {lightboxPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Foto sebelumnya"
                      onClick={() =>
                        setLightbox({
                          sessionId: lightboxSession._id,
                          index:
                            (activeLightboxIndex - 1 + lightboxPhotos.length) %
                            lightboxPhotos.length,
                        })
                      }
                      className="absolute top-1/2 left-3 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#17394c]/80 text-white backdrop-blur-xs hover:bg-[#17394c]"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Foto berikutnya"
                      onClick={() =>
                        setLightbox({
                          sessionId: lightboxSession._id,
                          index:
                            (activeLightboxIndex + 1) % lightboxPhotos.length,
                        })
                      }
                      className="absolute top-1/2 right-3 inline-flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-[#17394c]/80 text-white backdrop-blur-xs hover:bg-[#17394c]"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#526b79]">
                <div>
                  <p className="font-semibold text-[#17394c]">
                    Diunggah oleh {activeLightboxPhoto.uploadedByName}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums">
                    {formatWibDateTime(activeLightboxPhoto.uploadedAt)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={activeLightboxPhoto.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      Buka ukuran penuh
                    </a>
                  </Button>
                  {user?.canOperate && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const targetId = lightboxSession._id;
                        setLightbox(null);
                        setManagePhotosSessionId(targetId);
                      }}
                    >
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      Kelola / tambah foto
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
