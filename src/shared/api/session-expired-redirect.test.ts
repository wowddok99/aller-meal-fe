import { describe, expect, it } from "vitest";
import { getLoginSuccessDestination, getSafeLoginDestination, getSessionExpiredLoginUrl } from "./session-expired-redirect";
import type { AccountProfileResponse } from "@/generated/api/member/models";

const profile: AccountProfileResponse = { displayName: "학생", email: "student@example.test", userStatus: "ACTIVE", role: "MEMBER", usageType: null };

describe("login success destination", () => {
  const origin = "https://allermeal.test";
  const meal = "/children/child-1/meals?date=2026-11-09&mode=daily#lunch";

  it.each([meal, "/admin/users", "//outside.test", null])("prioritizes withdrawal recovery over next: %s", (next) => {
    expect(getLoginSuccessDestination({ userStatus: "WITHDRAWAL_PENDING" }, next, origin)).toBe("/account/withdrawal");
  });

  it("returns an active account to its child, date and fragment", () => {
    expect(getLoginSuccessDestination({ userStatus: "ACTIVE" }, meal, origin, profile)).toBe(meal);
  });

  it.each([null, "https://outside.test", "/\\outside.test", "/%invalid"])("keeps the default for missing or unsafe active-account next: %s", (next) => {
    expect(getLoginSuccessDestination({ userStatus: "ACTIVE" }, next, origin, profile)).toBe("/children");
  });

  it("preserves safe legacy navigation when the optional status is absent", () => {
    expect(getLoginSuccessDestination({}, meal, origin, profile)).toBe(meal);
    expect(getLoginSuccessDestination({}, "//outside.test", origin, profile)).toBe("/children");
  });

  it.each(["MEMBER", "ADMIN"] as const)("uses the latest student profile regardless of %s role", (role) => {
    const student = { ...profile, role, usageType: "STUDENT" } as const;
    expect(getLoginSuccessDestination({ userStatus: "ACTIVE" }, null, origin, student)).toBe("/student");
    expect(getLoginSuccessDestination({ userStatus: "ACTIVE" }, "//outside.test", origin, student)).toBe("/student");
    expect(getLoginSuccessDestination({ userStatus: "ACTIVE" }, meal, origin, student)).toBe(meal);
  });

  it("prioritizes the latest profile's pending status over a formerly ACTIVE login", () => {
    expect(getLoginSuccessDestination({ userStatus: "ACTIVE" }, meal, origin, { ...profile, usageType: "STUDENT", userStatus: "WITHDRAWAL_PENDING" })).toBe("/account/withdrawal");
  });
  it("keeps a student's dated meal next ahead of the overview default", () => {
    const next = "/student/meals?mode=daily&date=2026-11-20#lunch";
    expect(getLoginSuccessDestination({ userStatus: "ACTIVE" }, next, origin, { ...profile, usageType: "STUDENT" })).toBe(next);
  });

  it.each([undefined, { ...profile, usageType: undefined }, { ...profile, usageType: "UNKNOWN" }])("never guesses a legacy destination from an unconfirmed profile", (value) => {
    expect(() => getLoginSuccessDestination({ userStatus: "ACTIVE" }, null, origin, value as AccountProfileResponse | undefined)).toThrow();
  });

  it("keeps parent and explicit legacy defaults", () => {
    expect(getLoginSuccessDestination({}, null, origin, { ...profile, usageType: "PARENT" })).toBe("/children");
    expect(getLoginSuccessDestination({}, null, origin, profile)).toBe("/children");
  });
});

describe("login return destination", () => {
  it("preserves a child, meal date, extra query and fragment through the login URL", () => {
    const path = "/children/child-1/meals?date=2026-11-09&mode=daily&view=compact#lunch";
    const login = getSessionExpiredLoginUrl({ pathname: "/children/child-1/meals", search: "?date=2026-11-09&mode=daily&view=compact", hash: "#lunch" });
    const next = new URL(login, "https://allermeal.test").searchParams.get("next");
    expect(getSafeLoginDestination(next, "https://allermeal.test")).toBe(path);
  });

  it.each([null, "", "https://outside.test/children", "//outside.test/children", "javascript:alert(1)", "/\\outside.test", "/%5coutside.test", "/%2foutside.test", "/children\n/other", "/children%0a/other", "/%invalid"])("uses the default destination for an unsafe value: %s", (next) => {
    expect(getSafeLoginDestination(next, "https://allermeal.test")).toBe("/children");
  });

  it("keeps an external address that is merely a query value inside the same origin", () => {
    expect(getSafeLoginDestination("/children?note=https%3A%2F%2Foutside.test", "https://allermeal.test"))
      .toBe("/children?note=https%3A%2F%2Foutside.test");
  });
});
