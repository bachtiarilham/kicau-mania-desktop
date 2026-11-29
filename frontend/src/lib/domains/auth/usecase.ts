import { emptyAuthSession, type AuthSession, type UserRole } from "./model";
import type { AuthRepository } from "./repository";

const defaultEmailByRole: Record<UserRole, string> = {
  juri: "juri@kicaumania.com",
  operator: "operator@kicaumania.com",
  admin: "admin@kicaumania.com",
  superadmin: "admin@kicaumania.com",
};

const defaultNameByRole: Record<UserRole, string> = {
  juri: "Dewan Juri Arena",
  operator: "Operator Arena",
  admin: "Administrator",
  superadmin: "Superadmin",
};

export class AuthUseCase {
  constructor(private readonly repo: AuthRepository) {}

  load(): AuthSession {
    return this.repo.load();
  }

  login(role: UserRole, email?: string, name?: string, userId?: string, arenaId?: string): AuthSession {
    const session: AuthSession = {
      isLoggedIn: true,
      role,
      userEmail: email || defaultEmailByRole[role],
      userName: name || defaultNameByRole[role],
      userId: userId || "",
      arenaId: arenaId || "",
    };
    this.repo.save(session);
    return session;
  }

  save(session: AuthSession): void {
    this.repo.save(session);
  }

  logout(): AuthSession {
    this.repo.clear();
    return emptyAuthSession();
  }
}
