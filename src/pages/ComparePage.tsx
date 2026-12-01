import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "convex/react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { AlertCircle, BarChart3, Check } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SimulationBadge } from "@/components/ui/status-badges";
import {
  formatNumber,
  formatWibDate,
  formatWibDateTime,
} from "@/lib/utils";

type ParamKey = "ph" | "tds" | "temperature";

const PARAM_META: Record<
  ParamKey,
  { label: string; unit: string; digits: number }
> = {
  ph: { label: "Derajat Keasaman (pH)", unit: "pH", digits: 2 },
  tds: { label: "Total Padatan Terlarut (TDS)", unit: "ppm", digits: 0 },
  temperature: { label: "Suhu Air", unit: "°C", digits: 1 },
};

const LOCATION_COLORS = [
  "#0d7377",
  "#0284c7",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#15803d",
];

export function ComparePage() {
  const locations = useQuery(api.locations.list, { includeArchived: true });
  const [selectedIds, setSelectedIds] = useState<Id<"locations">[]>([]);
  const [parameter, setParameter] = useState<ParamKey>("ph");
  const [dataSource, setDataSource] = useState<"all" | "physical" | "simulated">(
    "all",
  );
  const [startDateStr, setStartDateStr] = useState("");
  const [endDateStr, setEndDateStr] = useState("");

  // Auto-select up to 3 active locations on initial load
  useEffect(() => {
    if (!locations || locations.length === 0 || selectedIds.length > 0) return;
    const active = locations.filter((l) => !l.archived).slice(0, 3);
    setSelectedIds(active.map((l) => l._id));
  }, [locations, selectedIds.length]);

  const queryArgs = useMemo(() => {
    const startDate = startDateStr
      ? new Date(`${startDateStr}T00:00:00+07:00`).getTime()
      : undefined;
    const endDate = endDateStr
      ? new Date(`${endDateStr}T23:59:59+07:00`).getTime()
      : undefined;
    return {
      locationIds: selectedIds,
      startDate: Number.isFinite(startDate) ? startDate : undefined,
      endDate: Number.isFinite(endDate) ? endDate : undefined,
      dataSource,
    };
  }, [selectedIds, startDateStr, endDateStr, dataSource]);

  const comparison = useQuery(
    api.sessions.getComparisonData,
    selectedIds.length > 0 ? queryArgs : "skip",
  );

  const toggleLocation = (id: Id<"locations">) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const meta = PARAM_META[parameter];

  // Build unified time-ordered chart rows for Recharts
  const { chartRows, flatSessions } = useMemo(() => {
    if (!comparison) return { chartRows: [], flatSessions: [] };

    const flat: Array<{
      locationId: string;
      locationName: string;
      sessionId: string;
      sessionCode: string;
      startedAt: number;
      deviceCode: string;
      isSimulated: boolean;
      finalValue: number | null;
      min: number | null;
      max: number | null;
      validCount: number;
    }> = [];

    for (const loc of comparison) {
      for (const s of loc.sessions) {
        const paramSummary = s.summary ? s.summary[parameter] : null;
        flat.push({
          locationId: loc.locationId,
          locationName: loc.locationName,
          sessionId: s._id,
          sessionCode: s.sessionCode,
          startedAt: s.startedAt,
          deviceCode: s.deviceCode,
          isSimulated: s.isSimulated,
          finalValue: paramSummary?.finalValue ?? null,
          min: paramSummary?.min ?? null,
          max: paramSummary?.max ?? null,
          validCount: paramSummary?.validCount ?? 0,
        });
      }
    }

    flat.sort((a, b) => a.startedAt - b.startedAt);

    const rows = flat.map((item) => ({
      timeLabel: `${formatWibDate(item.startedAt)} · ${item.sessionCode.slice(-4)}`,
      startedAt: item.startedAt,
      sessionCode: item.sessionCode,
      [item.locationId]: item.finalValue,
    }));

    return { chartRows: rows, flatSessions: flat };
  }, [comparison, parameter]);

  return (
    <div className="space-y-6">
      {/* Selection & Filter Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-teal-700" />
            Perbandingan Antar Lokasi (AT-07)
          </CardTitle>
          <CardDescription>
            Pilih dua atau lebih lokasi pada periode yang sama, lalu pilih satu
            parameter per grafik agar skala mudah dibaca (PRD §3).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Pilih Lokasi (minimal 2 untuk perbandingan)</Label>
            {locations === undefined ? (
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            ) : locations.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada lokasi terdaftar.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {locations.map((loc, idx) => {
                  const selected = selectedIds.includes(loc._id);
                  const color =
                    LOCATION_COLORS[idx % LOCATION_COLORS.length];
                  return (
                    <button
                      key={loc._id}
                      type="button"
                      onClick={() => toggleLocation(loc._id)}
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? "border-teal-600 bg-teal-50 text-teal-900 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {loc.name}
                      {loc.archived && (
                        <span className="text-[10px] text-slate-400">
                          (Arsip)
                        </span>
                      )}
                      {selected && <Check className="h-3.5 w-3.5 text-teal-700" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="cmp-param">Parameter Grafik (1 satuan)</Label>
              <Select
                id="cmp-param"
                value={parameter}
                onChange={(e) => setParameter(e.target.value as ParamKey)}
              >
                <option value="ph">pH Air (pH)</option>
                <option value="tds">TDS (ppm)</option>
                <option value="temperature">Suhu Air (°C)</option>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="cmp-source">Sumber Data</Label>
              <Select
                id="cmp-source"
                value={dataSource}
                onChange={(e) =>
                  setDataSource(
                    e.target.value as "all" | "physical" | "simulated",
                  )
                }
              >
                <option value="all">Semua (Fisik &amp; Simulasi)</option>
                <option value="physical">Hanya Perangkat Fisik</option>
                <option value="simulated">Hanya Simulasi</option>
              </Select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="cmp-start">Dari Tanggal</Label>
              <Input
                id="cmp-start"
                type="date"
                value={startDateStr}
                onChange={(e) => setStartDateStr(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="cmp-end">Sampai Tanggal</Label>
              <Input
                id="cmp-end"
                type="date"
                value={endDateStr}
                onChange={(e) => setEndDateStr(e.target.value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {selectedIds.length < 2 && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Pilih minimal <strong>2 lokasi</strong> di atas untuk membandingkan
          hasil antar titik sampel.
        </div>
      )}

      {/* Per-location summary strip (explicitly flags missing data per AT-07) */}
      {comparison && comparison.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {comparison.map((loc, idx) => {
            const color = LOCATION_COLORS[idx % LOCATION_COLORS.length];
            const validVals = loc.sessions
              .map((s) => s.summary?.[parameter]?.finalValue ?? null)
              .filter((v): v is number => v !== null);
            const latestVal =
              validVals.length > 0 ? validVals[validVals.length - 1] : null;
            const minVal =
              validVals.length > 0 ? Math.min(...validVals) : null;
            const maxVal =
              validVals.length > 0 ? Math.max(...validVals) : null;

            return (
              <Card key={loc.locationId}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      <h4 className="truncate text-sm font-semibold text-slate-900">
                        {loc.locationName}
                      </h4>
                    </div>
                    <Badge
                      variant={loc.sessionCount > 0 ? "default" : "warning"}
                    >
                      {loc.sessionCount} sesi
                    </Badge>
                  </div>

                  {loc.sessionCount === 0 || validVals.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-900">
                      Data kosong — belum ada sesi selesai dengan nilai{" "}
                      {meta.label} valid pada periode ini.
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {formatNumber(latestVal, meta.digits)}{" "}
                        <span className="text-xs font-normal text-slate-500">
                          {meta.unit} (terakhir)
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        Rentang antar sesi:{" "}
                        <strong className="font-mono text-slate-800">
                          {formatNumber(minVal, meta.digits)} –{" "}
                          {formatNumber(maxVal, meta.digits)} {meta.unit}
                        </strong>
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Comparison chart */}
      {comparison && comparison.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              Grafik Perbandingan — {meta.label} ({meta.unit})
            </CardTitle>
            <CardDescription>
              Setiap titik merepresentasikan nilai akhir valid dari satu sesi
              selesai. Titik tidak dihubungkan bila data parameter kosong.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {chartRows.length === 0 ? (
              <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
                Belum ada sesi selesai untuk lokasi dan periode yang dipilih.
              </div>
            ) : (
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartRows}
                    margin={{ top: 10, right: 20, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="timeLabel"
                      tick={{ fontSize: 11, fill: "#64748b" }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      domain={parameter === "ph" ? [0, 14] : ["auto", "auto"]}
                      label={{
                        value: meta.unit,
                        angle: -90,
                        position: "insideLeft",
                        style: { fontSize: 11, fill: "#475569" },
                      }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "0.75rem",
                        borderColor: "#cbd5e1",
                        fontSize: "12px",
                      }}
                      formatter={(val, name) => {
                        const locName =
                          comparison.find((c) => c.locationId === name)
                            ?.locationName ?? String(name);
                        if (val === null || val === undefined) {
                          return ["Data kosong", locName];
                        }
                        return [
                          `${Number(val).toFixed(meta.digits)} ${meta.unit}`,
                          locName,
                        ];
                      }}
                    />
                    <Legend
                      formatter={(val) =>
                        comparison.find((c) => c.locationId === val)
                          ?.locationName ?? String(val)
                      }
                    />
                    {comparison.map((loc, idx) => {
                      const color =
                        LOCATION_COLORS[idx % LOCATION_COLORS.length];
                      return (
                        <Line
                          key={loc.locationId}
                          type="monotone"
                          dataKey={loc.locationId}
                          name={loc.locationId}
                          stroke={color}
                          strokeWidth={2.5}
                          dot={{ r: 5, fill: color }}
                          connectNulls
                          isAnimationActive={false}
                        />
                      );
                    })}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Accessible comparison table */}
      {comparison && comparison.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              Tabel Rincian Sesi ({flatSessions.length} sesi selesai)
            </CardTitle>
          </CardHeader>
          <CardContent>
            {flatSessions.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belum ada sesi untuk ditampilkan pada tabel perbandingan.
              </p>
            ) : (
              <div
                className="overflow-x-auto focus:outline-none focus:ring-2 focus:ring-teal-600"
                tabIndex={0}
              >
                <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-semibold">Lokasi</th>
                      <th className="px-3 py-2.5 font-semibold">Sesi</th>
                      <th className="px-3 py-2.5 font-semibold">Tanggal (WIB)</th>
                      <th className="px-3 py-2.5 font-semibold">Perangkat</th>
                      <th className="px-3 py-2.5 font-semibold">
                        Nilai Akhir ({meta.unit})
                      </th>
                      <th className="px-3 py-2.5 font-semibold">
                        Min–Maks ({meta.unit})
                      </th>
                      <th className="px-3 py-2.5 font-semibold">Data Valid</th>
                      <th className="pl-3 py-2.5 text-right font-semibold">
                        Detail
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...flatSessions].reverse().map((row) => (
                      <tr key={row.sessionId} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {row.locationName}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-slate-800">
                              {row.sessionCode}
                            </span>
                            <SimulationBadge isSimulated={row.isSimulated} />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600 tabular-nums">
                          {formatWibDateTime(row.startedAt)}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">
                          {row.deviceCode}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                          {row.finalValue !== null
                            ? `${formatNumber(row.finalValue, meta.digits)} ${meta.unit}`
                            : "Data kosong"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600 tabular-nums">
                          {row.min !== null
                            ? `${formatNumber(row.min, meta.digits)} – ${formatNumber(row.max, meta.digits)}`
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-slate-600">
                          {row.validCount}
                        </td>
                        <td className="pl-3 py-2.5 text-right">
                          <Link
                            to={`/history/${row.sessionId}`}
                            className="font-semibold text-teal-700 hover:underline"
                          >
                            Buka →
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
      )}
    </div>
  );
}
