type AuthFailure = Error & { status?: number | undefined; code?: string | undefined };
type UserResult<T> = { data: { user: T | null }; error: AuthFailure | null };

function isSignedOut(error: AuthFailure): boolean {
  return error.name === "AuthSessionMissingError"
    || error.status === 401
    || error.status === 403
    || error.code === "refresh_token_not_found"
    || error.code === "refresh_token_already_used"
    || error.code === "session_not_found";
}

// getUser waits for the auth client's persisted-session restoration and verifies
// it with Cloud. Missing/expired sessions are normal, not route-load failures.
export async function readSessionUser<T>(getUser: () => Promise<UserResult<T>>): Promise<T | null> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let failure: AuthFailure;
    try {
      const { data, error } = await getUser();
      if (!error) return data.user;
      failure = error;
    } catch (error) {
      failure = error instanceof Error ? error : new Error("Pemeriksaan sesi gagal.");
    }
    if (isSignedOut(failure)) return null;
    if (attempt === 2) throw failure;
    await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
  }
  return null;
}