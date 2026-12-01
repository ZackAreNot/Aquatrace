// PRD §5 rules & sensor hardware capability bounds
export const DEVICE_OFFLINE_THRESHOLD_MS = 30_000;
export const COMMAND_TIMEOUT_MS = 15_000;
export const DEFAULT_TELEMETRY_INTERVAL_MS = 5_000;
export const DEFAULT_HEARTBEAT_INTERVAL_MS = 10_000;

// Hardware capability bounds (E-201-C pH, TDS Meter V1.0, DS18B20)
export const SENSOR_CAPABILITY = {
  ph: { min: 0, max: 14 },
  tds: { min: 0, max: 1500 }, // TDS V1.0 nominal 0-1000 ppm with slight lab headroom
  temperature: { min: -55, max: 125 }, // DS18B20 waterproof range
} as const;

export const ACTUATOR_LABELS: Record<string, string> = {
  drain_servo: "Servo Saluran Buang (Buang Sampel)",
  sample_diverter: "Pengarah Sampel Otomatis",
};

export function generateShortCode(prefix: string): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export function generateCommandId(action: string): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `CMD-${action}-${ts}-${rand}`;
}
