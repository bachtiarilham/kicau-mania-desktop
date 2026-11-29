export type UserRole = "juri" | "operator" | "superadmin";

type CloudRoleProfile = {
  roles?: string[];
  arena_roles?: { role: string }[];
  active_scope?: { role: string };
};

export function isDesktopRole(role: unknown): role is UserRole {
  return role === "superadmin" || role === "operator" || role === "juri";
}

function desktopRole(role: unknown): UserRole | null {
  const normalized = String(role ?? "").toLowerCase();
  return normalized === "judge" ? "juri" : isDesktopRole(normalized) ? normalized : null;
}

export function profileHasDesktopRole(profile: CloudRoleProfile, role: UserRole): boolean {
  if (profile.roles?.some((value) => desktopRole(value) === role)) return true;
  return role !== "superadmin" && Boolean(profile.arena_roles?.some((entry) => desktopRole(entry.role) === role));
}

export function loginDesktopRole(profile: CloudRoleProfile): UserRole | null {
  if (profile.active_scope) return desktopRole(profile.active_scope.role);
  return (["superadmin", "operator", "juri"] as const).find((role) => profileHasDesktopRole(profile, role)) ?? null;
}

export interface AuthSession {
  isLoggedIn: boolean;
  role: UserRole | null;
  userEmail: string;
  userName: string;
  userId: string;
  arenaId: string;
}

export const AUTH_STORAGE_KEY = "kicau_desktop_auth_v1";

export function emptyAuthSession(): AuthSession {
  return {
    isLoggedIn: false,
    role: null,
    userEmail: "",
    userName: "",
    userId: "",
    arenaId: "",
  };
}
