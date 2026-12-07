import dotenv from "dotenv";
import mqtt from "mqtt";
import { readFileSync } from "node:fs";

dotenv.config({ path: new URL("./.env", import.meta.url) });

const { MQTT_URL, MQTT_USERNAME, MQTT_CA_FILE, CONVEX_SITE_URL, COMMAND_POLL_MS = "2000" } =
  process.env;

function bridgePath(name) {
  return name.startsWith("/") ? name : new URL(name, import.meta.url);
}

function firstLine(name) {
  try {
    return readFileSync(bridgePath(name), "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)[0];
  } catch {
    return undefined;
  }
}

const brokerValue = firstLine("./broker.txt");
const serviceValue = firstLine("./service-token.txt");

const missing = [
  ["MQTT_URL", MQTT_URL],
  ["MQTT_USERNAME", MQTT_USERNAME],
  ["broker.txt", brokerValue],
  ["CONVEX_SITE_URL", CONVEX_SITE_URL],
  ["service-token.txt", serviceValue],
]
  .filter(([, v]) => !v || v.startsWith("<"))
  .map(([k]) => k);

if (missing.length) {
  console.error("Missing config:", missing.join(", "));
  process.exit(1);
}

const baseUrl = CONVEX_SITE_URL.replace(/\/+$/, "");
const authHeaders = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${serviceValue}`,
};

// ---- MQTT -> Convex --------------------------------------------------------
async function post(path, body) {
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) console.warn(`[${path}] HTTP ${res.status}: ${text.slice(0, 300)}`);
    else console.log(`[${path}] ok ${text.slice(0, 200)}`);
  } catch (err) {
    console.error(`[${path}] network error: ${err.message}`);
  }
}

// ---- MQTT client -----------------------------------------------------------
const mqttOptions = {
  username: MQTT_USERNAME,
  password: brokerValue,
  protocol: "mqtts",
  port: 8883,
  keepalive: 30,
  clean: true,
  reconnectPeriod: 2000,
  connectTimeout: 15000,
};

if (MQTT_CA_FILE) mqttOptions.ca = readFileSync(bridgePath(MQTT_CA_FILE));

const client = mqtt.connect(MQTT_URL, mqttOptions);

client.on("connect", () => {
  console.log(`MQTT connected -> ${MQTT_URL}`);
  client.subscribe(
    ["aquatrace/+/data", "aquatrace/+/status", "aquatrace/+/ack", "aquatrace/+/diag"],
    { qos: 1 },
    (err, granted) => {
    if (err) return console.error("subscribe failed:", err.message);
    console.log("subscribed:", granted.map((g) => g.topic).join(", "));
  });
  // Resync on every (re)connect (PRD §9): pull commands immediately. The
  // backend expires stale commands during the pull, so only still-valid
  // commands are delivered.
  pollCommands();
});

client.on("reconnect", () => console.log("MQTT reconnecting..."));
client.on("offline", () => console.warn("MQTT offline"));
client.on("error", (err) => console.error("MQTT error:", err.message));

client.on("message", async (topic, buf) => {
  // aquatrace/<deviceId>/<kind>
  const parts = topic.split("/");
  if (parts.length !== 3 || parts[0] !== "aquatrace") return;
  const [, deviceId, kind] = parts;

  let payload;
  try {
    payload = JSON.parse(buf.toString());
  } catch {
    return console.warn(`bad JSON on ${topic}`);
  }

  // Identity comes from the topic, never the payload.
  const body = { ...payload, deviceId };

  if (kind === "data") return post("/api/iot/data", body);
  if (kind === "status") return post("/api/iot/status", body);
  if (kind === "ack") return post("/api/iot/ack", body);
  if (kind === "diag") return post("/api/iot/diag", body);
});

// ---- Convex -> MQTT (command polling) --------------------------------------
// Serialized (no overlapping runs) and gated on the MQTT connection so a
// command is never marked `sent` in Convex while the bridge cannot publish it.
let polling = false;

async function pollCommands() {
  if (polling) return;
  if (!client.connected) return;
  polling = true;
  try {
    const res = await fetch(`${baseUrl}/api/iot/commands/pending`, {
      headers: authHeaders,
    });
    if (!res.ok) {
      console.warn(`[commands/pending] HTTP ${res.status}`);
      return;
    }
    const { devices = [] } = await res.json();
    for (const { deviceCode, commands = [] } of devices) {
      for (const cmd of commands) {
        const topic = `aquatrace/${deviceCode}/command`;
        client.publish(topic, JSON.stringify(cmd), { qos: 1 }, (err) => {
          if (err) console.error(`publish ${topic} failed:`, err.message);
          else console.log(`-> ${deviceCode} ${cmd.action ?? cmd.commandId}`);
        });
      }
    }
  } catch (err) {
    console.error(`[commands/pending] ${err.message}`);
  } finally {
    polling = false;
  }
}

setInterval(pollCommands, Number(COMMAND_POLL_MS) || 2000);

process.on("SIGINT", () => {
  console.log("\nshutting down");
  client.end(false, {}, () => process.exit(0));
});
