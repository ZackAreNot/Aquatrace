import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Table as TableIcon, TrendingUp } from "lucide-react";
import { formatNumber, formatWibTime } from "@/lib/utils";
import { QualityBadge } from "@/components/ui/status-badges";
import { Button } from "@/components/ui/button";

export interface ReadingItem {
  _id: string;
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
  isSimulated: boolean;
}

export interface MonitoringRanges {
  phMin?: number;
  phMax?: number;
  tdsMin?: number;
  tdsMax?: number;
  tempMin?: number;
  tempMax?: number;
}

interface ChartPoint {
  seq: number;
  measuredAt: number;
  timeLabel: string;
  ph: number | null;
  tds: number | null;
  temperature: number | null;
  isGap?: boolean;
}

/**
 * Inserts explicit null gap points whenever measuredAt jumps by > 25 seconds
 * so Recharts breaks the line and never invents interpolated readings (PRD §9).
 */
function buildChartSeries(readings: ReadingItem[]): ChartPoint[] {
  const points: ChartPoint[] = [];
  const GAP_THRESHOLD_MS = 25_000;

  for (let i = 0; i < readings.length; i++) {
    const r = readings[i];
    if (i > 0) {
      const prev = readings[i - 1];
      if (r.measuredAt - prev.measuredAt > GAP_THRESHOLD_MS) {
        const midTime = Math.floor((prev.measuredAt + r.measuredAt) / 2);
        points.push({
          seq: -1,
          measuredAt: midTime,
          timeLabel: formatWibTime(midTime),
          ph: null,
          tds: null,
          temperature: null,
          isGap: true,
        });
      }
    }

    points.push({
      seq: r.seq,
      measuredAt: r.measuredAt,
      timeLabel: formatWibTime(r.measuredAt),
      ph: r.quality.ph === "valid" ? r.ph : null,
      tds: r.quality.tds === "valid" ? r.tdsPpm : null,
      temperature: r.quality.temperature === "valid" ? r.temperatureC : null,
    });
  }
  return points;
}

interface SingleParamChartProps {
  title: string;
  unit: string;
  dataKey: "ph" | "tds" | "temperature";
  color: string;
  data: ChartPoint[];
  minRef?: number;
  maxRef?: number;
  domain?: [number | "auto", number | "auto"];
}

