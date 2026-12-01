import type { Doc } from "../_generated/dataModel";
import { SENSOR_CAPABILITY } from "./constants";

export type ReadingQuality =
  | "valid"
  | "fault"
  | "out_of_sensor_range"
  | "missing";

export interface MonitoringRanges {
  phMin?: number;
  phMax?: number;
  tdsMin?: number;
  tdsMax?: number;
  tempMin?: number;
  tempMax?: number;
}

export interface ParamSummary {
  finalValue: number | null;
  finalAt: number | null;
  min: number | null;
  max: number | null;
  validCount: number;
}

export interface OutOfRangeAlert {
  parameter: "ph" | "tds" | "temperature";
  value: number;
  min?: number;
  max?: number;
}

export interface SessionSummary {
  ph: ParamSummary;
  tds: ParamSummary;
  temperature: ParamSummary;
  totalReadings: number;
  hasValidData: boolean;
  outOfRangeAlerts: OutOfRangeAlert[];
}

export function evaluateReadingParameter(
  parameter: "ph" | "tds" | "temperature",
  value: number | null,
  reportedQuality?: ReadingQuality,
): { value: number | null; quality: ReadingQuality } {
  if (reportedQuality === "fault") {
    return { value: null, quality: "fault" };
  }
  if (value === null || !Number.isFinite(value)) {
    return {
      value: null,
      quality: reportedQuality === "out_of_sensor_range" ? "out_of_sensor_range" : "missing",
    };
  }
  const cap = SENSOR_CAPABILITY[parameter];
  if (value < cap.min || value > cap.max) {
    return { value, quality: "out_of_sensor_range" };
  }
  if (reportedQuality === "out_of_sensor_range") {
    return { value, quality: "out_of_sensor_range" };
  }
  return { value, quality: "valid" };
}

export function checkOutOfMonitoringRange(
  values: {
    ph: number | null;
    tds: number | null;
    temperature: number | null;
  },
  ranges?: MonitoringRanges,
): OutOfRangeAlert[] {
  if (!ranges) return [];
  const alerts: OutOfRangeAlert[] = [];

  if (values.ph !== null) {
    const below = ranges.phMin !== undefined && values.ph < ranges.phMin;
    const above = ranges.phMax !== undefined && values.ph > ranges.phMax;
    if (below || above) {
      alerts.push({
        parameter: "ph",
        value: values.ph,
        min: ranges.phMin,
        max: ranges.phMax,
      });
    }
  }

  if (values.tds !== null) {
    const below = ranges.tdsMin !== undefined && values.tds < ranges.tdsMin;
    const above = ranges.tdsMax !== undefined && values.tds > ranges.tdsMax;
    if (below || above) {
      alerts.push({
        parameter: "tds",
        value: values.tds,
        min: ranges.tdsMin,
        max: ranges.tdsMax,
      });
    }
  }

  if (values.temperature !== null) {
    const below =
      ranges.tempMin !== undefined && values.temperature < ranges.tempMin;
    const above =
      ranges.tempMax !== undefined && values.temperature > ranges.tempMax;
    if (below || above) {
      alerts.push({
        parameter: "temperature",
        value: values.temperature,
        min: ranges.tempMin,
        max: ranges.tempMax,
      });
    }
  }

  return alerts;
}

export function computeSessionSummary(
  readings: Doc<"readings">[],
  monitoringRanges?: MonitoringRanges,
): SessionSummary {
  // Sort by measuredAt asc, tie-break by seq asc
  const sorted = [...readings].sort((a, b) =>
    a.measuredAt !== b.measuredAt ? a.measuredAt - b.measuredAt : a.seq - b.seq,
  );

  const summarize = (
    pickVal: (r: Doc<"readings">) => number | null,
    pickQuality: (r: Doc<"readings">) => ReadingQuality,
  ): ParamSummary => {
    let finalValue: number | null = null;
    let finalAt: number | null = null;
    let min: number | null = null;
    let max: number | null = null;
    let validCount = 0;

    for (const r of sorted) {
      const val = pickVal(r);
      const q = pickQuality(r);
      if (q !== "valid" || val === null || !Number.isFinite(val)) {
        continue;
      }
      validCount += 1;
      finalValue = val;
      finalAt = r.measuredAt;
      if (min === null || val < min) min = val;
      if (max === null || val > max) max = val;
    }

    return { finalValue, finalAt, min, max, validCount };
  };

  const ph = summarize(
    (r) => r.ph,
    (r) => r.quality.ph,
  );
  const tds = summarize(
    (r) => r.tdsPpm,
    (r) => r.quality.tds,
  );
  const temperature = summarize(
    (r) => r.temperatureC,
    (r) => r.quality.temperature,
  );

  const hasValidData =
    ph.validCount > 0 || tds.validCount > 0 || temperature.validCount > 0;

  const outOfRangeAlerts = checkOutOfMonitoringRange(
    {
      ph: ph.finalValue,
      tds: tds.finalValue,
      temperature: temperature.finalValue,
    },
    monitoringRanges,
  );

  return {
    ph,
    tds,
    temperature,
    totalReadings: sorted.length,
    hasValidData,
    outOfRangeAlerts,
  };
}
