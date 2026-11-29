import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudentEditorProps } from "./student-settings-frame";
const test = vi.hoisted(() => ({ push: vi.fn(), terminal: vi.fn(), editor: undefined as StudentEditorProps | undefined }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: test.push }) }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ isAuthenticated: true, sessionChecking: false, profile: { email: "student@example.test", userStatus: "ACTIVE", usageType: "STUDENT" } }) }));
vi.mock("@/components/member/edit-navigation-guard", () => ({ useEditNavigation: () => ({ runTerminalExit: (action: () => void) => { test.terminal(); action(); } }) }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("./use-student-profile", () => ({ useStudentProfile: () => ({ state: { status: "ready", profile: { school: { id: "school-a", name: "학교", region: "서울", address: "주소" }, version: 1 } }, load: vi.fn() }) }));
import { StudentSettingsFrame } from "./student-settings-frame";
import { consumeStudentSaveNotice, createStudentSaveNotice } from "./student-save-return";
beforeEach(() => { vi.clearAllMocks(); test.editor = undefined; consumeStudentSaveNotice(""); });
describe("acknowledged student settings return", () => {
  it.each(["알레르기 설정을 저장했습니다.", "이메일 알림 설정을 저장했습니다."])("returns through terminal exit only after the editor acknowledges %s", (message) => {
    renderToStaticMarkup(<StudentSettingsFrame title="설정" description="설정">{(props) => { test.editor = props; return <p>editor</p>; }}</StudentSettingsFrame>);
    expect(test.push).not.toHaveBeenCalled();
    test.editor?.onSaved(message); expect(test.terminal).toHaveBeenCalledOnce(); expect(test.push).toHaveBeenCalledOnce();
    const destination = new URL(test.push.mock.calls[0][0], "https://allermeal.test"); expect(destination.pathname).toBe("/student");
    const token = destination.searchParams.get("settingsSaved")!;
    expect(consumeStudentSaveNotice(token, "student@example.test")).toBe(message); expect(consumeStudentSaveNotice(token, "student@example.test")).toBeUndefined();
  });
  it("does not show another account's saved notice or accept a forged URL token", () => {
    const token = createStudentSaveNotice("저장했습니다.", "first@example.test"); expect(consumeStudentSaveNotice(token, "second@example.test")).toBeUndefined();
    createStudentSaveNotice("저장했습니다.", "first@example.test"); expect(consumeStudentSaveNotice("forged", "first@example.test")).toBeUndefined();
  });
});
