import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Input, Select } from "@/components/ui/input";
import {
  SessionStatusBadge,
  SimulationBadge,
} from "@/components/ui/status-badges";
import { formatNumber, formatWibDateTime } from "@/lib/utils";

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

  const [locationId, setLocationId] = useState(
    searchParams.get("locationId") ?? "",
  );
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

  const queryArgs = useMemo(() => {
    const startDate = startDateStr
      ? new Date(`${startDateStr}T00:00:00+07:00`).getTime()
      : undefined;
    const endDate = endDateStr
      ? new Date(`${endDateStr}T23:59:59+07:00`).getTime()
      : undefined;

    return {
      locationId: locationId ? (locationId as Id<"locations">) : undefined,
      deviceId: deviceId ? (deviceId as Id<"devices">) : undefined,
      status: status || undefined,
      dataSource,
      startDate: Number.isFinite(startDate) ? startDate : undefined,
      endDate: Number.isFinite(endDate) ? endDate : undefined,
      limit: 150,
    };
  }, [locationId, deviceId, status, dataSource, startDateStr, endDateStr]);

  const sessions = useQuery(api.sessions.listSessions, queryArgs);

  const resetFilters = () => {
    setLocationId("");
    setDeviceId("");
    setStatus("");
    setDataSource("all");
    setStartDateStr("");
    setEndDateStr("");
    setSearchParams({});
  };

  return (
    <div className="space-y-5">
      {/* Open inline filter row — no nested card wrapper */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <Select
          aria-label="Filter lokasi"
          value={locationId}
          onChange={(e) => {
            setLocationId(e.target.value);
            setSearchParams(
              e.target.value ? { locationId: e.target.value } : {},
            );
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
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{sessions?.length ?? 0} sesi ditemukan</span>
          <button
            type="button"
            onClick={resetFilters}
            className="font-medium text-blue-600 hover:underline cursor-pointer"
          >
            Reset filter
          </button>
        </div>
      )}

      {/* Clean single table with clickable rows */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/75 bg-white">
        {sessions === undefined ? (
          <div className="h-40 animate-pulse bg-slate-50" />
        ) : sessions.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-400">
            Tidak ada sesi yang sesuai filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-5 py-3 font-medium">Sesi</th>
                  <th className="px-4 py-3 font-medium">Lokasi</th>
                  <th className="px-4 py-3 font-medium">Perangkat</th>
                  <th className="px-4 py-3 font-medium">Waktu</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">
                    Ringkasan Akhir
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr
                    key={s._id}
                    onClick={() => navigate(`/history/${s._id}`)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/40"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900">
                          {s.sessionCode}
                        </span>
                        <SimulationBadge isSimulated={s.isSimulated} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-800">
                      {s.locationSnapshot.name}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-slate-600">
                        {s.deviceCode}
                      </span>
                      <span className="ml-1.5 text-slate-400">
                        · {s.operatorName}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-500 tabular-nums">
                      {formatWibDateTime(s.startedAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <SessionStatusBadge
                        status={s.status}
                        finishAckDelayed={s.finishAckDelayed}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      {s.summary?.hasValidData ? (
                        <span>
                          pH {formatNumber(s.summary.ph.finalValue, 2)} ·{" "}
                          {formatNumber(s.summary.tds.finalValue, 0)} ppm ·{" "}
                          {formatNumber(s.summary.temperature.finalValue, 1)} °C
                        </span>
                      ) : (
                        <span className="font-sans text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
