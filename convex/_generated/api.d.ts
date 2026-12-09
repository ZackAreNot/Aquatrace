/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as commands from "../commands.js";
import type * as devices from "../devices.js";
import type * as diagnostics from "../diagnostics.js";
import type * as http from "../http.js";
import type * as lib_authHelpers from "../lib/authHelpers.js";
import type * as lib_constants from "../lib/constants.js";
import type * as lib_summary from "../lib/summary.js";
import type * as lib_waterInsights from "../lib/waterInsights.js";
import type * as locations from "../locations.js";
import type * as readings from "../readings.js";
import type * as sessions from "../sessions.js";
import type * as simulator from "../simulator.js";
import type * as users from "../users.js";
import type * as waterAi from "../waterAi.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  commands: typeof commands;
  devices: typeof devices;
  diagnostics: typeof diagnostics;
  http: typeof http;
  "lib/authHelpers": typeof lib_authHelpers;
  "lib/constants": typeof lib_constants;
  "lib/summary": typeof lib_summary;
  "lib/waterInsights": typeof lib_waterInsights;
  locations: typeof locations;
  readings: typeof readings;
  sessions: typeof sessions;
  simulator: typeof simulator;
  users: typeof users;
  waterAi: typeof waterAi;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
