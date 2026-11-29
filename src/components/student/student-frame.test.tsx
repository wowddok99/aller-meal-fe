import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountProfileResponse } from "@/generated/api/member/models";

const state = vi.hoisted(() => ({ profile: undefined as AccountProfileResponse | undefined, authenticated: undefined as boolean | undefined, checking: false }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ profile: state.profile, isAuthenticated: state.authenticated, sessionChecking: state.checking, reloadAccount: vi.fn() }) }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock("@/components/auth/login-link", () => ({ LoginLink: () => <a href="/auth/login">로그인</a> }));
import { StudentFrame } from "./student-frame";

const profile: AccountProfileResponse = { displayName: "학생", email: "student@example.test", userStatus: "ACTIVE", role: "MEMBER", usageType: "STUDENT" };
beforeEach(() => { state.profile = profile; state.authenticated = true; state.checking = false; });
const render = () => renderToStaticMarkup(<StudentFrame title="우리 학교 급식" description="메뉴를 확인해 주세요." controls={<p>조회 날짜</p>}><p>protected student content</p></StudentFrame>);

describe("student content access boundary", () => {
  it.each(["MEMBER", "ADMIN"] as const)("allows confirmed ACTIVE STUDENT with independent %s role", (role) => {
    state.profile = { ...profile, role };
    expect(render()).toContain("protected student content");
  });
  it.each(["PARENT", null] as const)("does not mount student content for parent or legacy %s", (usageType) => {
    state.profile = { ...profile, usageType };
    const html = render();
    expect(html).not.toContain("protected student content");
    expect(html).toContain("학생 계정에서 이용할 수 있습니다");
    expect(html).toContain("우리 학교 급식");
    expect(html).toContain("조회 날짜");
  });
  it.each(["unknown", "checking", "signed-out", "pending"])("keeps page structure without protected data while %s", (condition) => {
    if (condition === "unknown") { state.profile = undefined; state.authenticated = undefined; }
    if (condition === "checking") state.checking = true;
    if (condition === "signed-out") state.authenticated = false;
    if (condition === "pending") state.profile = { ...profile, userStatus: "WITHDRAWAL_PENDING" };
    const html = render();
    expect(html).toContain("우리 학교 급식");
    expect(html).toContain("조회 날짜");
    expect(html).not.toContain("protected student content");
    if (condition === "unknown") expect(html).toContain("다시 시도");
    if (condition === "signed-out") expect(html).toContain('href="/auth/login"');
  });
});
