import type { Plugin } from "vite";
import { cloudPublicConfig } from "./cloud-public-config";

const requiredPublicVariables = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
] as const;

export function assertPublicCloudConfig(env: Record<string, unknown>): void {
  const missing = requiredPublicVariables.filter((name) => {
    const value = env[name];
    return typeof value !== "string" || !value.trim();
  });
  if (missing.length) {
    throw new Error(
      `Cannot publish: missing public Cloud configuration (${missing.join(", ")}). Rebind the managed Cloud connection before publishing.`,
    );
  }
}

export function cloudConfigGuard(): Plugin {
  return {
    name: "journal-cloud-config-guard",
    apply: "build",
    config() {
      // Hosting may omit VITE_* during publish. These are public, not server credentials.
      return {
        define: Object.fromEntries(Object.entries(cloudPublicConfig).flatMap(([name, value]) => [
          [`import.meta.env.${name}`, JSON.stringify(value)],
          [`import.meta.env['${name}']`, JSON.stringify(value)],
        ])),
      };
    },
    configResolved(config) {
      const browserEnv: Record<string, unknown> = { ...config.env };
      for (const name of requiredPublicVariables) {
        const defined = config.define[`import.meta.env.${name}`];
        if (typeof defined === "string") {
          browserEnv[name] = JSON.parse(defined) as unknown;
        }
      }
      assertPublicCloudConfig(browserEnv);
    },
  };
}