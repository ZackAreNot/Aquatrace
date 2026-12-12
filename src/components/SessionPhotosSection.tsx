import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import {
  Camera,
  ExternalLink,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Trash2,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { extractErrorMessage, formatWibDateTime } from "@/lib/utils";

export const MAX_SESSION_PHOTOS = 6;
const MAX_RAW_FILE_BYTES = 15 * 1024 * 1024;
const MAX_DIMENSION_PX = 1600;
const COMPRESS_ABOVE_BYTES = 1_200_000;

export interface SessionPhotoItem {
  storageId: Id<"_storage">;
  url: string;
  caption?: string;
  contentType?: string;
  sizeBytes?: number;
  uploadedAt: number;
  uploadedBy: Id<"users">;
  uploadedByName: string;
}

interface SessionPhotosSectionProps {
  sessionId: Id<"samplingSessions">;
  sessionCode: string;
  locationName: string;
  latitude: number;
  longitude: number;
  photos: SessionPhotoItem[];
  canOperate: boolean;
  embedded?: boolean;
}

function formatBytes(bytes?: number): string | null {
  if (!bytes || !Number.isFinite(bytes)) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function prepareImageForUpload(file: File): Promise<{
  blob: Blob;
  contentType: string;
}> {
  const fallbackType = file.type || "image/jpeg";
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { blob: file, contentType: fallbackType };
  }

  let bitmap: ImageBitmap | null = null;
  try {
    if ("createImageBitmap" in window) {
      bitmap = await createImageBitmap(file);
    }
  } catch {
    bitmap = null;
  }

  if (!bitmap) {
    return { blob: file, contentType: fallbackType };
  }

  try {
    const { width, height } = bitmap;
    const needsResize =
      width > MAX_DIMENSION_PX || height > MAX_DIMENSION_PX;
    const needsCompress = file.size > COMPRESS_ABOVE_BYTES;

    if (!needsResize && !needsCompress) {
      return { blob: file, contentType: fallbackType };
    }

    const scale = needsResize
      ? Math.min(MAX_DIMENSION_PX / width, MAX_DIMENSION_PX / height)
      : 1;
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { blob: file, contentType: fallbackType };
    }
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const encoded = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.84),
    );
    if (!encoded) {
      return { blob: file, contentType: fallbackType };
    }
    if (!needsResize && encoded.size >= file.size) {
      return { blob: file, contentType: fallbackType };
    }
    return { blob: encoded, contentType: "image/jpeg" };
  } finally {
    bitmap.close();
  }
}

