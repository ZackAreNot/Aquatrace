import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const userRoleValidator = v.union(
  v.literal("admin"),
  v.literal("operator"),
  v.literal("reviewer"),
);

export const sensorHealthValidator = v.union(
  v.literal("ok"),
  v.literal("fault"),
  v.literal("unknown"),
);

export const readingQualityValidator = v.union(
  v.literal("valid"),
  v.literal("fault"),
  v.literal("out_of_sensor_range"),
  v.literal("missing"),
);

export const monitoringRangesValidator = v.object({
  phMin: v.optional(v.number()),
  phMax: v.optional(v.number()),
  tdsMin: v.optional(v.number()),
  tdsMax: v.optional(v.number()),
  tempMin: v.optional(v.number()),
  tempMax: v.optional(v.number()),
});

export const calibrationRecordValidator = v.object({
  calibratedAt: v.number(),
  reference: v.string(),
  deviationNote: v.string(),
  notes: v.optional(v.string()),
  calibratedByName: v.optional(v.string()),
});

export const paramSummaryValidator = v.object({
  finalValue: v.union(v.number(), v.null()),
  finalAt: v.union(v.number(), v.null()),
  min: v.union(v.number(), v.null()),
  max: v.union(v.number(), v.null()),
  validCount: v.number(),
});

export const outOfRangeAlertValidator = v.object({
  parameter: v.union(
    v.literal("ph"),
    v.literal("tds"),
    v.literal("temperature"),
  ),
  value: v.number(),
  min: v.optional(v.number()),
  max: v.optional(v.number()),
});

export const insightIdValidator = v.union(
  v.literal("ph"),
  v.literal("tds"),
  v.literal("temperature"),
  v.literal("coverage"),
);

export const waterCheckValidator = v.union(
  v.literal("sensor_coverage"),
  v.literal("repeat_measurement"),
  v.literal("verify_ph"),
  v.literal("compare_tds"),
  v.literal("record_temperature"),
);

export const waterContextValidator = v.union(
  v.literal("ph_variation"),
  v.literal("dissolved_solids"),
  v.literal("temperature_oxygen"),
  v.literal("habitat_species"),
  v.literal("local_snapshot"),
);

export const waterAnalysisValidator = v.object({
  pola: v.string(),
  cakupan: v.string(),
});

export const waterAssessmentValidator = v.object({
  kesimpulan: v.string(),
  keasaman: v.optional(v.string()),
  zatTerlarut: v.optional(v.string()),
  suhu: v.optional(v.string()),
});

export const sessionPhotoValidator = v.object({
  storageId: v.id("_storage"),
  caption: v.optional(v.string()),
  contentType: v.optional(v.string()),
  sizeBytes: v.optional(v.number()),
  uploadedAt: v.number(),
  uploadedBy: v.id("users"),
  uploadedByName: v.string(),
});

