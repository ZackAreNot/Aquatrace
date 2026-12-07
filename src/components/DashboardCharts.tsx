import { useState } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import type { Doc } from "../../convex/_generated/dataModel";
import { formatWibDateTime, formatWibTime } from "@/lib/utils";

type Session = Doc<"samplingSessions">;

const SOURCE_COLORS = { physical: "#254f73", simulated: "#50a3c7" };
const OUTCOMES = [
  { label: "Selesai", color: "#265677", states: ["completed"] },
  { label: "Berjalan", color: "#58adc7", states: ["pending", "active", "finishing"] },
  { label: "Terputus", color: "#e5ac6b", states: ["disconnected"] },
  { label: "Gagal", color: "#c77066", states: ["failed"] },
];
const PARAMETERS = [
  { key: "ph", label: "pH", digits: 2 },
  { key: "tds", label: "TDS", digits: 0 },
  { key: "temperature", label: "Suhu", digits: 1 },
] as const;

const tick = { fontSize: 10, fill: "#506b7c" };
const tooltipStyle = { border: 0, borderRadius: 10, fontSize: 12, boxShadow: "0 5px 24px #173d5725" };
const shortDate = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short" });

function EmptyPlot({ children }: { children: string }) {
  return <div className="empty-plot"><span>{children}</span></div>;
}

