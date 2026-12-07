import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function verifyBridgeAuth(request: Request): Response | null {
  const expected = process.env.BRIDGE_SERVICE_TOKEN;
  if (!expected) {
    return new Response(
      JSON.stringify({
        error: "BRIDGE_NOT_CONFIGURED",
        message: "BRIDGE_SERVICE_TOKEN belum diatur pada environment Convex.",
      }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }
  const authHeader = request.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return new Response(
      JSON.stringify({ error: "UNAUTHORIZED", message: "Bearer token diperlukan." }),
      { status: 401, headers: { "Content-Type": "application/json" } },
    );
  }
  const provided = authHeader.slice(7).trim();
  if (!constantTimeEquals(provided, expected)) {
    return new Response(
      JSON.stringify({ error: "FORBIDDEN", message: "Token bridge tidak valid." }),
      { status: 403, headers: { "Content-Type": "application/json" } },
    );
  }
  return null;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

// POST /api/iot/data  (aquatrace/{deviceId}/data)
http.route({
  path: "/api/iot/data",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const authErr = verifyBridgeAuth(request);
    if (authErr) return authErr;

    try {
      const body = await request.json();
      if (
        typeof body?.deviceId !== "string" ||
        typeof body?.sessionId !== "string" ||
        typeof body?.seq !== "number"
      ) {
        return jsonResponse(
          { error: "INVALID_PAYLOAD", message: "deviceId, sessionId, dan seq wajib valid." },
          400,
        );
      }

      const measuredAtMs =
        typeof body.measuredAt === "string"
          ? Date.parse(body.measuredAt)
          : typeof body.measuredAt === "number"
            ? body.measuredAt
            : undefined;

      const result = await ctx.runMutation(
        internal.readings.ingestReadingInternal,
        {
          deviceCode: body.deviceId,
          sessionCode: body.sessionId,
          seq: body.seq,
          measuredAt:
            measuredAtMs !== undefined && Number.isFinite(measuredAtMs)
              ? measuredAtMs
              : undefined,
          ph: typeof body.ph === "number" ? body.ph : null,
          tdsPpm: typeof body.tdsPpm === "number" ? body.tdsPpm : null,
          temperatureC:
            typeof body.temperatureC === "number" ? body.temperatureC : null,
          quality: body.quality,
          isSimulated: body.isSimulated === true,
        },
      );

      return jsonResponse(result, result.status === "rejected" ? 409 : 200);
    } catch (err) {
      return jsonResponse(
        { error: "INGEST_ERROR", message: String(err) },
        400,
      );
    }
  }),
});

// POST /api/iot/status  (aquatrace/{deviceId}/status)
http.route({
  path: "/api/iot/status",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const authErr = verifyBridgeAuth(request);
    if (authErr) return authErr;

    try {
      const body = await request.json();
      if (typeof body?.deviceId !== "string") {
        return jsonResponse(
          { error: "INVALID_PAYLOAD", message: "deviceId wajib diisi." },
          400,
        );
      }

      const result = await ctx.runMutation(
        internal.devices.processDeviceStatusInternal,
        {
          deviceCode: body.deviceId,
          connectionStatus:
            body.connectionStatus === "offline" ? "offline" : "online",
          activeSessionCode:
            body.activeSessionId === undefined
              ? undefined
              : body.activeSessionId,
          firmwareVersion:
            typeof body.firmwareVersion === "string"
              ? body.firmwareVersion
              : undefined,
          sensorStatus: body.sensorStatus,
          reconcile: body.reconcile === true,
        },
      );

      return jsonResponse(result, 200);
    } catch (err) {
      return jsonResponse({ error: "STATUS_ERROR", message: String(err) }, 400);
    }
  }),
});

// POST /api/iot/ack  (aquatrace/{deviceId}/ack)
http.route({
  path: "/api/iot/ack",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const authErr = verifyBridgeAuth(request);
    if (authErr) return authErr;

    try {
      const body = await request.json();
      if (
        typeof body?.deviceId !== "string" ||
        typeof body?.commandId !== "string" ||
        !["accepted", "completed", "failed"].includes(body?.result)
      ) {
        return jsonResponse(
          {
            error: "INVALID_PAYLOAD",
            message:
              "deviceId, commandId, dan result (accepted|completed|failed) wajib valid.",
          },
          400,
        );
      }

      const result = await ctx.runMutation(
        internal.commands.processCommandAckInternal,
        {
          deviceCode: body.deviceId,
          commandId: body.commandId,
          result: body.result,
          reason: typeof body.reason === "string" ? body.reason : undefined,
          activeSessionCode:
            body.activeSessionId === undefined
              ? undefined
              : body.activeSessionId,
        },
      );

      return jsonResponse(result, 200);
    } catch (err) {
      return jsonResponse({ error: "ACK_ERROR", message: String(err) }, 400);
    }
  }),
});

// GET /api/iot/commands/pending  (bridge pulls commands)
//   ?deviceId=<code>  → queued commands for that device only
//   (no param)       → queued commands for ALL devices, grouped per device
http.route({
  path: "/api/iot/commands/pending",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const authErr = verifyBridgeAuth(request);
    if (authErr) return authErr;

    const url = new URL(request.url);
    const deviceId = url.searchParams.get("deviceId");

    if (deviceId === null) {
      const perDevice = await ctx.runMutation(
        internal.commands.pullAllPendingCommandsInternal,
        {},
      );
      return jsonResponse({ devices: perDevice }, 200);
    }

    const commands = await ctx.runMutation(
      internal.commands.pullPendingCommandsInternal,
      { deviceCode: deviceId },
    );

    return jsonResponse({ deviceId, commands }, 200);
  }),
});

// POST /api/iot/diag  (aquatrace/{deviceId}/diag — raw pre-session diagnostics)
http.route({
  path: "/api/iot/diag",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const authErr = verifyBridgeAuth(request);
    if (authErr) return authErr;

    try {
      const body = await request.json();
      if (typeof body?.deviceId !== "string") {
        return jsonResponse(
          { error: "INVALID_PAYLOAD", message: "deviceId wajib diisi." },
          400,
        );
      }

      const num = (x: unknown) => (typeof x === "number" ? x : undefined);

      const result = await ctx.runMutation(
        internal.diagnostics.ingestDiagnosticsInternal,
        {
          deviceCode: body.deviceId,
          phMv: num(body.phMv),
          tdsMv: num(body.tdsMv),
          temperatureC: num(body.temperatureC),
          computedPh: num(body.computedPh),
          computedTdsPpm: num(body.computedTdsPpm),
        },
      );

      return jsonResponse(result, 200);
    } catch (err) {
      return jsonResponse({ error: "DIAG_ERROR", message: String(err) }, 400);
    }
  }),
});

export default http;