export const sessionStatusValidator = v.union(
  v.literal("pending"),
  v.literal("active"),
  v.literal("finishing"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("disconnected"),
);

export const commandActionValidator = v.union(
  v.literal("START"),
  v.literal("FINISH"),
  v.literal("ACTUATOR_DRAIN"),
  v.literal("SYNC"),
);

export const commandDeliveryStatusValidator = v.union(
  v.literal("queued"),
  v.literal("sent"),
  v.literal("accepted"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("expired"),
);

export default defineSchema({
  users: defineTable({
    name: v.optional(v.string()),
    role: userRoleValidator,
    createdAt: v.number(),
  }),

  locations: defineTable({
    name: v.string(),
    latitude: v.number(),
    longitude: v.number(),
    description: v.optional(v.string()),
    archived: v.boolean(),
    monitoringRanges: v.optional(monitoringRangesValidator),
    createdBy: v.id("users"),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_archived", ["archived"])
    .index("by_name", ["name"]),

  devices: defineTable({
    deviceCode: v.string(),
    label: v.string(),
    isSimulated: v.boolean(),
    firmwareVersion: v.optional(v.string()),
    connectionStatus: v.union(v.literal("online"), v.literal("offline")),
    lastSeenAt: v.optional(v.number()),
    activeSessionId: v.optional(v.id("samplingSessions")),
    needsSync: v.boolean(),
    sensorStatus: v.object({
      ph: sensorHealthValidator,
      tds: sensorHealthValidator,
      temperature: sensorHealthValidator,
    }),
    calibrations: v.object({
      ph: v.optional(calibrationRecordValidator),
      tds: v.optional(calibrationRecordValidator),
      temperature: v.optional(calibrationRecordValidator),
    }),
    actuatorType: v.string(),
    actuatorState: v.union(
      v.literal("idle"),
      v.literal("busy"),
      v.literal("error"),
    ),
    lastActuatorAt: v.optional(v.number()),
    rawDiagnostics: v.optional(
      v.object({
        receivedAt: v.number(),
        phMv: v.optional(v.number()),
        tdsMv: v.optional(v.number()),
        temperatureC: v.optional(v.number()),
        computedPh: v.optional(v.number()),
        computedTdsPpm: v.optional(v.number()),
      }),
    ),
    createdAt: v.number(),
  })
    .index("by_deviceCode", ["deviceCode"])
    .index("by_isSimulated", ["isSimulated"]),

  samplingSessions: defineTable({
    sessionCode: v.string(),
    deviceId: v.id("devices"),
    deviceCode: v.string(),
    locationId: v.id("locations"),
    locationSnapshot: v.object({
      name: v.string(),
      latitude: v.number(),
      longitude: v.number(),
    }),
    operatorId: v.id("users"),
    operatorName: v.string(),
    isSimulated: v.boolean(),
    status: sessionStatusValidator,
    finishAckDelayed: v.boolean(),
    failureReason: v.optional(v.string()),
    startedAt: v.number(),
    confirmedAt: v.optional(numberOrUndefined()),
    endedAt: v.optional(v.number()),
    lastReadingAt: v.optional(v.number()),
    notes: v.optional(v.string()),
    photos: v.optional(v.array(sessionPhotoValidator)),
    isStabilized: v.boolean(),
    monitoringRangeSnapshot: v.optional(monitoringRangesValidator),
    aiSummary: v.optional(
      v.object({
        requestedAt: v.number(),
        highlights: v.optional(v.array(insightIdValidator)),
        priorities: v.optional(v.array(waterCheckValidator)),
        context: v.optional(v.array(waterContextValidator)),
        analysis: v.optional(waterAnalysisValidator),
        assessment: v.optional(waterAssessmentValidator),
      }),
    ),
    summary: v.optional(
      v.object({
        ph: paramSummaryValidator,
        tds: paramSummaryValidator,
        temperature: paramSummaryValidator,
        totalReadings: v.number(),
        hasValidData: v.boolean(),
        outOfRangeAlerts: v.array(outOfRangeAlertValidator),
      }),
    ),
  })
    .index("by_location_startedAt", ["locationId", "startedAt"])
    .index("by_device_status", ["deviceId", "status"])
    .index("by_status", ["status"])
    .index("by_startedAt", ["startedAt"])
    .index("by_sessionCode", ["sessionCode"]),

  readings: defineTable({
    sessionId: v.id("samplingSessions"),
    deviceId: v.id("devices"),
    seq: v.number(),
    measuredAt: v.number(),
    receivedAt: v.number(),
    timeSource: v.union(
      v.literal("device_rtc"),
      v.literal("server_fallback"),
    ),
    ph: v.union(v.number(), v.null()),
    tdsPpm: v.union(v.number(), v.null()),
    temperatureC: v.union(v.number(), v.null()),
    quality: v.object({
      ph: readingQualityValidator,
      tds: readingQualityValidator,
      temperature: readingQualityValidator,
    }),
    isSimulated: v.boolean(),
  })
    .index("by_session_seq", ["sessionId", "seq"])
    .index("by_session_measuredAt", ["sessionId", "measuredAt"]),

  deviceCommands: defineTable({
    commandId: v.string(),
    deviceId: v.id("devices"),
    sessionId: v.optional(v.id("samplingSessions")),
    action: commandActionValidator,
    createdBy: v.id("users"),
    createdAt: v.number(),
    expiresAt: v.number(),
    deliveryStatus: commandDeliveryStatusValidator,
    ackAt: v.optional(v.number()),
    errorReason: v.optional(v.string()),
  })
    .index("by_commandId", ["commandId"])
    .index("by_device_deliveryStatus", ["deviceId", "deliveryStatus"])
    .index("by_session", ["sessionId"])
    .index("by_device_createdAt", ["deviceId", "createdAt"]),
});

function numberOrUndefined() {
  return v.number();
}
