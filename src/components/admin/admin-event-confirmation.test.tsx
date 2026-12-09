import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/page-heading", () => ({ PageHeading: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/notification-dlq-events", useSearchParams: () => new URLSearchParams() }));
import { AdminOperationList } from "./admin-operation-list";

describe("이벤트 재처리 확인", () => {
  it("작업 대상과 확인 질문을 대화상자 설명으로 연결한다", () => {
    const html = renderToStaticMarkup(<AdminOperationList title="DLQ 이벤트 목록" description="이벤트를 확인합니다." itemName="DLQ 이벤트" statusOptions={[]} load={vi.fn()} />);
    expect(html).toContain('aria-describedby="admin-operation-confirm-target admin-operation-confirm-description"');
    expect(html).toContain('id="admin-operation-confirm-target"');
    expect(html).toContain('id="admin-operation-confirm-description"');
    expect(html).toContain("이벤트 ID");
    expect(html).toContain("선택한 이벤트를 재처리할까요?");
  });
});
