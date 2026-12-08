import { Sliders } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SensorHealthBadge } from "@/components/ui/status-badges";
import { formatNumber, formatWibDate } from "@/lib/utils";

export interface DeviceGaugeCardProps {
  channelCode: string;
  label: string;
  unit: string;
  value: number | null;
  digits: number;
  scaleMin: number;
  scaleMax: number;
  color: string;
  trackTint: string;
  health: "ok" | "fault" | "unknown";
  quality?: string;
  rangeMin?: number;
  rangeMax?: number;
  sessionMin?: number | null;
  sessionMax?: number | null;
  rawMv?: number | null;
  calibration?: {
    calibratedAt: number;
    reference: string;
    deviationNote: string;
  } | null;
  canOperate: boolean;
  onCalibrate: () => void;
}

const START_ANGLE = 135;
const END_ANGLE = 405;
const TOTAL_SWEEP = END_ANGLE - START_ANGLE;
const CX = 110;
const CY = 96;
const RADIUS = 74;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function clampRatio(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

export function DeviceGaugeCard({
  channelCode,
  label,
  unit,
  value,
  digits,
  scaleMin,
  scaleMax,
  color,
  trackTint,
  health,
  quality,
  rangeMin,
  rangeMax,
  sessionMin,
  sessionMax,
  rawMv,
  calibration,
  canOperate,
  onCalibrate,
}: DeviceGaugeCardProps) {
  const hasValue = value !== null && Number.isFinite(value);
  const isFault = quality === "fault" || health === "fault";
  const isOutOfSensorRange = quality === "out_of_sensor_range";
  const isOutOfMonitoringRange =
    hasValue &&
    ((rangeMin !== undefined && value < rangeMin) ||
      (rangeMax !== undefined && value > rangeMax));

  const activeColor = isFault
    ? "#c77066"
    : isOutOfSensorRange || isOutOfMonitoringRange
      ? "#d6964b"
      : color;

  const valueRatio = hasValue ? clampRatio(value, scaleMin, scaleMax) : 0;
  const valueAngle = START_ANGLE + valueRatio * TOTAL_SWEEP;
  const tipPos = hasValue
    ? polarToCartesian(CX, CY, RADIUS, valueAngle)
    : null;

  const hasMonitoringBand = rangeMin !== undefined || rangeMax !== undefined;
  const bandMinRatio = clampRatio(rangeMin ?? scaleMin, scaleMin, scaleMax);
  const bandMaxRatio = clampRatio(rangeMax ?? scaleMax, scaleMin, scaleMax);
  const bandStartAngle = START_ANGLE + bandMinRatio * TOTAL_SWEEP;
  const bandEndAngle = START_ANGLE + bandMaxRatio * TOTAL_SWEEP;

  const trackPath = describeArc(CX, CY, RADIUS, START_ANGLE, END_ANGLE);
  const bandPath =
    hasMonitoringBand && bandEndAngle - bandStartAngle > 1
      ? describeArc(CX, CY, RADIUS, bandStartAngle, bandEndAngle)
      : null;
  const valuePath =
    hasValue && valueAngle - START_ANGLE > 0.5
      ? describeArc(CX, CY, RADIUS, START_ANGLE, valueAngle)
      : null;

  let statusPillLabel = "Standby";
  let statusPillClass = "bg-[#e9f0f3] text-[#4c6573]";
  if (isFault) {
    statusPillLabel = "Gangguan";
    statusPillClass = "bg-[#fae4dc] text-[#7c3c33]";
  } else if (isOutOfSensorRange || isOutOfMonitoringRange) {
    statusPillLabel = "Di luar rentang";
    statusPillClass = "bg-[#f4e4c8] text-[#6d4e24]";
  } else if (hasValue) {
    statusPillLabel = "Normal";
    statusPillClass = "bg-[#d7e9df] text-[#285148]";
  }

  const ariaSummary = hasValue
    ? `${label} ${formatNumber(value, digits)} ${unit}, rentang skala ${scaleMin} sampai ${scaleMax}, status ${statusPillLabel.toLowerCase()}`
    : `${label} belum ada pembacaan, rentang skala ${scaleMin} sampai ${scaleMax}`;

  return (
    <article className="gauge-card">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="rounded-md bg-[#eaf2f4] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#3d5d6e]">
            {channelCode}
          </span>
          <h3 className="truncate text-sm font-extrabold tracking-tight text-[#17394c]">
            {label}
          </h3>
        </div>
        <SensorHealthBadge health={health} />
      </div>

      <div className="gauge-svg-wrap">
        <svg
          viewBox="0 0 220 156"
          className="h-auto w-full max-w-[232px]"
          role="img"
          aria-label={ariaSummary}
        >
          <path
            d={trackPath}
            fill="none"
            stroke="#e6eff2"
            strokeWidth={12}
            strokeLinecap="round"
          />
          {bandPath && (
            <path
              d={bandPath}
              fill="none"
              stroke={trackTint}
              strokeWidth={12}
              strokeLinecap="round"
            />
          )}
          {valuePath && (
            <path
              d={valuePath}
              fill="none"
              stroke={activeColor}
              strokeWidth={12}
              strokeLinecap="round"
              className="gauge-value-arc"
            />
          )}
          {tipPos && (
            <circle
              cx={tipPos.x}
              cy={tipPos.y}
              r={4.2}
              fill="#ffffff"
              stroke={activeColor}
              strokeWidth={2.5}
            />
          )}
          <text
            x={42}
            y={149}
            textAnchor="end"
            className="fill-[#6b8492] font-mono text-[10px] font-medium"
          >
            {scaleMin}
          </text>
          <text
            x={178}
            y={149}
            textAnchor="start"
            className="fill-[#6b8492] font-mono text-[10px] font-medium"
          >
            {scaleMax}
          </text>
        </svg>

        <div className="gauge-readout" aria-hidden="true">
          <p className="font-mono text-[1.85rem] leading-none font-bold tracking-tight text-[#17394c] tabular-nums">
            {hasValue ? formatNumber(value, digits) : "--"}
          </p>
          <span className="mt-1 font-mono text-[11px] font-semibold text-[#526b79]">
            {unit}
          </span>
          <span
            className={`mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusPillClass}`}
          >
            {statusPillLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f4f9fa] px-3 py-2 text-[11px]">
        <div>
          <span className="block text-[10px] font-semibold text-[#6b8492]">
            Min - Maks Sesi
          </span>
          <span className="font-mono font-bold text-[#17394c] tabular-nums">
            {sessionMin !== null &&
            sessionMin !== undefined &&
            sessionMax !== null &&
            sessionMax !== undefined
              ? `${formatNumber(sessionMin, digits)} - ${formatNumber(sessionMax, digits)}`
              : "--"}
          </span>
        </div>
        <div className="text-right">
          <span className="block text-[10px] font-semibold text-[#6b8492]">
            Sinyal Mentah
          </span>
          <span className="font-mono font-bold text-[#17394c] tabular-nums">
            {rawMv !== null && rawMv !== undefined
              ? `${Math.round(rawMv)} mV`
              : "--"}
          </span>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-dashed border-[#d7e2e7] pt-3 text-[11px]">
        <div className="min-w-0">
          <span className="block truncate font-semibold text-[#526b79]">
            {calibration
              ? `${formatWibDate(calibration.calibratedAt)} (${calibration.deviationNote})`
              : "Belum dikalibrasi"}
          </span>
        </div>
        {canOperate && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onCalibrate}
            className="h-7 shrink-0 px-2.5 text-[11px]"
          >
            <Sliders className="h-3 w-3" aria-hidden="true" />
            Kalibrasi
          </Button>
        )}
      </div>
    </article>
  );
}
