import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ isAuthenticated: true, sessionChecking: false, profile: { displayName: "학생닉네임", userStatus: "ACTIVE", usageType: "STUDENT" } }) }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock("./use-student-profile", () => ({ useStudentProfile: () => ({ state: { status: "ready", profile: { school: { id: "school-a", name: "등록한학교", region: "서울", address: "주소" }, version: 1 } }, load: vi.fn(), commit: vi.fn() }) }));
import { StudentAllergenSettings } from "./student-allergen-settings";
import { StudentNotificationSettings } from "./student-notification-settings";
import { StudentNotificationHistory } from "./student-notification-history";
import { StudentIdentity } from "./student-identity";
describe("child-equivalent student page structure", () => {
  it.each([StudentAllergenSettings, StudentNotificationSettings, StudentNotificationHistory])("keeps nickname/school summary and management breadcrumb without grade or class", (Component) => {
    const html = renderToStaticMarkup(<Component />);
    expect(html).toContain("학생닉네임"); expect(html).toContain("등록한학교"); expect(html).toContain('aria-label="현재 위치"'); expect(html).toContain('href="/student"');
    expect(html).not.toContain("학년"); expect(html).not.toContain("자녀");
  });
  it("uses only confirmed student identity, without a child badge or an address card", () => {
    const html = renderToStaticMarkup(<StudentIdentity schoolName="등록한학교" />);
    expect(html).toContain("학생닉네임"); expect(html).toContain("등록한학교"); expect(html).not.toContain("학년");
  });
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
