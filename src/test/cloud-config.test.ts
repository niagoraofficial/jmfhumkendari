// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assertPublicCloudConfig, cloudConfigGuard } from "../../scripts/cloud-config";

describe("Cloud publish configuration", () => {
  it("supplies only public browser defaults when the publish environment omits them", () => {
    const hook = cloudConfigGuard().config;
    expect(typeof hook).toBe("function");
    if (typeof hook !== "function") throw new Error("Missing configuration hook");
    const result = hook.call({} as never, {}, { command: "build", mode: "production" });
    expect(result).toEqual({ define: {
      "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("https://c--ffe61cba-5901-425d-9f9b-688ca5f884ad-prod.lovable.cloud"),
      "import.meta.env['VITE_SUPABASE_URL']": JSON.stringify("https://c--ffe61cba-5901-425d-9f9b-688ca5f884ad-prod.lovable.cloud"),
      "import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY": JSON.stringify("sb_publishable_NgM8Ff5lx3MIismUolHPhQ_18EP_4qx"),
      "import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY']": JSON.stringify("sb_publishable_NgM8Ff5lx3MIismUolHPhQ_18EP_4qx"),
    } });
  });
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