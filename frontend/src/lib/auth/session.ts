import { userSchema, type User } from "../api/schemas";

const TOKEN_KEY = "finance.token";
const USER_KEY = "finance.user";

// Storage can be unavailable (private mode, quota): every access is guarded.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The session simply will not survive a reload.
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // nothing to clean up
  }
}

export function getToken(): string | null {
  return read(TOKEN_KEY);
}

/** The last user the server confirmed: lets the app open offline. */
export function getCachedUser(): User | null {
  const raw = read(USER_KEY);
  if (raw === null) return null;

  try {
    const parsed = userSchema.safeParse(JSON.parse(raw));

    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function setSession(token: string, user: User): void {
  write(TOKEN_KEY, token);
  write(USER_KEY, JSON.stringify(user));
}

export function saveUser(user: User): void {
  write(USER_KEY, JSON.stringify(user));
}

export function clearSession(): void {
  remove(TOKEN_KEY);
  remove(USER_KEY);
}
