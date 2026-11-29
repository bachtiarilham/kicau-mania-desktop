import type { AuthSession, UserRole } from "./model";
import { LocalAuthRepository } from "./repository";
import { AuthUseCase } from "./usecase";

export type { AuthSession, UserRole } from "./model";

class AuthStore {
  private readonly usecase = new AuthUseCase(new LocalAuthRepository());

  isLoggedIn = $state(false);
  role = $state<UserRole | null>(null);
  userEmail = $state("");
  userName = $state("");
  userId = $state("");
  arenaId = $state("");

  constructor() {
    this.apply(this.usecase.load());
  }

  private apply(session: AuthSession) {
    this.isLoggedIn = session.isLoggedIn;
    this.role = session.role;
    this.userEmail = session.userEmail;
    this.userName = session.userName;
    this.userId = session.userId;
    this.arenaId = session.arenaId;
  }

  private snapshot(): AuthSession {
    return {
      isLoggedIn: this.isLoggedIn,
      role: this.role,
      userEmail: this.userEmail,
      userName: this.userName,
      userId: this.userId,
      arenaId: this.arenaId,
    };
  }

  setUserId(id: string) {
    this.userId = id;
    this.usecase.save(this.snapshot());
  }

  setArenaId(id: string) {
    this.arenaId = id;
    this.usecase.save(this.snapshot());
  }

  login(role: UserRole, email?: string, name?: string, userId?: string, arenaId?: string) {
    this.apply(this.usecase.login(role, email, name, userId, arenaId));
  }

  logout() {
    this.apply(this.usecase.logout());
  }
}

export const auth = new AuthStore();
