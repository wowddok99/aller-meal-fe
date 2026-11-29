import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StudentApiError, type StudentProfile, type StudentMealQuery } from "@/lib/student-api";
const test = vi.hoisted(() => ({ query: "mode=daily&date=2026-11-20", state: { status: "loading" } as { status: string; profile?: StudentProfile }, mealState: { status: "loading" } as { status: string; error?: unknown; data?: StudentMealQuery }, onSaved: undefined as undefined | ((value: StudentProfile) => void), mealCalls: vi.fn(), commit: vi.fn(), load: vi.fn(), notify: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/student/meals", useSearchParams: () => new URLSearchParams(test.query), useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ isAuthenticated: true, sessionChecking: false, profile: { userStatus: "ACTIVE", usageType: "STUDENT", role: "MEMBER" } }) }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@/components/success-toast", () => ({ useSuccessToast: () => ({ notice: null, notify: test.notify }), SuccessToast: () => null }));
vi.mock("./use-student-profile", () => ({ useStudentProfile: () => ({ state: test.state, load: test.load, commit: (profile: StudentProfile) => { test.commit(profile); test.state = { status: "ready", profile }; } }) }));
vi.mock("./student-school-form", () => ({ StudentSchoolForm: ({ onSaved }: { onSaved: (profile: StudentProfile) => void }) => { test.onSaved = onSaved; return <p>inline school selection</p>; } }));
vi.mock("./use-student-meals", () => ({ useStudentMeals: (input: unknown) => { test.mealCalls(input); return { state: test.mealState, load: vi.fn() }; } }));
import { StudentMeals } from "./student-meals";
const profile: StudentProfile = { school: { id: "school-a", name: "우리학교", region: "서울", address: "주소" }, version: 1 };
beforeEach(() => { vi.clearAllMocks(); test.query = "mode=daily&date=2026-11-20"; test.state = { status: "loading" }; test.mealState = { status: "loading" }; test.onSaved = undefined; });

describe("student meals first use", () => {
  it("matches the child top card and controls and places the actual weekly response range in its footer", () => {
    test.state = { status: "ready", profile }; test.query = "mode=weekly&date=2026-11-23";
    test.mealState = { status: "ready", data: { schoolId: "school-a", profileVersion: 1, allergenStatus: "NONE", rangeStart: "2026-11-23", rangeEnd: "2026-11-29", collectionStatus: "READY", meals: [], pendingTargets: [] } };
    const html = renderToStaticMarkup(<StudentMeals />);
    const topCard = html.slice(html.indexOf("<section"), html.indexOf("</section>") + 10);
    expect(topCard).toContain("px-6 py-5 md:px-8 md:py-6"); expect(topCard).toContain("grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]");
    expect(topCard).toContain('role="group" aria-label="급식 조회 범위"'); expect(topCard).toContain("mt-4 border-t"); expect(topCard).toContain("2026-11-23 ~ 2026-11-29");
    expect(html).toContain("본인의 알레르기 기준으로 급식 위험 여부를 확인하세요."); expect(html).toContain("본인 관리"); expect(html).not.toContain(">급식 조회</h2>");
    expect(topCard).not.toContain("학교 변경"); expect(topCard).not.toContain("이메일 알림 설정");
  });
  it("waits for a saved school before showing meal controls", () => {
    const html = renderToStaticMarkup(<StudentMeals />);
    expect(html).toContain("우리 학교 급식"); expect(html).not.toContain('value="2026-11-20"');
    expect(html).not.toContain('aria-label="급식 조회 범위"');
    expect(test.mealCalls).not.toHaveBeenCalled();
  });
  it("uses later URL query changes without retaining the original mail date", () => {
    test.state = { status: "ready", profile };
    renderToStaticMarkup(<StudentMeals />); test.query = "mode=weekly&date=2026-11-23";
    const html = renderToStaticMarkup(<StudentMeals />);
    expect(html).toContain('value="2026-11-23"'); expect(html).toMatch(/aria-pressed="true"[^>]*>주간<\/button>/);
  });
  it("offers school selection inline only for confirmed school-not-set", () => {
    test.state = { status: "ready", profile: { school: null, version: null } };
    const html = renderToStaticMarkup(<StudentMeals />);
    expect(html).toContain("inline school selection");
    expect(html).not.toContain('aria-label="급식 조회 범위"');
    expect(test.mealCalls).not.toHaveBeenCalled();
  });
  it("keeps profile errors distinct from onboarding and does not request meals", () => {
    test.state = { status: "error" };
    const html = renderToStaticMarkup(<StudentMeals />);
    expect(html).toContain("학교 설정을 불러오지 못했습니다"); expect(html).toContain("다시 시도");
    expect(html).not.toContain("inline school selection"); expect(test.mealCalls).not.toHaveBeenCalled();
  });
  it("shows meals immediately after school-only save acknowledgement without optional settings", () => {
    test.state = { status: "ready", profile: { school: null, version: null } };
    renderToStaticMarkup(<StudentMeals />); test.onSaved?.(profile);
    const html = renderToStaticMarkup(<StudentMeals />);
    expect(test.commit).toHaveBeenCalledWith(profile); expect(test.notify).toHaveBeenCalledWith("학교를 저장했습니다.");
    expect(test.mealCalls).toHaveBeenCalledWith({ schoolId: "school-a", version: 1, mode: "daily", date: "2026-11-20" });
    expect(html).toContain("우리학교"); expect(html).not.toContain("inline school selection");
    expect(html).not.toContain(">급식 조회</h2>"); expect(html).toContain('value="2026-11-20"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>일간<\/button>/);
  });

  it("keeps school, title, date controls and unknown summary placeholders when meals fail", () => {
    test.state = { status: "ready", profile };
    test.mealState = { status: "error", error: new StudentApiError(503, "급식을 불러오지 못했습니다.", "SERVICE_UNAVAILABLE") };
    const html = renderToStaticMarkup(<StudentMeals />);
    expect(html).toContain("우리학교"); expect(html).toContain('value="2026-11-20"'); expect(html).toContain("다시 시도");
    expect(html).not.toContain('href="/student/settings/school"'); expect(html).toContain('href="/student/settings/allergens"'); expect(html).not.toContain('href="/student/settings/notifications"');
    expect(html).not.toContain("조회된 급식이 없습니다"); expect(html).toContain("조회 전");
  });

  it("offers current-context confirmation after a school or allergy version mismatch", () => {
    test.state = { status: "ready", profile };
    test.mealState = { status: "error", error: new StudentApiError(0, "현재 설정을 다시 확인해 주세요.", "STUDENT_CONTEXT_CHANGED") };
    expect(renderToStaticMarkup(<StudentMeals />)).toContain("다시 확인");
  });
});
