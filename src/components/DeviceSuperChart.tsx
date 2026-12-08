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
import { SimulationBadge } from "@/components/ui/status-badges";
import { formatNumber, formatWibTime } from "@/lib/utils";

type ParamKey = "ph" | "tds" | "temperature";

export interface SuperChartReading {
  _id: string;
  seq: number;
  measuredAt: number;
  ph: number | null;
  tdsPpm: number | null;
  temperatureC: number | null;
  quality: {
    ph: string;
    tds: string;
    temperature: string;
  };
}

export interface SuperChartMonitoringRanges {
  phMin?: number;
  phMax?: number;
  tdsMin?: number;
  tdsMax?: number;
  tempMin?: number;
  tempMax?: number;
}

const PARAM_CONFIG: Record<
  ParamKey,
  {
    label: string;
    shortLabel: string;
    unit: string;
    digits: number;
    color: string;
    fill: string;
  }
> = {
  ph: {
    label: "pH Air",
    shortLabel: "pH",
    unit: "pH",
    digits: 2,
    color: "#254f73",
    fill: "#5b86a1",
  },
  tds: {
    label: "TDS",
    shortLabel: "TDS",
    unit: "ppm",
    digits: 0,
    color: "#3c9bbd",
    fill: "#7ac2d9",
  },
  temperature: {
    label: "Suhu Air",
    shortLabel: "Suhu",
    unit: "°C",
    digits: 1,
    color: "#c78a44",
    fill: "#e5ac6b",
  },
};

const tickStyle = { fontSize: 10, fill: "#506b7c" };
const tooltipStyle = {
  border: 0,
  borderRadius: 12,
  fontSize: 12,
  boxShadow: "0 5px 24px #173d5725",
};

export function DeviceSuperChart({
  readings,
  monitoringRanges,
  sessionLabel,
  isLive,
  isSimulated,
}: {
  readings?: SuperChartReading[] | null;
  monitoringRanges?: SuperChartMonitoringRanges | null;
  sessionLabel: string | null;
  isLive: boolean;
  isSimulated: boolean;
}) {
  const safeReadings = Array.isArray(readings) ? readings : [];
  const [param, setParam] = useState<ParamKey>("ph");
  const cfg = PARAM_CONFIG[param];

  const { chartData, stats } = useMemo(() => {
    const rows: Array<{
      seq: number;
      timeLabel: string;
      value: number | null;
    }> = [];
    let last: number | null = null;
    let min: number | null = null;
    let max: number | null = null;
    let validCount = 0;

    for (const r of safeReadings) {
      let val: number | null = null;
      if (param === "ph" && r.quality?.ph === "valid") val = r.ph;
      if (param === "tds" && r.quality?.tds === "valid") val = r.tdsPpm;
      if (param === "temperature" && r.quality?.temperature === "valid") {
        val = r.temperatureC;
      }

      if (val !== null && Number.isFinite(val)) {
        last = val;
        validCount += 1;
        if (min === null || val < min) min = val;
        if (max === null || val > max) max = val;
      }

      rows.push({
        seq: r.seq,
        timeLabel: formatWibTime(r.measuredAt),
        value: val,
      });
    }

    return {
      chartData: rows,
      stats: { last, min, max, total: safeReadings.length, validCount },
    };
  }, [safeReadings, param]);

  const minRef =
    param === "ph"
      ? monitoringRanges?.phMin
      : param === "tds"
        ? monitoringRanges?.tdsMin
        : monitoringRanges?.tempMin;
  const maxRef =
    param === "ph"
      ? monitoringRanges?.phMax
      : param === "tds"
        ? monitoringRanges?.tdsMax
        : monitoringRanges?.tempMax;

  return (
    <section
      className="page-panel flex h-full flex-col gap-4"
      aria-labelledby="superchart-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="superchart-title"
              className="text-sm font-extrabold tracking-tight text-[#17394c]"
            >
              Grafik Telemetri Perangkat
            </h2>
            {isLive && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dff0f4] px-2 py-0.5 text-[10px] font-bold text-[#1f556e]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#3c9bbd]" />
                Live
              </span>
            )}
            <SimulationBadge isSimulated={isSimulated} />
          </div>
          <p className="truncate text-xs text-[#526b79]">
            {sessionLabel ?? "Belum ada riwayat paket telemetri untuk perangkat ini"}
          </p>
        </div>

        <div
          className="pill-switch pill-switch-light"
          role="group"
          aria-label="Pilih parameter grafik telemetri"
        >
          {(["ph", "tds", "temperature"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={param === key}
              onClick={() => setParam(key)}
              className="!px-3 !py-1 !text-[11px]"
            >
              {PARAM_CONFIG[key].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f4f9fa] px-3.5 py-2.5 sm:grid-cols-4">
        <div>
          <span className="block text-[10px] font-semibold text-[#6b8492]">
            Terakhir
          </span>
          <span className="font-mono text-sm font-bold text-[#17394c] tabular-nums">
            {stats.last !== null
              ? `${formatNumber(stats.last, cfg.digits)} ${cfg.unit}`
              : "--"}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold text-[#6b8492]">
            Min
          </span>
          <span className="font-mono text-sm font-bold text-[#17394c] tabular-nums">
            {stats.min !== null ? formatNumber(stats.min, cfg.digits) : "--"}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold text-[#6b8492]">
            Maks
          </span>
          <span className="font-mono text-sm font-bold text-[#17394c] tabular-nums">
            {stats.max !== null ? formatNumber(stats.max, cfg.digits) : "--"}
          </span>
        </div>
        <div>
          <span className="block text-[10px] font-semibold text-[#6b8492]">
            Paket
          </span>
          <span className="font-mono text-sm font-bold text-[#17394c] tabular-nums">
            {stats.validCount}/{stats.total}
          </span>
        </div>
      </div>

      <div className="min-h-[224px] flex-1">
        {stats.validCount === 0 ? (
          <div className="h-56">
            <div className="empty-plot">
              <span>
                {safeReadings.length === 0
                  ? "Belum ada paket telemetri sesi. Mulai sesi sampling untuk memantau grafik langsung."
                  : `Belum ada pembacaan ${cfg.label} yang valid.`}
              </span>
            </div>
          </div>
        ) : (
          <div className="h-56 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={chartData}
                margin={{ top: 8, right: 10, left: -12, bottom: 2 }}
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
                  domain={param === "ph" ? [0, 14] : ["auto", "auto"]}
                  tickCount={5}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(val) => {
                    if (val === null || val === undefined) {
                      return ["Tidak tersedia", cfg.label];
                    }
                    return [
                      `${Number(val).toFixed(cfg.digits)} ${cfg.unit}`,
                      cfg.label,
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
                  dataKey="value"
                  stroke={cfg.color}
                  fill={cfg.fill}
                  fillOpacity={0.18}
                  strokeWidth={2.4}
                  dot={{
                    r: 2.8,
                    fill: cfg.color,
                    stroke: "#ffffff",
                    strokeWidth: 1.1,
                  }}
                  activeDot={{ r: 4.5 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}
