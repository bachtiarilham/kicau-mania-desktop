import { describe, it, expect, beforeEach } from "vitest";
import { auth } from "./handler.svelte";
import { isDesktopRole, loginDesktopRole } from "./model";

describe("auth store", () => {
  beforeEach(() => {
    auth.logout();
  });

  it("initializes as logged out", () => {
    expect(auth.isLoggedIn).toBe(false);
    expect(auth.role).toBeNull();
  });

  it("logs in as juri", () => {
    auth.login("juri");
    expect(auth.isLoggedIn).toBe(true);
    expect(auth.role).toBe("juri");
  });

  it("logs in as operator", () => {
    auth.login("operator");
    expect(auth.isLoggedIn).toBe(true);
    expect(auth.role).toBe("operator");
  });

  it("logs in as superadmin", () => {
    auth.login("superadmin");
    expect(auth.isLoggedIn).toBe(true);
    expect(auth.role).toBe("superadmin");
  });

  it("rejects the removed Admin role in cached sessions and cloud scope selection", () => {
    expect(isDesktopRole("admin")).toBe(false);
    expect(loginDesktopRole({ roles: ["ADMINISTRATOR_MEGA_APPS"] })).toBeNull();
    expect(loginDesktopRole({ roles: ["ADMINISTRATOR_MEGA_APPS", "SUPERADMIN"], active_scope: { role: "ADMINISTRATOR_MEGA_APPS" } })).toBeNull();
  });

  it("accepts JURI_MONITOR as a judge", () => {
    const role = "JURI_MONITOR";
    expect(loginDesktopRole({ active_scope: { role } })).toBe("juri");
    expect(loginDesktopRole({ arena_roles: [{ role }] })).toBe("juri");
  });

  it("logs out cleanly", () => {
    auth.login("superadmin");
    expect(auth.isLoggedIn).toBe(true);
    auth.logout();
    expect(auth.isLoggedIn).toBe(false);
    expect(auth.role).toBeNull();
  });
});
