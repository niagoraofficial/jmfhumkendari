// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assertPublicCloudConfig } from "../../scripts/cloud-config";

describe("Cloud publish configuration", () => {
  it("rejects a missing VITE_SUPABASE_URL even when the server URL exists", () => {
    expect(() => assertPublicCloudConfig({
      SUPABASE_URL: "https://backend.example.test",
      VITE_SUPABASE_PUBLISHABLE_KEY: "public-test-key",
    })).toThrow("VITE_SUPABASE_URL");
  });

  it("rejects a missing VITE_SUPABASE_PUBLISHABLE_KEY even when a server key exists", () => {
    expect(() => assertPublicCloudConfig({
      VITE_SUPABASE_URL: "https://backend.example.test",
      SUPABASE_PUBLISHABLE_KEY: "public-test-key",
    })).toThrow("VITE_SUPABASE_PUBLISHABLE_KEY");
  });

  it("accepts complete browser configuration without requiring private keys", () => {
    expect(() => assertPublicCloudConfig({
      VITE_SUPABASE_URL: "https://backend.example.test",
      VITE_SUPABASE_PUBLISHABLE_KEY: "public-test-key",
    })).not.toThrow();
  });

  it("rejects empty values without exposing unrelated secrets", () => {
    let message = "";
    try {
      assertPublicCloudConfig({ VITE_SUPABASE_URL: " ", SUPABASE_SERVICE_ROLE_KEY: "never-print-this" });
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }
    expect(message).toContain("VITE_SUPABASE_URL");
    expect(message).not.toContain("never-print-this");
  });
});