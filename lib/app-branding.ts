import { requestJson } from "@/lib/request";
import type { EnvVar } from "@/types";

export const fallbackBranding = { name: "Bug Tracker", version: "1.0.0" };
let cachedBranding: typeof fallbackBranding | null = null;
let brandingRequest: Promise<typeof fallbackBranding> | null = null;

export function getCachedBranding() {
  return cachedBranding;
}

export function loadAppBranding() {
  if (cachedBranding) return Promise.resolve(cachedBranding);
  if (!brandingRequest) {
    brandingRequest = requestJson<EnvVar[]>("/api/env")
      .then((variables) => {
        const appEnvironment = process.env.NODE_ENV === "production" ? "Production" : "Development";
        const current = variables.filter((item) => item.Environment.toLowerCase() === appEnvironment.toLowerCase());
        cachedBranding = {
          name: current.find((item) => item.Key === "APP_NAME")?.Value?.trim() || fallbackBranding.name,
          version: current.find((item) => item.Key === "APP_VERSION")?.Value?.trim() || fallbackBranding.version,
        };
        return cachedBranding;
      })
      .catch(() => {
        brandingRequest = null;
        return fallbackBranding;
      });
  }
  return brandingRequest;
}