export function DashboardCharts({ sessions }: { sessions: Session[] | undefined }) {
  const [parameter, setParameter] = useState<(typeof PARAMETERS)[number]>(PARAMETERS[0]);
  const unit = parameter.key === "tds" ? "ppm" : parameter.key === "temperature" ? "°C" : "pH";
  const recent = sessions ?? [];
  const chartRows = recent
    .filter((s) => s.status === "completed" && s.summary)
    .slice(0, 6)
    .reverse()
    .map((s) => {
      const result = s.summary!;
      return {
        code: s.sessionCode,
        dateLabel: shortDate.format(s.startedAt),
        timeLabel: formatWibTime(s.startedAt).slice(0, 5),
        caption: `${s.locationSnapshot.name} · ${s.sessionCode} · ${s.isSimulated ? "Simulasi" : "Fisik"} · ${formatWibDateTime(s.startedAt)}`,
        physical: s.isSimulated ? null : result.totalReadings,
        simulated: s.isSimulated ? result.totalReadings : null,
        min: result[parameter.key].min,
        max: result[parameter.key].max,
      };
    });
  const hasRange = chartRows.some((row) => row.min !== null && row.max !== null);
  const hasSimulated = chartRows.some((row) => row.simulated !== null);
  const scope = chartRows.length
    ? `${chartRows.length} sesi selesai${hasSimulated ? " · termasuk simulasi" : " · perangkat fisik"}`
    : "Sesi selesai";
  const counts = OUTCOMES.map((group) => ({
    ...group,
    count: recent.filter((s) => group.states.includes(s.status)).length,
  }));
  let cumulative = 0;
  const ringStops = counts.map(({ color, count }) => {
    const start = cumulative;
    cumulative += recent.length ? count / recent.length * 100 : 0;
    return `${color} ${start}% ${cumulative}%`;
  });
  function chartLabel(code: unknown) {
    return chartRows.find((row) => row.code === code)?.caption ?? String(code);
  }
  const sameDay = chartRows.every((row) => row.dateLabel === chartRows[0]?.dateLabel);
  function chartTick(code: string) {
    const row = chartRows.find((entry) => entry.code === code);
    return (sameDay ? row?.timeLabel : row?.dateLabel) ?? code;
  }

  return (
    <>
      <section className="desk-panel activity-panel" aria-labelledby="chart-volume">
        <div className="panel-heading">
          <h2 id="chart-volume">Volume sampling</h2>
          <p>Paket data per sesi selesai</p>
        </div>
        <div className="panel-plot">
          {chartRows.length ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={chartRows} margin={{ top: 8, right: 2, left: 0, bottom: 0 }} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="#e6edef" strokeDasharray="2 4" />
                <XAxis dataKey="code" tickFormatter={chartTick} tick={tick} axisLine={false} tickLine={false} height={23} minTickGap={3} />
                <YAxis tick={tick} tickLine={false} axisLine={false} width={26} allowDecimals={false} tickCount={4} />
                <Tooltip labelFormatter={chartLabel} contentStyle={tooltipStyle} cursor={{ fill: "#eaf3f7" }} />
                <Bar name="Fisik" dataKey="physical" stackId="source" maxBarSize={10} fill={SOURCE_COLORS.physical} radius={[4,4,0,0]} isAnimationActive={false} />
                <Bar name="Simulasi" dataKey="simulated" stackId="source" maxBarSize={10} fill={SOURCE_COLORS.simulated} radius={[4,4,0,0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          ) : <EmptyPlot>{sessions ? "Belum ada sesi selesai" : "Memuat sesi…"}</EmptyPlot>}
        </div>
        <div className="chart-legend">
          <span><i style={{ backgroundColor: SOURCE_COLORS.physical }} />Fisik</span>
          <span><i style={{ backgroundColor: SOURCE_COLORS.simulated }} />Simulasi</span>
        </div>
      </section>

      <section className="desk-panel share-panel" aria-labelledby="chart-share">
        <div className="panel-heading">
          <h2 id="chart-share">Status sesi</h2>
          <p>Distribusi sesi terbaru</p>
        </div>
        <div className="session-ring" aria-hidden="true"
          style={recent.length ? { backgroundImage: `conic-gradient(${ringStops.join(", ")})` } : undefined}>
          <div><strong>{sessions ? recent.length : "—"}</strong><span>sesi</span></div>
        </div>
        <ul className="ring-legend" aria-label="Jumlah sesi per status">
          {counts.map(({ label, color, count }) => (
            <li key={label}><i style={{ backgroundColor: color }} />{label}<b>{sessions ? count : "—"}</b></li>
          ))}
        </ul>
      </section>

      <section className="desk-panel trend-panel" aria-labelledby="chart-trend">
        <div className="panel-title-row">
          <div className="panel-heading">
            <h2 id="chart-trend">Tren pengukuran</h2>
            <p>{scope}</p>
          </div>
          <div className="parameter-switch" role="group" aria-label="Parameter grafik">
            {PARAMETERS.map((option) => (
              <button key={option.key} type="button" aria-pressed={parameter.key === option.key} onClick={() => setParameter(option)}>
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="panel-plot">
          {hasRange ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={chartRows} margin={{ top: 8, right: 10, left: 0, bottom: 0 }} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="#e6edef" strokeDasharray="2 4" />
                <XAxis dataKey="code" tickFormatter={chartTick} tick={tick} tickLine={false} axisLine={false} minTickGap={5} height={24} />
                <YAxis domain={["auto","auto"]} tick={tick} width={34} axisLine={false} tickLine={false} tickCount={4} />
                <Tooltip labelFormatter={chartLabel} contentStyle={tooltipStyle}
                  formatter={(v, name) => [`${Number(v).toFixed(parameter.digits)} ${unit}`, name]}
                />
                <Area name="Maksimum" type="monotone" dataKey="max" stroke="#3c9bbd" fill="#7ac2d9" fillOpacity={0.18} strokeWidth={2.4} dot={{ r: 2.8, fill: "#3c9bbd", stroke: "#fff", strokeWidth: 1 }} isAnimationActive={false} connectNulls={false} />
                <Area name="Minimum" type="monotone" dataKey="min" stroke="#254f73" fill="#5b86a1" fillOpacity={0.10} strokeWidth={2.2} dot={{ r: 2.6, fill: "#254f73", stroke: "#fff", strokeWidth: 1 }} isAnimationActive={false} connectNulls={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <EmptyPlot>{sessions ? `Belum ada nilai ${parameter.label} yang valid` : "Memuat pengukuran…"}</EmptyPlot>}
        </div>
        <div className="chart-legend line-legend">
          <span><i style={{ backgroundColor: "#254f73" }} />Minimum</span>
          <span><i style={{ backgroundColor: "#3c9bbd" }} />Maksimum</span>
          <small>Satuan {unit}</small>
        </div>
      </section>
    </>
  );
}
