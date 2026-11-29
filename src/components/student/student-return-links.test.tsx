import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ isAuthenticated: true, sessionChecking: false, profile: { userStatus: "ACTIVE", usageType: "STUDENT" } }) }));
vi.mock("./use-student-profile", () => ({ useStudentProfile: () => ({ state: { status: "ready", profile: { school: { id: "school-a", name: "학교", region: "서울", address: "주소" }, version: 1 } }, load: vi.fn(), commit: vi.fn() }) }));
import { StudentSchoolSettings } from "./student-school-settings";
import { StudentAllergenSettings } from "./student-allergen-settings";
import { StudentNotificationSettings } from "./student-notification-settings";
import { StudentNotificationHistory } from "./student-notification-history";
describe("student management return links", () => {
  it.each([StudentSchoolSettings, StudentAllergenSettings, StudentNotificationSettings, StudentNotificationHistory])("returns each settings/history page to the management entry", (Component) => {
    const html = renderToStaticMarkup(<Component />);
    expect(html).toContain('href="/student"');
    if (Component === StudentSchoolSettings) {
      expect(html).toContain("본인 기본 정보를 확인하고 수정하세요.");
      expect(html).toContain("본인 관리");
      expect(html).not.toContain("우리 학교 관리로 돌아가기");
      expect(html).not.toContain("현재 학교를 확인하고 새 학교를 선택해 주세요.");
      expect(html).toContain("기본 정보"); expect(html).toContain("닉네임"); expect(html).toContain("취소"); expect(html).toContain("저장");
    } else expect(html).toContain('aria-label="현재 위치"');
  });
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
