import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { StudentNotificationHistory } from "@/lib/student-api";
import { StudentApiError } from "@/lib/student-api";
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { StudentHistoryTable, getStudentNotificationMealUrl } from "./student-notification-history";
const history: StudentNotificationHistory = { notifications: [{ notificationId: "notification-a", notificationDate: "2026-11-20", channel: "EMAIL", reason: "NO_MEAL", status: "SENT", attemptCount: 1, sentAt: "2026-11-20T00:00:00Z", failureCode: null, createdAt: "2026-11-20T00:00:00Z", updatedAt: "2026-11-20T00:00:00Z" }], page: 1, pageSize: 10, totalCount: 21 };
const render = (state: Parameters<typeof StudentHistoryTable>[0]["state"]) => renderToStaticMarkup(<StudentHistoryTable state={state} page={1} onPage={vi.fn()} onRetry={vi.fn()} />);
describe("student own notification history", () => {
  it("uses understandable reasons/status and the exact student's date link", () => {
    const html = render({ status: "ready", data: history });
    expect(html).toContain("급식 정보 없음"); expect(html).toContain("발송 완료"); expect(html).toContain("총 21건");
    expect(html).toContain('href="/student/meals?mode=daily&amp;date=2026-11-20"');
    expect(html).not.toContain("자녀"); expect(html).not.toContain("childId");
    expect(html).toContain("1 / 3");
    expect(html).toMatch(/<dl[^>]*>/);
    expect(html).toMatch(/<dt[^>]*md:sr-only[^>]*>발송 상태<\/dt><dd[^>]*><span[^>]*>발송 완료<\/span>/);
    expect(html.match(/<dt /g)).toHaveLength(6);
    expect(html.match(/<dd /g)).toHaveLength(6);
  });
  it("keeps unknown metadata and nullable send/failure values without treating them as success", () => {
    const item = { ...history.notifications[0], status: "NEW_STATUS", reason: "NEW_REASON", sentAt: null, failureCode: null };
    const html = render({ status: "ready", data: { ...history, notifications: [item] } });
    expect(html).toContain("NEW_STATUS"); expect(html).toContain("NEW_REASON"); expect(html).not.toContain("발송 완료");
  });
  it("keeps title and column headings while a failure count remains unknown", () => {
    const html = render({ status: "error", error: new StudentApiError(503, "다시 시도해 주세요.", "SERVICE_UNAVAILABLE") });
    for (const text of ["알림 발송 이력", "알림일", "채널", "알림 발생 사유", "발송 상태", "발송 시각", "실패 코드", "다시 시도"]) expect(html).toContain(text);
    expect(html).toContain("총 -건"); expect(html).not.toContain("총 0건"); expect(html).not.toContain("표시할 알림 이력이 없습니다");
  });
  it("shows empty history only after a successful server response", () => {
    expect(render({ status: "ready", data: { notifications: [], page: 1, pageSize: 10, totalCount: 0 } })).toContain("표시할 알림 이력이 없습니다");
    expect(render({ status: "loading" })).not.toContain("표시할 알림 이력이 없습니다");
  });
  it("offers a real school selection path when the school is not set", () => {
    expect(render({ status: "error", error: new StudentApiError(409, "학교를 선택해 주세요.", "STUDENT_SCHOOL_NOT_SET") })).toContain('href="/student/settings/school"');
  });
  it("does not build meal links from invalid notification dates", () => {
    expect(getStudentNotificationMealUrl("2026-02-30")).toBeUndefined();
    expect(getStudentNotificationMealUrl("//outside.test")).toBeUndefined();
    expect(getStudentNotificationMealUrl("2026-11-20")).toBe("/student/meals?mode=daily&date=2026-11-20");
  });
});
