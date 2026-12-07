import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { ConvexError } from "convex/values";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function wibDateBounds(start: string, end: string) {
  const startDate = Date.parse(`${start}T00:00:00.000+07:00`);
  const endDate = Date.parse(`${end}T23:59:59.999+07:00`);

  return {
    startDate: Number.isFinite(startDate) ? startDate : undefined,
    endDate: Number.isFinite(endDate) ? endDate : undefined,
  };
}

const wibDateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const wibShortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const wibTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

export function formatWibDateTime(ms: number | null | undefined): string {
  if (!ms) return "—";
  return `${wibDateTimeFormatter.format(new Date(ms))} WIB`;
}

export function formatWibDate(ms: number | null | undefined): string {
  if (!ms) return "—";
  return wibShortDateFormatter.format(new Date(ms));
}

export function formatWibTime(ms: number | null | undefined): string {
  if (!ms) return "—";
  return wibTimeFormatter.format(new Date(ms));
}

export function formatRelativeTime(
  ms: number | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!ms) return "Belum pernah terhubung";
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 5) return "Baru saja";
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} hari lalu`;
}

/** Explicit ISO-8601 timestamp with +07:00 WIB timezone offset for CSV (PRD §7, AT-08) */
export function formatIsoWib(ms: number): string {
  const wibOffsetMs = 7 * 60 * 60 * 1000;
  const shifted = new Date(ms + wibOffsetMs);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mi = String(shifted.getUTCMinutes()).padStart(2, "0");
  const ss = String(shifted.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+07:00`;
}

export function formatNumber(
  value: number | null | undefined,
  digits = 2,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  return value.toFixed(digits);
}

export function extractErrorMessage(err: unknown): string {
  if (err instanceof ConvexError) {
    const data = err.data as { message?: string } | string | undefined;
    if (typeof data === "string") return data;
    if (data && typeof data.message === "string") return data.message;
  }
  if (err instanceof Error) {
    const match = err.message.match(/Uncaught ConvexError: (.+)/);
    if (match) return match[1];
    return err.message;
  }
  return "Terjadi kesalahan yang tidak terduga.";
}

export function formatMonitoringRangeLabel(alert: {
  parameter: "ph" | "tds" | "temperature";
  min?: number;
  max?: number;
}): string {
  const unit =
    alert.parameter === "tds"
      ? " ppm"
      : alert.parameter === "temperature"
        ? " °C"
        : "";
  const label =
    alert.parameter === "ph"
      ? "pH"
      : alert.parameter === "tds"
        ? "TDS"
        : "Suhu";
  if (alert.min !== undefined && alert.max !== undefined) {
    return `${label} (${alert.min}–${alert.max}${unit})`;
  }
  if (alert.min !== undefined) {
    return `${label} (≥ ${alert.min}${unit})`;
  }
  if (alert.max !== undefined) {
    return `${label} (≤ ${alert.max}${unit})`;
  }
  return label;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface CsvSessionData {
  sessionCode: string;
  deviceCode: string;
  locationName: string;
  latitude: number;
  longitude: number;
  isSimulated: boolean;
}

export interface CsvReadingRow {
  seq: number;
  measuredAt: number;
  receivedAt: number;
  timeSource: "device_rtc" | "server_fallback";
  ph: number | null;
  tdsPpm: number | null;
  temperatureC: number | null;
  quality: {
    ph: string;
    tds: string;
    temperature: string;
  };
}

/**
 * Generates RFC 4180 CSV per PRD AT-08:
 * waktu_ukur, waktu_terima, sumber_waktu, lokasi, latitude, longitude,
 * id_perangkat, id_sesi, jenis_data, nomor_urut, ph, status_ph, tds_ppm, status_tds, suhu_c, status_suhu.
 * Missing/fault values are left blank ("").
 */
export function buildSessionCsv(
  session: CsvSessionData,
  readings: CsvReadingRow[],
): string {
  const headers = [
    "waktu_ukur",
    "waktu_terima",
    "sumber_waktu",
    "lokasi",
    "latitude",
    "longitude",
    "id_perangkat",
    "id_sesi",
    "jenis_data",
    "nomor_urut",
    "ph",
    "status_ph",
    "tds_ppm",
    "status_tds",
    "suhu_c",
    "status_suhu",
  ];

  const lines = [headers.join(",")];

  for (const r of readings) {
    const phVal =
      r.quality.ph === "valid" || r.quality.ph === "out_of_sensor_range"
        ? r.ph
        : null;
    const tdsVal =
      r.quality.tds === "valid" || r.quality.tds === "out_of_sensor_range"
        ? r.tdsPpm
        : null;
    const tempVal =
      r.quality.temperature === "valid" ||
      r.quality.temperature === "out_of_sensor_range"
        ? r.temperatureC
        : null;

    const row = [
      formatIsoWib(r.measuredAt),
      formatIsoWib(r.receivedAt),
      r.timeSource,
      session.locationName,
      session.latitude,
      session.longitude,
      session.deviceCode,
      session.sessionCode,
      session.isSimulated ? "simulasi" : "fisik",
      r.seq,
      phVal === null ? "" : phVal,
      r.quality.ph,
      tdsVal === null ? "" : tdsVal,
      r.quality.tds,
      tempVal === null ? "" : tempVal,
      r.quality.temperature,
    ];
    lines.push(row.map(escapeCsvCell).join(","));
  }

  return lines.join("\r\n");
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob(["\uFEFF" + csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
