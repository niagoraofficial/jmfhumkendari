import type { Plugin } from "vite";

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
    configResolved(config) {
      assertPublicCloudConfig(config.env);
    },
  };
}