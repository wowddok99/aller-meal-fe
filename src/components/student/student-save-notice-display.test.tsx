import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ status: "loading", effects: [] as Array<() => void>, notify: vi.fn() }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(), useEffect: (effect: () => void) => { test.effects.push(effect); } }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ isAuthenticated: true, sessionChecking: false, profile: { displayName: "학생", email: "student@example.test", userStatus: "ACTIVE", usageType: "STUDENT" } }) }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock("./use-student-profile", () => ({ useStudentProfile: () => ({ state: { status: test.status, profile: { school: { id: "school-a", name: "학교", region: "서울", address: "주소" }, version: 1 } }, load: vi.fn(), commit: vi.fn() }) }));
vi.mock("@/components/success-toast", () => ({ useSuccessToast: () => ({ notice: null, notify: test.notify }), SuccessToast: () => null }));
import { StudentOverview } from "./student-overview";
import { createStudentSaveNotice, consumeStudentSaveNotice } from "./student-save-return";
beforeEach(() => { test.status = "loading"; test.effects = []; vi.clearAllMocks(); consumeStudentSaveNotice(""); });
describe("management save feedback after routing", () => {
  it("waits through loading/remount and shows the acknowledged save once the destination is ready", () => {
    const token = createStudentSaveNotice("알레르기 설정을 저장했습니다.", "student@example.test");
    function render() { renderToStaticMarkup(<StudentOverview settingsSaved={token} />); for (const effect of test.effects.splice(0)) effect(); }
    render(); expect(test.notify).not.toHaveBeenCalled();
    test.status = "ready"; render(); expect(test.notify).toHaveBeenCalledWith("알레르기 설정을 저장했습니다.");
    render(); expect(test.notify).toHaveBeenCalledOnce();
  });
});
