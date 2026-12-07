// Publishes fake device traffic to the broker so you can verify the bridge
// and the Convex ingestion path without any hardware.
//
//   node test-publish.js status
//   node test-publish.js data
//
import dotenv from "dotenv";
import mqtt from "mqtt";
import { readFileSync } from "node:fs";

dotenv.config({ path: new URL("./.env", import.meta.url) });

const deviceId = process.env.TEST_DEVICE_ID || "AQ-ESP32-01";
const sessionId = process.env.TEST_SESSION_ID || "S-20261202-0001";
const kind = process.argv[2] || "status";

function bridgePath(name) {
  return name.startsWith("/") ? name : new URL(name, import.meta.url);
}

const brokerValue = readFileSync(bridgePath("./broker.txt"), "utf8")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean)[0];

const client = mqtt.connect(process.env.MQTT_URL, {
  username: process.env.MQTT_USERNAME,
  password: brokerValue,
  protocol: "mqtts",
  port: 8883,
  ca: readFileSync(bridgePath(process.env.MQTT_CA_FILE)),
  connectTimeout: 15_000,
});

const messages = {
  status: {
    topic: `aquatrace/${deviceId}/status`,
    payload: { connectionStatus: "online", firmwareVersion: "test-1.0.0" },
  },
  data: {
    topic: `aquatrace/${deviceId}/data`,
    payload: {
      sessionId,
      seq: 1,
      measuredAt: new Date().toISOString(),
      ph: 7.2,
      tdsPpm: 180,
      temperatureC: 28.1,
    },
  },
  ack: {
    topic: `aquatrace/${deviceId}/ack`,
    payload: { commandId: process.argv[3] || "CMD-TEST", result: "accepted" },
  },
};

const msg = messages[kind];
if (!msg) {
  console.error("usage: node test-publish.js [status|data|ack]");
  process.exit(1);
}

client.on("connect", () => {
  console.log(`publishing to ${msg.topic}`);
  client.publish(msg.topic, JSON.stringify(msg.payload), { qos: 1 }, (err) => {
    if (err) console.error("publish failed:", err.message);
    else console.log("published:", JSON.stringify(msg.payload));
    client.end(false, {}, () => process.exit(err ? 1 : 0));
  });
});

client.on("error", (err) => {
  console.error("MQTT error:", err.message);
  process.exit(1);
});
