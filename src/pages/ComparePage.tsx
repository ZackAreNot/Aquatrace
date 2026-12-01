import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { Input, Select } from "@/components/ui/input";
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
  ph: { label: "pH Air", unit: "pH", digits: 2 },
  tds: { label: "TDS", unit: "ppm", digits: 0 },
  temperature: { label: "Suhu Air", unit: "°C", digits: 1 },
};

const LOCATION_COLORS = [
  "#2563eb",
  "#0284c7",
  "#1e40af",
  "#38bdf8",
  "#4f46e5",
  "#0ea5e9",
];

export function ComparePage() {
  const navigate = useNavigate();
  const locations = useQuery(api.locations.list, { includeArchived: true });
  const [selectedIds, setSelectedIds] = useState<Id<"locations">[]>([]);
  const [parameter, setParameter] = useState<ParamKey>("ph");
  const [dataSource, setDataSource] = useState<"all" | "physical" | "simulated">(
    "all",
  );
  const [startDateStr, setStartDateStr] = useState("");
  const [endDateStr, setEndDateStr] = useState("");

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
      {/* Location selector pills + inline filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {locations?.map((loc, idx) => {
            const selected = selectedIds.includes(loc._id);
            const color = LOCATION_COLORS[idx % LOCATION_COLORS.length];
            return (
              <button
                key={loc._id}
                type="button"
                onClick={() => toggleLocation(loc._id)}
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  selected
                    ? "bg-blue-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: selected ? "#ffffff" : color }}
                />
                {loc.name}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Select
            aria-label="Parameter"
            value={parameter}
            onChange={(e) => setParameter(e.target.value as ParamKey)}
          >
            <option value="ph">Parameter: pH</option>
            <option value="tds">Parameter: TDS (ppm)</option>
            <option value="temperature">Parameter: Suhu (°C)</option>
          </Select>

          <Select
            aria-label="Sumber data"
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
      </div>

      {selectedIds.length < 2 && (
        <p className="text-xs text-amber-700">
          Pilih minimal 2 lokasi untuk membandingkan hasil antar titik.
        </p>
      )}

      {/* Unified location comparison summary strip */}
      {comparison && comparison.length > 0 && (
        <div
          className="grid grid-cols-1 divide-y divide-slate-100 rounded-2xl border border-slate-200/75 bg-white sm:divide-x sm:divide-y-0"
          style={{
            gridTemplateColumns:
              comparison.length <= 3
                ? `repeat(${comparison.length}, minmax(0, 1fr))`
                : undefined,
          }}
        >
          {comparison.map((loc, idx) => {
            const color = LOCATION_COLORS[idx % LOCATION_COLORS.length];
            const validVals = loc.sessions
              .map((s) => s.summary?.[parameter]?.finalValue ?? null)
              .filter((v): v is number => v !== null);
            const latestVal =
              validVals.length > 0 ? validVals[validVals.length - 1] : null;
            const minVal = validVals.length > 0 ? Math.min(...validVals) : null;
            const maxVal = validVals.length > 0 ? Math.max(...validVals) : null;

            return (
              <div key={loc.locationId} className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    {loc.locationName}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {loc.sessionCount} sesi
                  </span>
                </div>

                {loc.sessionCount === 0 || validVals.length === 0 ? (
                  <p className="mt-2.5 text-xs text-amber-700">
                    Data kosong pada periode ini
                  </p>
                ) : (
                  <>
                    <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                      {formatNumber(latestVal, meta.digits)}
                      <span className="ml-1 text-xs font-normal text-slate-400">
                        {meta.unit}
                      </span>
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      Rentang {formatNumber(minVal, meta.digits)} –{" "}
                      {formatNumber(maxVal, meta.digits)} {meta.unit}
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Comparison chart */}
      {comparison && comparison.length > 0 && (
        <div className="rounded-2xl border border-slate-200/75 bg-white p-5 space-y-4">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Tren {meta.label}{" "}
              <span className="font-normal text-slate-400">({meta.unit})</span>
            </h3>
          </div>

          {chartRows.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-sm text-slate-400">
              Belum ada sesi selesai untuk periode ini.
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartRows}
                  margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f1f5f9"
                  />
                  <XAxis
                    dataKey="timeLabel"
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false}
                    tickLine={false}
                    domain={parameter === "ph" ? [0, 14] : ["auto", "auto"]}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "0.75rem",
                      borderColor: "#e2e8f0",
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
                        strokeWidth={2.2}
                        dot={{ r: 4, fill: color }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    );
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* Comparison table */}
      {comparison && flatSessions.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/75 bg-white">
          <div className="overflow-x-auto" tabIndex={0}>
            <table className="w-full min-w-[660px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="px-5 py-3 font-medium">Lokasi</th>
                  <th className="px-4 py-3 font-medium">Sesi</th>
                  <th className="px-4 py-3 font-medium">Waktu</th>
                  <th className="px-4 py-3 font-medium">Perangkat</th>
                  <th className="px-4 py-3 text-right font-medium">
                    Akhir ({meta.unit})
                  </th>
                  <th className="px-5 py-3 text-right font-medium">
                    Min–Maks
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...flatSessions].reverse().map((row) => (
                  <tr
                    key={row.sessionId}
                    onClick={() => navigate(`/history/${row.sessionId}`)}
                    className="cursor-pointer transition-colors hover:bg-blue-50/40"
                  >
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {row.locationName}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-slate-700">
                          {row.sessionCode}
                        </span>
                        <SimulationBadge isSimulated={row.isSimulated} />
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500 tabular-nums">
                      {formatWibDateTime(row.startedAt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">
                      {row.deviceCode}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {row.finalValue !== null
                        ? `${formatNumber(row.finalValue, meta.digits)}`
                        : "—"}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-slate-500 tabular-nums">
                      {row.min !== null
                        ? `${formatNumber(row.min, meta.digits)} – ${formatNumber(row.max, meta.digits)}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
