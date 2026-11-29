import type { AnchorHTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountProfileResponse } from "@/generated/api/member/models";

const state = vi.hoisted(() => ({ pathname: "/student/settings/school", profile: undefined as AccountProfileResponse | undefined, authenticated: true as boolean | undefined }));
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@/components/member/edit-navigation-guard", () => ({ useEditNavigation: () => ({ navigate: vi.fn() }) }));
vi.mock("@/components/member/guarded-link", () => ({
  GuardedLink: ({ children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props}>{children}</a>,
}));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({
  profile: state.profile, isAuthenticated: state.authenticated, access: state.profile && { role: state.profile.role, userStatus: state.profile.userStatus },
  sessionChecking: false, sessionCheckFailed: false, reloadAccount: vi.fn(), clearAccount: vi.fn(), hideAccountProfile: vi.fn(),
}) }));
vi.mock("@/components/allermeal-logo", () => ({ AllerMealLogo: () => null }));
vi.mock("@/components/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/components/profile-menu", () => ({ ProfileMenu: () => null }));
vi.mock("@/components/auth/login-link", () => ({ LoginLink: ({ preserveDestination }: { preserveDestination?: boolean }) => <a href={preserveDestination ? "/auth/login?next=preserved" : "/auth/login"}>로그인</a> }));

import { AppHeader } from "./app-header";

const member: AccountProfileResponse = { displayName: "학생", email: "student@example.test", userStatus: "ACTIVE", role: "MEMBER", usageType: "STUDENT" };
beforeEach(() => { state.profile = member; state.authenticated = true; state.pathname = "/student/settings/school"; });

describe("account-specific desktop and mobile navigation", () => {
  it.each(["/student", "/student/meals", "/student/settings/school", "/student/settings/allergens", "/student/settings/notifications", "/student/notifications"])("marks both student meal entries active for %s", (pathname) => {
    state.pathname = pathname;
    const html = renderToStaticMarkup(<AppHeader />);
    expect(html.match(/href="\/student"/g)).toHaveLength(2);
    expect(html.match(/aria-current="page"/g)).toHaveLength(2);
    expect(html.match(/우리 학교 급식/g)).toHaveLength(2);
    expect(html).not.toContain("자녀 급식");
  });

  it.each(["PARENT", null] as const)("preserves parent/legacy menus for %s", (usageType) => {
    state.profile = { ...member, usageType };
    const html = renderToStaticMarkup(<AppHeader />);
    expect(html.match(/href="\/children"/g)).toHaveLength(2);
    expect(html.match(/자녀 급식/g)).toHaveLength(2);
    expect(html).not.toContain("우리 학교 급식");
  });

  it("keeps service management independent of student usage", () => {
    state.profile = { ...member, role: "ADMIN" };
    const html = renderToStaticMarkup(<AppHeader />);
    expect(html).toContain("우리 학교 급식");
    expect(html.match(/>서비스 관리</g)).toHaveLength(2);
  });

  it("does not infer parent menus or management from an unknown profile", () => {
    state.profile = undefined;
    const html = renderToStaticMarkup(<AppHeader />);
    expect(html).not.toContain("우리 학교 급식");
    expect(html).not.toContain("자녀 급식");
    expect(html).not.toContain("서비스 관리");
    expect(html).toContain("학교 검색");
  });

  it("suppresses all normal navigation for a pending student administrator", () => {
    state.profile = { ...member, userStatus: "WITHDRAWAL_PENDING", role: "ADMIN" };
    const html = renderToStaticMarkup(<AppHeader />);
    expect(html).not.toContain("우리 학교 급식");
    expect(html).not.toContain("자녀 급식");
    expect(html).not.toContain("서비스 관리");
    expect(html).not.toContain('href="/schools"');
  });

  it("does not activate student navigation for a lookalike prefix", () => {
    state.pathname = "/student-other";
    expect(renderToStaticMarkup(<AppHeader />)).not.toContain('aria-current="page"');
  });

  it("preserves the student destination in the signed-out login link", () => {
    state.profile = undefined;
    state.authenticated = false;
    expect(renderToStaticMarkup(<AppHeader />)).toContain('href="/auth/login?next=preserved"');
  });
});
