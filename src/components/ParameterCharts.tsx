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
import { AlertTriangle } from "lucide-react";
import { formatNumber, formatWibTime } from "@/lib/utils";
import { QualityBadge } from "@/components/ui/status-badges";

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

function SingleParamChart({
  title,
  unit,
  dataKey,
  color,
  data,
  minRef,
  maxRef,
  domain,
}: {
  title: string;
  unit: string;
  dataKey: "ph" | "tds" | "temperature";
  color: string;
  data: ChartPoint[];
  minRef?: number;
  maxRef?: number;
  domain?: [number | "auto", number | "auto"];
}) {
  const validPoints = data.filter((d) => d[dataKey] !== null);

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200/75 bg-white p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900">
          {title}{" "}
          <span className="font-normal text-slate-400">({unit})</span>
        </h4>
        {(minRef !== undefined || maxRef !== undefined) && (
          <span className="font-mono text-[11px] text-slate-400">
            {minRef ?? "—"}–{maxRef ?? "—"}
          </span>
        )}
      </div>

      {validPoints.length === 0 ? (
        <div className="flex h-44 items-center justify-center text-xs text-slate-400">
          Belum ada data valid
        </div>
      ) : (
        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 6, right: 8, left: -16, bottom: 2 }}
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
                minTickGap={24}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                domain={domain ?? ["auto", "auto"]}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "0.75rem",
                  borderColor: "#e2e8f0",
                  boxShadow: "0 8px 20px -6px rgb(15 23 42 / 0.1)",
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
                labelFormatter={(label) => `${label} WIB`}
              />
              {minRef !== undefined && (
                <ReferenceLine
                  y={minRef}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                />
              )}
              {maxRef !== undefined && (
                <ReferenceLine
                  y={maxRef}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                />
              )}
              <Line
                type="monotone"
                dataKey={dataKey}
                stroke={color}
                strokeWidth={2}
                dot={{ r: 2.5, fill: color, strokeWidth: 0 }}
                activeDot={{ r: 4.5 }}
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
  const [tab, setTab] = useState<"charts" | "table">("charts");
  const chartData = useMemo(() => buildChartSeries(readings), [readings]);
  const hasGap = useMemo(() => chartData.some((p) => p.isGap), [chartData]);
  const hasFallbackTime = useMemo(
    () => readings.some((r) => r.timeSource === "server_fallback"),
    [readings],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab("charts")}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
              tab === "charts"
                ? "bg-white text-blue-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Grafik
          </button>
          <button
            type="button"
            onClick={() => setTab("table")}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors cursor-pointer ${
              tab === "table"
                ? "bg-white text-blue-700 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tabel ({readings.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
          {hasGap && (
            <span className="inline-flex items-center gap-1 text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5" />
              Celah waktu terlihat (tanpa interpolasi)
            </span>
          )}
          {hasFallbackTime && (
            <span className="text-blue-700">
              Sebagian memakai waktu terima server
            </span>
          )}
        </div>
      </div>

      {tab === "charts" ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SingleParamChart
            title="pH Air"
            unit="pH"
            dataKey="ph"
            color="#2563eb"
            data={chartData}
            minRef={monitoringRanges?.phMin}
            maxRef={monitoringRanges?.phMax}
            domain={[0, 14]}
          />
          <SingleParamChart
            title="TDS"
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
            color="#1e40af"
            data={chartData}
            minRef={monitoringRanges?.tempMin}
            maxRef={monitoringRanges?.tempMax}
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/75 bg-white">
          {readings.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              Belum ada pembacaan yang masuk.
            </div>
          ) : (
            <div
              className="max-h-96 overflow-auto focus:outline-none focus:ring-2 focus:ring-blue-500"
              tabIndex={0}
              role="region"
              aria-label="Tabel pembacaan sensor sesi"
            >
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead className="sticky top-0 border-b border-slate-100 bg-slate-50/90 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-medium">Seq</th>
                    <th className="px-4 py-3 font-medium">Waktu Ukur</th>
                    <th className="px-4 py-3 font-medium">Waktu Terima</th>
                    <th className="px-4 py-3 font-medium">pH</th>
                    <th className="px-4 py-3 font-medium">TDS (ppm)</th>
                    <th className="px-4 py-3 font-medium">Suhu (°C)</th>
                    <th className="px-4 py-3 font-medium">Kualitas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...readings].reverse().map((r) => (
                    <tr key={r._id} className="hover:bg-blue-50/30">
                      <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">
                        #{r.seq}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-800 tabular-nums">
                        {formatWibTime(r.measuredAt)}
                        {r.timeSource === "server_fallback" && (
                          <span className="ml-1.5 text-[10px] text-blue-600">
                            est.
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-slate-400 tabular-nums">
                        {formatWibTime(r.receivedAt)}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-medium text-slate-900 tabular-nums">
                        {r.quality.ph === "valid" ||
                        r.quality.ph === "out_of_sensor_range"
                          ? formatNumber(r.ph, 2)
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-medium text-slate-900 tabular-nums">
                        {r.quality.tds === "valid" ||
                        r.quality.tds === "out_of_sensor_range"
                          ? formatNumber(r.tdsPpm, 0)
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-medium text-slate-900 tabular-nums">
                        {r.quality.temperature === "valid" ||
                        r.quality.temperature === "out_of_sensor_range"
                          ? formatNumber(r.temperatureC, 1)
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5">
                        {r.quality.ph === "valid" &&
                        r.quality.tds === "valid" &&
                        r.quality.temperature === "valid" ? (
                          <QualityBadge quality="valid" />
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {r.quality.ph !== "valid" && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                pH <QualityBadge quality={r.quality.ph} />
                              </span>
                            )}
                            {r.quality.tds !== "valid" && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                TDS <QualityBadge quality={r.quality.tds} />
                              </span>
                            )}
                            {r.quality.temperature !== "valid" && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                Suhu{" "}
                                <QualityBadge quality={r.quality.temperature} />
                              </span>
                            )}
                          </div>
                        )}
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
