import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Filter, History, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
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
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-teal-700" />
                Filter Riwayat Sesi
              </CardTitle>
              <CardDescription>
                Telusuri sesi menurut lokasi (termasuk lokasi arsip), perangkat,
                status, sumber data, atau rentang tanggal (AT-06).
              </CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Filter
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="space-y-1">
              <Label htmlFor="f-loc">Lokasi</Label>
              <Select
                id="f-loc"
                value={locationId}
                onChange={(e) => {
                  setLocationId(e.target.value);
                  if (e.target.value) {
                    setSearchParams({ locationId: e.target.value });
                  } else {
                    setSearchParams({});
                  }
                }}
              >
                <option value="">Semua lokasi</option>
                {locations?.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.name} {l.archived ? "(Arsip)" : ""}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="f-dev">Perangkat</Label>
              <Select
                id="f-dev"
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
            </div>

            <div className="space-y-1">
              <Label htmlFor="f-status">Status</Label>
              <Select
                id="f-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as SessionStatus)}
              >
                <option value="">Semua status</option>
                <option value="completed">Selesai</option>
                <option value="active">Sedang Mengukur</option>
                <option value="pending">Menunggu</option>
                <option value="finishing">Mengakhiri</option>
                <option value="disconnected">Terputus</option>
                <option value="failed">Gagal</option>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="f-source">Sumber Data</Label>
              <Select
                id="f-source"
                value={dataSource}
                onChange={(e) =>
                  setDataSource(
                    e.target.value as "all" | "physical" | "simulated",
                  )
                }
              >
                <option value="all">Semua</option>
                <option value="physical">Perangkat Fisik</option>
                <option value="simulated">Simulasi</option>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="f-start">Dari Tanggal</Label>
              <Input
                id="f-start"
                type="date"
                value={startDateStr}
                onChange={(e) => setStartDateStr(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="f-end">Sampai Tanggal</Label>
              <Input
                id="f-end"
                type="date"
                value={endDateStr}
                onChange={(e) => setEndDateStr(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Daftar Sesi ({sessions ? sessions.length : "—"})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {sessions === undefined ? (
            <div className="h-40 animate-pulse rounded-lg bg-slate-100" />
          ) : sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
              <History className="mx-auto mb-2 h-7 w-7 text-slate-400" />
              <p className="text-sm font-medium text-slate-700">
                Tidak ada sesi yang sesuai filter
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ubah kriteria filter atau mulai sesi pengukuran baru.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-3 font-semibold">Kode Sesi</th>
                    <th className="px-3 py-2.5 font-semibold">
                      Lokasi (Snapshot)
                    </th>
                    <th className="px-3 py-2.5 font-semibold">
                      Perangkat &amp; Operator
                    </th>
                    <th className="px-3 py-2.5 font-semibold">Waktu Mulai</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 font-semibold">
                      Ringkasan Akhir
                    </th>
                    <th className="pl-3 py-2.5 text-right font-semibold">
                      Aksi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessions.map((s) => (
                    <tr key={s._id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-semibold text-slate-900">
                            {s.sessionCode}
                          </span>
                          <SimulationBadge isSimulated={s.isSimulated} />
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-800">
                          {s.locationSnapshot.name}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {s.locationSnapshot.latitude.toFixed(4)},{" "}
                          {s.locationSnapshot.longitude.toFixed(4)}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-mono text-slate-700">
                          {s.deviceCode}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {s.operatorName}
                        </p>
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-600 tabular-nums">
                        {formatWibDateTime(s.startedAt)}
                      </td>
                      <td className="px-3 py-3">
                        <SessionStatusBadge
                          status={s.status}
                          finishAckDelayed={s.finishAckDelayed}
                        />
                      </td>
                      <td className="px-3 py-3 font-mono text-slate-700 tabular-nums">
                        {s.summary?.hasValidData ? (
                          <div>
                            <p>
                              pH {formatNumber(s.summary.ph.finalValue, 2)} ·{" "}
                              {formatNumber(s.summary.tds.finalValue, 0)} ppm ·{" "}
                              {formatNumber(
                                s.summary.temperature.finalValue,
                                1,
                              )}{" "}
                              °C
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {s.summary.totalReadings} pembacaan
                              {s.summary.outOfRangeAlerts.length > 0 && (
                                <span className="ml-1.5 font-sans font-semibold text-amber-700">
                                  · Di luar rentang
                                </span>
                              )}
                            </p>
                          </div>
                        ) : (
                          <span className="font-sans text-slate-400">
                            {s.status === "completed"
                              ? "Hasil tidak tersedia (0 valid)"
                              : "—"}
                          </span>
                        )}
                      </td>
                      <td className="pl-3 py-3 text-right">
                        <Link
                          to={`/history/${s._id}`}
                          className="font-semibold text-teal-700 hover:underline"
                        >
                          Detail →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
