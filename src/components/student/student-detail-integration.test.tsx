import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { StudentDetailForm } from "./student-detail-form";
const test = vi.hoisted(() => ({ editor: undefined as ComponentProps<typeof StudentDetailForm> | undefined, update: vi.fn(), reload: vi.fn(), notify: vi.fn(), commit: vi.fn(), push: vi.fn(), terminal: vi.fn() }));
vi.mock("@/components/member/edit-navigation-guard", () => ({ useEditNavigation: () => ({ runTerminalExit: (action: () => void) => { test.terminal(); action(); } }) }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ isAuthenticated: true, sessionChecking: false, profile: { displayName: "기존닉네임", userStatus: "ACTIVE", usageType: "STUDENT" }, reloadAccount: test.reload }) }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@/components/success-toast", () => ({ useSuccessToast: () => ({ notice: null, notify: test.notify }), SuccessToast: () => null }));
vi.mock("./use-student-profile", () => ({ useStudentProfile: () => ({ state: { status: "ready", profile: { school: { id: "school-a", name: "학교", region: "서울", address: "주소" }, version: 1 } }, load: vi.fn(), commit: test.commit }) }));
vi.mock("@/lib/student-api", () => ({ updateStudentDisplayName: test.update }));
vi.mock("./student-detail-form", () => ({ StudentDetailForm: (props: ComponentProps<typeof StudentDetailForm>) => { test.editor = props; return <p>기본 정보 수정 폼</p>; } }));
import { StudentSchoolSettings } from "./student-school-settings";
import { consumeStudentSaveNotice } from "./student-save-return";
beforeEach(() => { vi.clearAllMocks(); test.editor = undefined; test.update.mockResolvedValue({ displayName: "새닉네임" }); });
describe("live student edit route wiring", () => {
  it("uses generated nickname adapter while deferring identity refresh and full success until the complete edit ACK", async () => {
    const html = renderToStaticMarkup(<StudentSchoolSettings />); expect(html).toContain("수정"); expect(html).toContain("기본 정보 수정 폼");
    await test.editor?.saveDisplayName("새닉네임"); expect(test.update).toHaveBeenCalledWith("새닉네임", { mutationErrorDisplay: "local" }); expect(test.reload).not.toHaveBeenCalled(); expect(test.notify).not.toHaveBeenCalled();
    test.editor?.onSaved({ school: { id: "school-b", name: "새학교", region: "부산", address: "주소" }, version: 2 });
    expect(test.commit).toHaveBeenCalledOnce(); expect(test.reload).toHaveBeenCalledOnce(); expect(test.terminal).toHaveBeenCalledOnce();
    const destination = new URL(test.push.mock.calls[0][0], "https://allermeal.test"); expect(destination.pathname).toBe("/student");
    expect(consumeStudentSaveNotice(destination.searchParams.get("settingsSaved")!)).toBe("기본 정보를 저장했습니다.");
  });
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: test.push }) }));
