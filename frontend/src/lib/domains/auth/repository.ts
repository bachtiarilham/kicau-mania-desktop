import { AUTH_STORAGE_KEY, emptyAuthSession, isDesktopRole, type AuthSession } from "./model";

export interface AuthRepository {
  load(): AuthSession;
  save(session: AuthSession): void;
  clear(): void;
}

export class LocalAuthRepository implements AuthRepository {
  load(): AuthSession {
    if (typeof localStorage === "undefined") return emptyAuthSession();
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!raw) return emptyAuthSession();
      const parsed = JSON.parse(raw);
      if (parsed.isLoggedIn && isDesktopRole(parsed.role)) {
        return {
          isLoggedIn: true,
          role: parsed.role,
          userEmail: parsed.userEmail || "",
          userName: parsed.userName || "",
          userId: parsed.userId || "",
          arenaId: parsed.arenaId || "",
        };
      }
    } catch {
      return emptyAuthSession();
    }
    return emptyAuthSession();
  }

  save(session: AuthSession): void {
    if (typeof localStorage === "undefined") return;
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } catch {
      return;
    }
  }

  clear(): void {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(AUTH_STORAGE_KEY);
  }
}