function SingleParamChart({
  title,
  unit,
  dataKey,
  color,
  data,
  minRef,
  maxRef,
  domain,
}: SingleParamChartProps) {
  const validPoints = data.filter((d) => d[dataKey] !== null);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
          <p className="text-xs text-slate-500">
            Satuan: {unit} · {validPoints.length} titik valid
          </p>
        </div>
        {(minRef !== undefined || maxRef !== undefined) && (
          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600">
            Rentang: {minRef ?? "—"}–{maxRef ?? "—"} {unit === "pH" ? "" : unit}
          </span>
        )}
      </div>

      {validPoints.length === 0 ? (
        <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-500">
          Belum ada pembacaan valid untuk {title}.
        </div>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="timeLabel"
                tick={{ fontSize: 11, fill: "#64748b" }}
                minTickGap={24}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748b" }}
                domain={domain ?? ["auto", "auto"]}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "0.75rem",
                  borderColor: "#cbd5e1",
                  fontSize: "12px",
                }}
                formatter={(value) => {
                  if (value === null || value === undefined) {
                    return ["Tidak tersedia", title];
                  }
                  const num = Number(value);
                  return [
                    `${num.toFixed(dataKey === "tds" ? 0 : 2)} ${unit === "pH" ? "" : unit}`.trim(),
                    title,
                  ];
                }}
                labelFormatter={(label) => `Waktu ukur: ${label} WIB`}
              />
              {minRef !== undefined && (
                <ReferenceLine
                  y={minRef}
                  stroke="#f59e0b"
                  strokeDasharray="4 4"
                  label={{
                    value: `Min ${minRef}`,
                    position: "insideBottomLeft",
                    fontSize: 10,
                    fill: "#b45309",
                  }}
                />
              )}
              {maxRef !== undefined && (
                <ReferenceLine
                  y={maxRef}
                  stroke="#ef4444"
                  strokeDasharray="4 4"
                  label={{
                    value: `Maks ${maxRef}`,
                    position: "insideTopLeft",
                    fontSize: 10,
                    fill: "#b91c1c",
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey={dataKey}
                stroke={color}
                strokeWidth={2.25}
                dot={{ r: 3, fill: color, strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export function ParameterCharts({
  readings,
  monitoringRanges,
}: {
  readings: ReadingItem[];
  monitoringRanges?: MonitoringRanges;
}) {
  const [viewMode, setViewMode] = useState<"both" | "charts" | "table">("both");
  const chartData = useMemo(() => buildChartSeries(readings), [readings]);
  const hasGap = useMemo(() => chartData.some((p) => p.isGap), [chartData]);
  const hasFallbackTime = useMemo(
    () => readings.some((r) => r.timeSource === "server_fallback"),
    [readings],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          {hasGap && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5" />
              Terdapat celah waktu (&gt;25 dtk) — titik hilang tidak diinterpolasi
            </span>
          )}
          {hasFallbackTime && (
            <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-sky-800">
              Sebagian data memakai waktu terima server (perkiraan)
            </span>
          )}
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <Button
            type="button"
            variant={viewMode === "both" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setViewMode("both")}
          >
            Grafik & Tabel
          </Button>
          <Button
            type="button"
            variant={viewMode === "charts" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setViewMode("charts")}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Grafik
          </Button>
          <Button
            type="button"
            variant={viewMode === "table" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setViewMode("table")}
          >
            <TableIcon className="h-3.5 w-3.5" />
            Tabel
          </Button>
        </div>
      </div>

      {(viewMode === "both" || viewMode === "charts") && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SingleParamChart
            title="Derajat Keasaman (pH)"
            unit="pH"
            dataKey="ph"
            color="#0d7377"
            data={chartData}
            minRef={monitoringRanges?.phMin}
            maxRef={monitoringRanges?.phMax}
            domain={[0, 14]}
          />
          <SingleParamChart
            title="Total Padatan Terlarut (TDS)"
            unit="ppm"
            dataKey="tds"
            color="#0284c7"
            data={chartData}
            minRef={monitoringRanges?.tdsMin}
            maxRef={monitoringRanges?.tdsMax}
          />
          <SingleParamChart
            title="Suhu Air"
            unit="°C"
            dataKey="temperature"
            color="#d97706"
            data={chartData}
            minRef={monitoringRanges?.tempMin}
            maxRef={monitoringRanges?.tempMax}
          />
        </div>
      )}

      {(viewMode === "both" || viewMode === "table") && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h4 className="text-sm font-semibold text-slate-900">
              Tabel Pembacaan Numerik ({readings.length} baris unik)
            </h4>
            <span className="text-xs text-slate-500">
              Urutan waktu ukur (WIB) · Aksesibel keyboard
            </span>
          </div>
          {readings.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada pembacaan yang diterima pada sesi ini.
            </div>
          ) : (
            <div
              className="max-h-96 overflow-auto focus:outline-none focus:ring-2 focus:ring-teal-600"
              tabIndex={0}
              role="region"
              aria-label="Tabel pembacaan sensor sesi"
            >
              <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr className="border-b border-slate-200">
                    <th className="px-3 py-2.5 font-semibold">Seq</th>
                    <th className="px-3 py-2.5 font-semibold">Waktu Ukur</th>
                    <th className="px-3 py-2.5 font-semibold">Waktu Terima</th>
                    <th className="px-3 py-2.5 font-semibold">pH</th>
                    <th className="px-3 py-2.5 font-semibold">TDS (ppm)</th>
                    <th className="px-3 py-2.5 font-semibold">Suhu (°C)</th>
                    <th className="px-3 py-2.5 font-semibold">Status Kualitas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...readings].reverse().map((r) => (
                    <tr
                      key={r._id}
                      className="hover:bg-slate-50/80 focus-within:bg-teal-50/40"
                    >
                      <td className="px-3 py-2 font-mono text-slate-600 tabular-nums">
                        #{r.seq}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-800 tabular-nums">
                        {formatWibTime(r.measuredAt)}
                        {r.timeSource === "server_fallback" && (
                          <span
                            className="ml-1.5 rounded bg-sky-100 px-1 py-0.5 text-[10px] text-sky-800"
                            title="Waktu terima dipakai sebagai perkiraan"
                          >
                            est.
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-500 tabular-nums">
                        {formatWibTime(r.receivedAt)}
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-teal-800 tabular-nums">
                        {r.quality.ph === "valid" ||
                        r.quality.ph === "out_of_sensor_range"
                          ? formatNumber(r.ph, 2)
                          : "—"}
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-sky-800 tabular-nums">
                        {r.quality.tds === "valid" ||
                        r.quality.tds === "out_of_sensor_range"
                          ? formatNumber(r.tdsPpm, 0)
                          : "—"}
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-amber-800 tabular-nums">
                        {r.quality.temperature === "valid" ||
                        r.quality.temperature === "out_of_sensor_range"
                          ? formatNumber(r.temperatureC, 1)
                          : "—"}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {r.quality.ph === "valid" &&
                          r.quality.tds === "valid" &&
                          r.quality.temperature === "valid" ? (
                            <QualityBadge quality="valid" />
                          ) : (
                            <>
                              {r.quality.ph !== "valid" && (
                                <span className="inline-flex items-center gap-1">
                                  <span className="text-[10px] font-semibold text-slate-500">
                                    pH:
                                  </span>
                                  <QualityBadge quality={r.quality.ph} />
                                </span>
                              )}
                              {r.quality.tds !== "valid" && (
                                <span className="inline-flex items-center gap-1">
                                  <span className="text-[10px] font-semibold text-slate-500">
                                    TDS:
                                  </span>
                                  <QualityBadge quality={r.quality.tds} />
                                </span>
                              )}
                              {r.quality.temperature !== "valid" && (
                                <span className="inline-flex items-center gap-1">
                                  <span className="text-[10px] font-semibold text-slate-500">
                                    Suhu:
                                  </span>
                                  <QualityBadge quality={r.quality.temperature} />
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
