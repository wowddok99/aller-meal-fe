import { describe, expect, it } from "vitest";
import { getProtectedRestoreDestination, isProtectedPagePath, keepProtectedPageOnExpiry } from "./protected-page-session";

describe("protected page expiry handling", () => {
  it("keeps an expired protected request in its child or admin page", () => {
    const event = new CustomEvent("expired", { detail: "protected-request" });
    expect(keepProtectedPageOnExpiry("/children/a/meals", event)).toBe(true);
    expect(keepProtectedPageOnExpiry("/admin/users", event)).toBe(true);
    expect(keepProtectedPageOnExpiry("/student/meals", event)).toBe(true);
    expect(keepProtectedPageOnExpiry("/student/settings/school", event)).toBe(true);
  });

  it("does not change logout or other route handling", () => {
    expect(keepProtectedPageOnExpiry("/children", new Event("expired"))).toBe(false);
    expect(keepProtectedPageOnExpiry("/account/withdrawal", new CustomEvent("expired", { detail: "protected-request" }))).toBe(false);
    expect(keepProtectedPageOnExpiry("/children-other", new CustomEvent("expired", { detail: "protected-request" }))).toBe(false);
    expect(keepProtectedPageOnExpiry("/student-other", new CustomEvent("expired", { detail: "protected-request" }))).toBe(false);
  });
});

describe("student protected page classification and restore destination", () => {
  it.each(["/student", "/student/meals", "/student/settings/notifications", "/student/notifications"])("treats %s as protected without losing the shell", (path) => {
    expect(isProtectedPagePath(path)).toBe(true);
    expect(keepProtectedPageOnExpiry(path, new Event("expired"))).toBe(false);
  });

  it("restores a student's exact meal link including query and fragment", () => {
    const next = "/student/meals?mode=daily&date=2026-11-20#lunch";
    expect(getProtectedRestoreDestination(next)).toBe(next);
  });

  it.each(["/student-other", "//outside.test/student/meals", "/%5coutside.test", "/student%0a/meals", ["/student/meals"], undefined])("uses a safe legacy restore default for unsupported input: %j", (value) => {
    expect(getProtectedRestoreDestination(value)).toBe("/children");
  });
});
