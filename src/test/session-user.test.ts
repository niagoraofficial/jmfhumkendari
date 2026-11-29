import { describe, expect, it, vi } from "vitest";
import { readSessionUser } from "@/lib/session-user";

describe("Session restoration", () => {
  it("treats a missing session as signed out without retrying", async () => {
    const error = new Error("Auth session missing!");
    error.name = "AuthSessionMissingError";
    const getUser = vi.fn().mockResolvedValue({ data: { user: null }, error });
    expect(await readSessionUser(getUser)).toBeNull();
    expect(getUser).toHaveBeenCalledTimes(1);
  });

  it("treats an expired refresh token as signed out", async () => {
    const error = Object.assign(new Error("Refresh token not found"), { code: "refresh_token_not_found", status: 400 });
    expect(await readSessionUser(async () => ({ data: { user: null }, error }))).toBeNull();
  });

  it("waits for transient transport recovery before returning a verified user", async () => {
    const user = { id: "verified-editor" };
    const getUser = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce({ data: { user }, error: null });
    expect(await readSessionUser(getUser)).toEqual(user);
    expect(getUser).toHaveBeenCalledTimes(2);
  });

  it("does not grant access or hide a persistent connection failure", async () => {
    const error = new TypeError("Failed to fetch");
    const getUser = vi.fn().mockRejectedValue(error);
    await expect(readSessionUser(getUser)).rejects.toBe(error);
    expect(getUser).toHaveBeenCalledTimes(3);
  });
});