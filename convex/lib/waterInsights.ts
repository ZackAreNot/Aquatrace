import type { Doc } from "../_generated/dataModel";

export const NEUTRAL_PH = 7;
export const FRESHWATER_TDS_PPM = 1_000;
export const FRESHWATER_HABITAT_PH = { min: 6.5, max: 9 };

type Sensor = "ph" | "tds" | "temperature";
type Reading = Pick<
  Doc<"readings">,
  "ph" | "tdsPpm" | "temperatureC" | "quality" | "measuredAt"
>;

function validReading(reading: Reading, sensor: Sensor, value: number | null) {
  return reading.quality[sensor] === "valid" && value !== null && Number.isFinite(value)
    ? value
    : null;
}

function describeValues(values: number[]) {
  if (values.length === 0) {
    return { count: 0, mean: null, min: null, max: null };
  }
  let sum = 0;
  let min = values[0];
  let max = values[0];
  for (const value of values) {
    sum += value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return { count: values.length, mean: sum / values.length, min, max };
}

export function summarizeWaterReadings(readings: Reading[]) {
  const phValues: number[] = [];
  const tdsValues: number[] = [];
  const temperatures: number[] = [];
  let complete = 0;
  let firstAt = Infinity;
  let lastAt = -Infinity;

  for (const reading of readings) {
    const ph = validReading(reading, "ph", reading.ph);
    const tds = validReading(reading, "tds", reading.tdsPpm);
    const temperature = validReading(reading, "temperature", reading.temperatureC);
    if (ph !== null) phValues.push(ph);
    if (tds !== null) tdsValues.push(tds);
    if (temperature !== null) temperatures.push(temperature);
    if (ph !== null && tds !== null && temperature !== null) complete++;
    firstAt = Math.min(firstAt, reading.measuredAt);
    lastAt = Math.max(lastAt, reading.measuredAt);
  }

  return {
    total: readings.length,
    complete,
    durationMs: readings.length > 0 ? lastAt - firstAt : 0,
    ph: {
      ...describeValues(phValues),
      acidic: phValues.filter((value) => value < NEUTRAL_PH).length,
      basic: phValues.filter((value) => value > NEUTRAL_PH).length,
      freshwaterHabitat: phValues.filter(
        (value) => value >= FRESHWATER_HABITAT_PH.min && value <= FRESHWATER_HABITAT_PH.max,
      ).length,
    },
    tds: {
      ...describeValues(tdsValues),
      freshwater: tdsValues.filter((value) => value < FRESHWATER_TDS_PPM).length,
    },
    temperature: describeValues(temperatures),
  };
}
