import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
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

const tickStyle = { fontSize: 10, fill: "#506b7c" };
const tooltipStyle = {
  border: 0,
  borderRadius: 12,
  fontSize: 12,
  boxShadow: "0 5px 24px #173d5725",
};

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
  fill,
  data,
  minRef,
  maxRef,
  domain,
}: {
  title: string;
  unit: string;
  dataKey: "ph" | "tds" | "temperature";
  color: string;
  fill: string;
  data: ChartPoint[];
  minRef?: number;
  maxRef?: number;
  domain?: [number | "auto", number | "auto"];
}) {
  const validPoints = data.filter((d) => d[dataKey] !== null);

  return (
    <div className="page-panel flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-sm font-extrabold tracking-tight text-[#17394c]">
          {title}{" "}
          <span className="font-semibold text-[#526b79]">({unit})</span>
        </h4>
        {(minRef !== undefined || maxRef !== undefined) && (
          <span className="rounded-full bg-[#eaf2f4] px-2 py-0.5 font-mono text-[10px] font-medium text-[#3d5d6e]">
            {minRef ?? "—"}–{maxRef ?? "—"}
          </span>
        )}
      </div>

      {validPoints.length === 0 ? (
        <div className="h-44">
          <div className="empty-plot">
            <span>Belum ada data valid</span>
          </div>
        </div>
      ) : (
        <div className="h-48 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={data}
              margin={{ top: 8, right: 8, left: -14, bottom: 2 }}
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
                minTickGap={24}
              />
              <YAxis
                tick={tickStyle}
                axisLine={false}
                tickLine={false}
                domain={domain ?? ["auto", "auto"]}
                tickCount={4}
              />
              <Tooltip
                contentStyle={tooltipStyle}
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
                  stroke="#90a8b4"
                  strokeDasharray="4 4"
                />
              )}
              {maxRef !== undefined && (
                <ReferenceLine
                  y={maxRef}
                  stroke="#90a8b4"
                  strokeDasharray="4 4"
                />
              )}
              <Area
                type="monotone"
                dataKey={dataKey}
                stroke={color}
                fill={fill}
                fillOpacity={0.16}
                strokeWidth={2.2}
                dot={{ r: 2.6, fill: color, stroke: "#fff", strokeWidth: 1 }}
                activeDot={{ r: 4.5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </AreaChart>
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
    <div className="space-y-3.5">
      <div className="page-toolbar">
        <div
          className="pill-switch"
          role="group"
          aria-label="Tampilan data pembacaan"
        >
          <button
            type="button"
            aria-pressed={tab === "charts"}
            onClick={() => setTab("charts")}
          >
            Grafik
          </button>
          <button
            type="button"
            aria-pressed={tab === "table"}
            onClick={() => setTab("table")}
          >
            Tabel ({readings.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#526b79]">
          {hasGap && (
            <span className="inline-flex items-center gap-1.5 text-[#6d4e24]">
              <AlertTriangle className="h-3.5 w-3.5 text-[#d6964b]" />
              Celah waktu terlihat (tanpa interpolasi)
            </span>
          )}
          {hasFallbackTime && (
            <span className="text-[#24566d]">
              Sebagian memakai waktu terima server
            </span>
          )}
        </div>
      </div>

      {tab === "charts" ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <SingleParamChart
            title="pH Air"
            unit="pH"
            dataKey="ph"
            color="#254f73"
            fill="#5b86a1"
            data={chartData}
            minRef={monitoringRanges?.phMin}
            maxRef={monitoringRanges?.phMax}
            domain={[0, 14]}
          />
          <SingleParamChart
            title="TDS"
            unit="ppm"
            dataKey="tds"
            color="#3c9bbd"
            fill="#7ac2d9"
            data={chartData}
            minRef={monitoringRanges?.tdsMin}
            maxRef={monitoringRanges?.tdsMax}
          />
          <SingleParamChart
            title="Suhu Air"
            unit="°C"
            dataKey="temperature"
            color="#c78a44"
            fill="#e5ac6b"
            data={chartData}
            minRef={monitoringRanges?.tempMin}
            maxRef={monitoringRanges?.tempMax}
          />
        </div>
      ) : (
        <div className="page-panel-flush">
          {readings.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#526b79]">
              Belum ada pembacaan yang masuk.
            </div>
          ) : (
            <div
              className="aqua-table-wrap max-h-96 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3c9bbd]"
              tabIndex={0}
              role="region"
              aria-label="Tabel pembacaan sensor sesi"
            >
              <table className="aqua-table min-w-[680px]">
                <thead>
                  <tr>
                    <th scope="col">Seq</th>
                    <th scope="col">Waktu ukur</th>
                    <th scope="col">Waktu terima</th>
                    <th scope="col">pH</th>
                    <th scope="col">TDS (ppm)</th>
                    <th scope="col">Suhu (°C)</th>
                    <th scope="col">Kualitas</th>
                  </tr>
                </thead>
                <tbody>
                  {[...readings].reverse().map((r) => (
                    <tr key={r._id}>
                      <td className="font-mono text-[#526b79] tabular-nums">
                        #{r.seq}
                      </td>
                      <td className="font-mono font-medium tabular-nums">
                        {formatWibTime(r.measuredAt)}
                        {r.timeSource === "server_fallback" && (
                          <span className="ml-1.5 text-[10px] text-[#226381]">
                            est.
                          </span>
                        )}
                      </td>
                      <td className="font-mono text-[#6b8492] tabular-nums">
                        {formatWibTime(r.receivedAt)}
                      </td>
                      <td className="font-mono font-semibold tabular-nums">
                        {r.quality.ph === "valid" ||
                        r.quality.ph === "out_of_sensor_range"
                          ? formatNumber(r.ph, 2)
                          : "—"}
                      </td>
                      <td className="font-mono font-semibold tabular-nums">
                        {r.quality.tds === "valid" ||
                        r.quality.tds === "out_of_sensor_range"
                          ? formatNumber(r.tdsPpm, 0)
                          : "—"}
                      </td>
                      <td className="font-mono font-semibold tabular-nums">
                        {r.quality.temperature === "valid" ||
                        r.quality.temperature === "out_of_sensor_range"
                          ? formatNumber(r.temperatureC, 1)
                          : "—"}
                      </td>
                      <td>
                        {r.quality.ph === "valid" &&
                        r.quality.tds === "valid" &&
                        r.quality.temperature === "valid" ? (
                          <QualityBadge quality="valid" />
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {r.quality.ph !== "valid" && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-[#526b79]">
                                pH <QualityBadge quality={r.quality.ph} />
                              </span>
                            )}
                            {r.quality.tds !== "valid" && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-[#526b79]">
                                TDS <QualityBadge quality={r.quality.tds} />
                              </span>
                            )}
                            {r.quality.temperature !== "valid" && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-[#526b79]">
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
