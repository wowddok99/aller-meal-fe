import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudentProfile } from "@/lib/student-api";
const test = vi.hoisted(() => ({ state: { status: "loading" } as { status: string; profile?: StudentProfile }, commit: vi.fn(), notify: vi.fn(), saved: undefined as undefined | ((profile: StudentProfile) => void) }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ isAuthenticated: true, sessionChecking: false, profile: { displayName: "김하늘", userStatus: "ACTIVE", usageType: "STUDENT" } }) }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...props}>{children}</a> }));
vi.mock("./use-student-profile", () => ({ useStudentProfile: () => ({ state: test.state, load: vi.fn(), commit: (profile: StudentProfile) => { test.commit(profile); test.state = { status: "ready", profile }; } }) }));
vi.mock("./student-school-form", () => ({ StudentSchoolForm: ({ onSaved }: { onSaved: (profile: StudentProfile) => void }) => { test.saved = onSaved; return <p>학교 검색 선택 폼</p>; } }));
vi.mock("@/components/success-toast", () => ({ SuccessToast: () => null, useSuccessToast: () => ({ notice: null, notify: test.notify }) }));
import { StudentOverview } from "./student-overview";
const profile: StudentProfile = { school: { id: "school-a", name: "우리학교", region: "서울", address: "서울시 주소" }, version: 1 };
beforeEach(() => { vi.clearAllMocks(); test.state = { status: "loading" }; test.saved = undefined; });
describe("student management overview", () => {
  it("restores the school card with the same four management rows and no child selector or registration", () => {
    test.state = { status: "ready", profile };
    const html = renderToStaticMarkup(<StudentOverview />);
    for (const text of ["김하늘", "우리학교", "우리 학교 급식", "알레르기", "알림 설정", "알림 이력"]) expect(html).toContain(text);
    for (const path of ["/student/meals", "/student/settings/allergens", "/student/settings/notifications", "/student/notifications"]) expect(html).toContain(`href="${path}"`);
    expect(html).toMatch(/<h2[^>]*>김하늘<\/h2>/);
    expect(html).not.toContain("서울시 주소");
    expect(html).toContain('aria-haspopup="menu"'); expect(html).not.toContain("자녀 등록"); expect(html).not.toContain('role="tab"'); expect(html).not.toContain("급식 조회");
  });
  it("shows the school form only for confirmed no-school and switches to a card on save ACK", () => {
    test.state = { status: "ready", profile: { school: null, version: null } };
    expect(renderToStaticMarkup(<StudentOverview />)).toContain("학교 검색 선택 폼");
    test.saved?.(profile);
    expect(test.commit).toHaveBeenCalledWith(profile); expect(test.notify).toHaveBeenCalledWith("학교를 저장했습니다.");
    const html = renderToStaticMarkup(<StudentOverview />);
    expect(html).toContain("우리학교"); expect(html).not.toContain("학교 검색 선택 폼"); expect(html).not.toContain("급식 정보를 불러오고");
  });
  it("keeps errors distinct from onboarding", () => {
    test.state = { status: "error" }; const html = renderToStaticMarkup(<StudentOverview />);
    expect(html).toContain("학교 설정을 불러오지 못했습니다"); expect(html).toContain("다시 시도"); expect(html).not.toContain("학교 검색 선택 폼");
  });
  it("keeps the page heading during school loading", () => {
    const html = renderToStaticMarkup(<StudentOverview />); expect(html).toContain("우리 학교 급식"); expect(html).toContain("학교 설정을 불러오고 있습니다");
  });
});
