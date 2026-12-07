import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  wibDateBounds,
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
  "#254f73",
  "#3c9bbd",
  "#c78a44",
  "#3f7c71",
  "#c77066",
  "#5a7d95",
];

const tickStyle = { fontSize: 10, fill: "#506b7c" };
const tooltipStyle = {
  border: 0,
  borderRadius: 12,
  fontSize: 12,
  boxShadow: "0 5px 24px #173d5725",
};

export function ComparePage() {
  const navigate = useNavigate();
  const locations = useQuery(api.locations.list, { includeArchived: true });
  const [selection, setSelection] = useState<Id<"locations">[] | null>(null);
  const [parameter, setParameter] = useState<ParamKey>("ph");
  const [dataSource, setDataSource] = useState<"all" | "physical" | "simulated">(
    "all",
  );
  const [startDateStr, setStartDateStr] = useState("");
  const [endDateStr, setEndDateStr] = useState("");

  const defaultSelection =
    locations
      ?.filter((location) => !location.archived)
      .slice(0, 3)
      .map((location) => location._id) ?? [];
  const selectedIds = selection ?? defaultSelection;
  const locationColors = new Map(
    locations?.map((location, index) => [
      location._id,
      LOCATION_COLORS[index % LOCATION_COLORS.length],
    ]),
  );

  const comparison = useQuery(
    api.sessions.getComparisonData,
    selectedIds.length > 0
      ? {
          locationIds: selectedIds,
          ...wibDateBounds(startDateStr, endDateStr),
          dataSource,
        }
      : "skip",
  );

  const toggleLocation = (id: Id<"locations">) => {
    setSelection((previous) => {
      const ids = previous ?? defaultSelection;
      return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
    });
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
  const hasChartData = flatSessions.some((session) => session.finalValue !== null);

  return (
    <div className="page-stack">
      <p className="page-subtitle">
        Bandingkan hasil antar lokasi pada rentang waktu dan satuan yang sama.
      </p>

      {/* Location selector pills + inline filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
        {locations?.map((loc) => {
            const selected = selectedIds.includes(loc._id);
            const color = locationColors.get(loc._id);
            return (
              <button
                key={loc._id}
                type="button"
                aria-pressed={selected}
                onClick={() => toggleLocation(loc._id)}
                className="loc-pill"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                {loc.name}
              </button>
            );
          })}
        </div>

        <div className="page-toolbar">
          <div className="pill-switch" role="group" aria-label="Pilih parameter">
            {(["ph", "tds", "temperature"] as const).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={parameter === key}
                onClick={() => setParameter(key)}
              >
                {key === "ph" ? "pH" : key === "tds" ? "TDS" : "Suhu"}
              </button>
            ))}
          </div>

          <div className="filter-bar flex-1 grid-cols-1 sm:max-w-lg sm:grid-cols-3">
            <Select
              aria-label="Sumber data"
              value={dataSource}
              onChange={(e) =>
                setDataSource(
                  e.target.value as "all" | "physical" | "simulated",
                )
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
      </div>

      {selectedIds.length < 2 && (
        <p className="page-notice page-notice-warn">
          Pilih minimal 2 lokasi untuk membandingkan hasil antar titik.
        </p>
      )}

      {/* Unified location comparison summary strip */}
      {comparison && comparison.length > 0 && (
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
          style={
            comparison.length === 2
              ? { gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }
              : undefined
          }
        >
          {comparison.map((loc) => {
            const color = locationColors.get(loc.locationId) ?? LOCATION_COLORS[0];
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
              <div key={loc.locationId} className="page-panel">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[#17394c]">
                    <span
                      className="metric-dot"
                      style={{ backgroundColor: color }}
                    />
                    {loc.locationName}
                  </span>
                  <span className="rounded-full bg-[#eaf2f4] px-2 py-0.5 text-[10px] font-bold text-[#3d5d6e]">
                    {loc.sessionCount} sesi
                  </span>
                </div>

                {loc.sessionCount === 0 || validVals.length === 0 ? (
                  <p className="mt-3 text-xs font-semibold text-[#6d4e24]">
                    Data kosong pada periode ini
                  </p>
                ) : (
                  <>
                    <p className="mt-2.5 font-mono text-2xl font-bold text-[#17394c] tabular-nums">
                      {formatNumber(latestVal, meta.digits)}
                      <span className="ml-1.5 text-xs font-medium text-[#526b79]">
                        {meta.unit}
                      </span>
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#526b79]">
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
        <div className="page-panel space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold tracking-tight text-[#17394c]">
                Tren {meta.label}{" "}
                <span className="font-semibold text-[#526b79]">
                  ({meta.unit})
                </span>
              </h3>
              <p className="text-xs text-[#526b79]">
                Nilai akhir valid tiap sesi selesai
              </p>
            </div>
          </div>

          {!hasChartData ? (
            <div className="h-60">
              <div className="empty-plot">
                <span>
                  {chartRows.length === 0
                    ? "Belum ada sesi selesai untuk periode ini"
                    : `Belum ada nilai ${meta.label} yang valid`}
                </span>
              </div>
            </div>
          ) : (
            <div className="h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart
                  data={chartRows}
                  margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                  accessibilityLayer
                >
                  <CartesianGrid
                    strokeDasharray="2 4"
                    vertical={false}
                    stroke="#e6edef"
                  />
                  <XAxis
                    dataKey="timeLabel"
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={tickStyle}
                    axisLine={false}
                    tickLine={false}
                    domain={parameter === "ph" ? [0, 14] : ["auto", "auto"]}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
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
                    wrapperStyle={{ fontSize: 12, color: "#526b79" }}
                    formatter={(val) =>
                      comparison.find((c) => c.locationId === val)
                        ?.locationName ?? String(val)
                    }
                  />
                  {comparison.map((loc) => {
                    const color =
                      locationColors.get(loc.locationId) ?? LOCATION_COLORS[0];
                    return (
                      <Line
                        key={loc.locationId}
                        type="monotone"
                        dataKey={loc.locationId}
                        name={loc.locationId}
                        stroke={color}
                        strokeWidth={2.4}
                        dot={{ r: 3.8, fill: color, stroke: "#fff", strokeWidth: 1.2 }}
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
        <div className="page-panel-flush">
          <div className="aqua-table-wrap" tabIndex={0}>
            <table className="aqua-table min-w-[660px]">
              <thead>
                <tr>
                  <th scope="col">Lokasi</th>
                  <th scope="col">Sesi</th>
                  <th scope="col">Waktu</th>
                  <th scope="col">Perangkat</th>
                  <th scope="col" className="text-right">
                    Akhir ({meta.unit})
                  </th>
                  <th scope="col" className="text-right">
                    Min–maks
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...flatSessions].reverse().map((row) => (
                  <tr
                    key={row.sessionId}
                    onClick={() => navigate(`/history/${row.sessionId}`)}
                    className="is-clickable"
                  >
                    <td className="font-extrabold text-[#17394c]">
                      {row.locationName}
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/history/${row.sessionId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-mono text-xs font-semibold text-[#17394c] hover:underline"
                        >
                          {row.sessionCode}
                        </Link>
                        <SimulationBadge isSimulated={row.isSimulated} />
                      </div>
                    </td>
                    <td className="font-mono text-xs text-[#526b79] tabular-nums">
                      {formatWibDateTime(row.startedAt)}
                    </td>
                    <td className="font-mono text-xs text-[#526b79]">
                      {row.deviceCode}
                    </td>
                    <td className="text-right font-mono font-bold text-[#17394c] tabular-nums">
                      {row.finalValue !== null
                        ? formatNumber(row.finalValue, meta.digits)
                        : "—"}
                    </td>
                    <td className="text-right font-mono text-xs text-[#526b79] tabular-nums">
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
