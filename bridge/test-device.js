import dotenv from "dotenv";
import mqtt from "mqtt";
import { readFileSync } from "node:fs";

dotenv.config({ path: new URL("./.env", import.meta.url) });

function bridgePath(name) {
  return name.startsWith("/") ? name : new URL(name, import.meta.url);
}

const brokerValue = readFileSync(bridgePath("./broker.txt"), "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean)[0];

const DEVICE_ID = process.argv[2] || process.env.TEST_DEVICE_ID || "AQ-ESP32-01";
const HEARTBEAT_MS = 10_000;
const TELEMETRY_MS = 5_000;

const client = mqtt.connect(process.env.MQTT_URL, {
  username: process.env.MQTT_USERNAME,
  password: brokerValue,
  protocol: "mqtts",
  port: 8883,
  ca: readFileSync(bridgePath(process.env.MQTT_CA_FILE)),
  keepalive: 30,
  clean: true,
  reconnectPeriod: 2000,
  connectTimeout: 15_000,
});

const topic = (kind) => `aquatrace/${DEVICE_ID}/${kind}`;

let session = null;
let seq = 0;
let telemetryTimer = null;

function publish(kind, payload) {
  client.publish(topic(kind), JSON.stringify(payload), { qos: 1 }, (err) => {
    if (err) console.error(`publish ${kind} failed:`, err.message);
  });
}

function ack(commandId, result, reason) {
  publish("ack", { commandId, result, ...(reason ? { reason } : {}) });
  console.log(`ACK ${result} ${commandId}${reason ? ` (${reason})` : ""}`);
}

function startTelemetry() {
  if (telemetryTimer) return;
  telemetryTimer = setInterval(() => {
    if (!session) return;
    seq += 1;
    publish("data", {
      sessionId: session,
      seq,
      measuredAt: new Date().toISOString(),
      ph: Number((7.1 + Math.random() * 0.3).toFixed(2)),
      tdsPpm: Number((180 + Math.random() * 15).toFixed(1)),
      temperatureC: Number((27.8 + Math.random() * 0.6).toFixed(2)),
    });
    console.log(`DATA seq=${seq} session=${session}`);
  }, TELEMETRY_MS);
}

function stopTelemetry() {
  if (telemetryTimer) clearInterval(telemetryTimer);
  telemetryTimer = null;
}

client.on("connect", () => {
  console.log(`fake device ${DEVICE_ID} connected`);
  client.subscribe(topic("command"), { qos: 1 }, (err) => {
    if (err) return console.error("subscribe failed:", err.message);
    console.log(`listening on ${topic("command")}`);
  });
  publish("status", { connectionStatus: "online", firmwareVersion: "fake-1.0.0" });
  setInterval(
    () => publish("status", { connectionStatus: "online", firmwareVersion: "fake-1.0.0" }),
    HEARTBEAT_MS,
  );
});

client.on("error", (err) => console.error("MQTT error:", err.message));
client.on("message", (t, buf) => {
  if (t !== topic("command")) return;
  let cmd;
  try {
    cmd = JSON.parse(buf.toString());
  } catch {
    return console.warn("bad command JSON");
  }
  console.log("COMMAND", cmd.action, cmd.commandId, cmd.sessionId ?? "");

  switch (cmd.action) {
    case "START":
      session = cmd.sessionId;
      seq = 0;
      ack(cmd.commandId, "accepted");
      startTelemetry();
      break;
    case "FINISH":
      ack(cmd.commandId, "completed");
      stopTelemetry();
      session = null;
      break;
    case "ACTUATOR_DRAIN":
      setTimeout(() => ack(cmd.commandId, "completed"), 1500);
      break;
    case "SYNC":
      ack(cmd.commandId, "completed");
      break;
    default:
      ack(cmd.commandId, "failed", `unsupported action ${cmd.action}`);
  }
});

process.on("SIGINT", () => {
  stopTelemetry();
  client.end(false, {}, () => process.exit(0));
});
