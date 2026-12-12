import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "convex/react";
import { Camera } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import vials from "@/assets/sample-vials.webp";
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

export function HistoryPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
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
        Telusuri sesi tersimpan, saring menurut lokasi atau tanggal, lalu buka
        untuk ekspor CSV.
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
            className="font-bold text-[#226381] hover:underline cursor-pointer"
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
            <table className="aqua-table min-w-[740px]">
              <thead>
                <tr>
                  <th scope="col">Lokasi &amp; operator</th>
                  <th scope="col">Kode sesi</th>
                  <th scope="col">Perangkat</th>
                  <th scope="col">Waktu</th>
                  <th scope="col">Status</th>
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
                          {s.photos && s.photos.length > 0 && (
                            <span
                              title={`${s.photos.length} foto bukti lokasi`}
                              className="inline-flex items-center gap-1 rounded-full bg-[#eaf2f4] px-2 py-0.5 font-mono text-[10px] font-bold text-[#2c526a]"
                            >
                              <Camera className="h-3 w-3" aria-hidden="true" />
                              {s.photos.length}
                            </span>
                          )}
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
    </div>
  );
}
