export type UserRole = "juri" | "operator" | "admin" | "superadmin";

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