export function SessionPhotosSection({
  sessionId,
  sessionCode,
  locationName,
  latitude,
  longitude,
  photos,
  canOperate,
  embedded = false,
}: SessionPhotosSectionProps) {
  const generateUploadUrl = useMutation(api.sessions.generatePhotoUploadUrl);
  const attachSessionPhoto = useMutation(api.sessions.attachSessionPhoto);
  const removeSessionPhoto = useMutation(api.sessions.removeSessionPhoto);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [captionDraft, setCaptionDraft] = useState("");
  const [uploadingProgress, setUploadingProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [removingId, setRemovingId] = useState<Id<"_storage"> | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState<SessionPhotoItem | null>(null);

  const remainingSlots = Math.max(0, MAX_SESSION_PHOTOS - photos.length);
  const isUploading = uploadingProgress !== null;

  const uploadFiles = async (fileList: FileList | File[]) => {
    if (!canOperate || isUploading) return;
    const rawFiles = Array.from(fileList);
    if (rawFiles.length === 0) return;

    if (remainingSlots <= 0) {
      toast.error(`Maksimal ${MAX_SESSION_PHOTOS} foto bukti per sesi.`);
      return;
    }

    const validImages: File[] = [];
    for (const file of rawFiles) {
      if (!file.type.startsWith("image/")) {
        toast.error(`"${file.name}" bukan file gambar.`);
        continue;
      }
      if (file.size > MAX_RAW_FILE_BYTES) {
        toast.error(`"${file.name}" terlalu besar (maksimal 15 MB).`);
        continue;
      }
      validImages.push(file);
    }

    if (validImages.length === 0) return;

    const batch = validImages.slice(0, remainingSlots);
    if (validImages.length > remainingSlots) {
      toast.info(
        `Hanya ${remainingSlots} foto pertama yang diunggah (batas ${MAX_SESSION_PHOTOS} foto/sesi).`,
      );
    }

    const captionToUse = captionDraft.trim() || undefined;
    let uploadedCount = 0;

    try {
      for (let i = 0; i < batch.length; i += 1) {
        const file = batch[i];
        setUploadingProgress({ current: i + 1, total: batch.length });

        const { blob, contentType } = await prepareImageForUpload(file);
        const uploadUrl = await generateUploadUrl({});
        const response = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": contentType },
          body: blob,
        });

        if (!response.ok) {
          throw new Error(`Gagal mengunggah foto (HTTP ${response.status}).`);
        }

        const payload = (await response.json()) as {
          storageId?: Id<"_storage">;
        };
        if (!payload.storageId) {
          throw new Error("Server tidak mengembalikan ID penyimpanan foto.");
        }

        await attachSessionPhoto({
          sessionId,
          storageId: payload.storageId,
          caption: captionToUse,
        });
        uploadedCount += 1;
      }

      if (uploadedCount > 0) {
        setCaptionDraft("");
        toast.success(
          uploadedCount === 1
            ? "Foto bukti lokasi berhasil diunggah."
            : `${uploadedCount} foto bukti lokasi berhasil diunggah.`,
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setUploadingProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (cameraInputRef.current) cameraInputRef.current.value = "";
    }
  };

  const handleRemove = async (storageId: Id<"_storage">) => {
    if (!canOperate || removingId) return;
    setRemovingId(storageId);
    try {
      await removeSessionPhoto({ sessionId, storageId });
      if (preview?.storageId === storageId) {
        setPreview(null);
      }
      toast.success("Foto bukti dihapus.");
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <section
      className={embedded ? "space-y-4" : "page-panel space-y-4"}
      aria-labelledby={`photos-heading-${sessionId}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h3
              id={`photos-heading-${sessionId}`}
              className="text-sm font-extrabold text-[#17394c]"
            >
              Foto bukti lokasi
            </h3>
            <span className="rounded-full bg-[#eaf2f4] px-2 py-0.5 font-mono text-[11px] font-bold text-[#3d5d6e] tabular-nums">
              {photos.length}/{MAX_SESSION_PHOTOS}
            </span>
          </div>
          <p className="text-xs text-[#526b79]">
            Dokumentasi area pengambilan sampel untuk memastikan pengujian
            dilakukan di{" "}
            <strong className="font-bold text-[#17394c]">{locationName}</strong>
            .
          </p>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-[#f4f9fa] px-2.5 py-1 font-mono text-[11px] text-[#526b79]">
          <MapPin className="h-3 w-3 text-[#3c9bbd]" aria-hidden="true" />
          {latitude.toFixed(5)}, {longitude.toFixed(5)}
        </span>
      </div>

      {canOperate && remainingSlots > 0 && (
        <div
          className={`photo-dropzone ${isDragging ? "is-dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isUploading) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setIsDragging(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) {
              void uploadFiles(e.dataTransfer.files);
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            disabled={isUploading}
            onChange={(e) => {
              if (e.target.files?.length) {
                void uploadFiles(e.target.files);
              }
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={isUploading}
            onChange={(e) => {
              if (e.target.files?.length) {
                void uploadFiles(e.target.files);
              }
            }}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              aria-label="Keterangan foto bukti (opsional)"
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              placeholder="Keterangan foto (opsional, mis. titik dermaga utara)…"
              maxLength={160}
              disabled={isUploading}
              className="flex-1 bg-white"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
              >
                {isUploading ? (
                  <LoaderCircle
                    className="h-3.5 w-3.5 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isUploading
                  ? `Mengunggah ${uploadingProgress.current}/${uploadingProgress.total}…`
                  : "Pilih foto"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isUploading}
                onClick={() => cameraInputRef.current?.click()}
                className="sm:hidden"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Kamera
              </Button>
            </div>
          </div>

          <p className="mt-2 text-[11px] text-[#6b8492]">
            Format JPG, PNG, atau WebP (otomatis diperkecil agar cepat diunggah;
            bisa juga tarik &amp; lepas foto ke area ini).
          </p>
        </div>
      )}

      {photos.length === 0 ? (
        !canOperate && (
          <p className="rounded-xl bg-[#f4f9fa] px-4 py-3 text-xs text-[#526b79]">
            Belum ada foto bukti lokasi yang diunggah untuk sesi ini.
          </p>
        )
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => {
            const isDeleting = removingId === photo.storageId;
            return (
              <figure key={photo.storageId} className="photo-proof-card group">
                <div className="relative aspect-[4/3] overflow-hidden bg-[#eaf2f4]">
                  <button
                    type="button"
                    onClick={() => setPreview(photo)}
                    aria-label={`Lihat foto bukti${photo.caption ? `: ${photo.caption}` : ""}`}
                    className="block h-full w-full cursor-pointer text-left focus-visible:outline-none"
                  >
                    <img
                      src={photo.url}
                      alt={
                        photo.caption
                          ? `${photo.caption} — ${locationName}`
                          : `Foto bukti sampling di ${locationName}`
                      }
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2 bottom-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#17394c]/70 text-white opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  {canOperate && (
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleRemove(photo.storageId);
                      }}
                      title="Hapus foto"
                      aria-label="Hapus foto bukti"
                      className="absolute top-2 right-2 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#17394c]/75 text-white backdrop-blur-xs transition-colors hover:bg-[#9c3e32] disabled:opacity-50"
                    >
                      {isDeleting ? (
                        <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>

                <figcaption className="space-y-0.5 px-3 py-2.5">
                  <p className="truncate text-xs font-bold text-[#17394c]">
                    {photo.caption || `Bukti lokasi · ${locationName}`}
                  </p>
                  <p className="font-mono text-[10px] text-[#526b79] tabular-nums">
                    {formatWibDateTime(photo.uploadedAt)} ·{" "}
                    {photo.uploadedByName}
                  </p>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}

      {/* Lightbox preview dialog */}
      <Dialog
        open={preview !== null}
        onOpenChange={(open) => !open && setPreview(null)}
      >
        <DialogContent className="max-w-3xl">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {preview.caption || `Foto Bukti — ${locationName}`}
                </DialogTitle>
                <DialogDescription>
                  Sesi {sessionCode} · {locationName} ({latitude.toFixed(5)},{" "}
                  {longitude.toFixed(5)})
                </DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-xl bg-[#102633]">
                <img
                  src={preview.url}
                  alt={
                    preview.caption
                      ? `${preview.caption} — ${locationName}`
                      : `Foto bukti sampling di ${locationName}`
                  }
                  className="max-h-[65vh] w-full object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#526b79]">
                <div className="space-y-0.5">
                  <p className="font-semibold text-[#17394c]">
                    Diunggah oleh {preview.uploadedByName}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums">
                    {formatWibDateTime(preview.uploadedAt)}
                    {formatBytes(preview.sizeBytes)
                      ? ` · ${formatBytes(preview.sizeBytes)}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={preview.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Buka ukuran penuh
                    </a>
                  </Button>
                  {canOperate && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={removingId === preview.storageId}
                      onClick={() => void handleRemove(preview.storageId)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {removingId === preview.storageId
                        ? "Menghapus…"
                        : "Hapus foto"}
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
