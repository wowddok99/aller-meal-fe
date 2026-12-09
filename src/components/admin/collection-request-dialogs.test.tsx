import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { CollectionJob } from "@/lib/admin-api";
import { CollectionRequestConfirmation } from "./collection-request-confirmation";
import { CollectionRequestResult } from "./collection-request-result";

const job = { schoolName: "테스트 학교", mealDate: "2026-12-08", mealType: "LUNCH" } as CollectionJob;

describe("급식 수집 요청 대화상자", () => {
  it.each([
    ["recollection", "해당 급식의 재수집을 요청할까요?"],
    ["execution", "해당 급식의 수집을 실행할까요?"],
  ] as const)("%s 확인에서 급식 대상을 먼저 보여준다", (kind, question) => {
    const html = renderToStaticMarkup(<CollectionRequestConfirmation job={job} kind={kind} onClose={vi.fn()} onConfirm={vi.fn()} />);
    for (const text of ["학교", "테스트 학교", "급식 날짜", "2026-12-08", "급식 구분", "점심", question]) expect(html).toContain(text);
    expect(html.indexOf("테스트 학교")).toBeLessThan(html.indexOf(question));
    expect(html).toContain('aria-describedby="collection-confirm-target collection-confirm-description"');
    expect(html).toContain('id="collection-confirm-target"');
    expect(html).toContain('id="collection-confirm-description"');
    expect(html).toContain("취소");
    expect(html).toContain("확인");
  });

  it("요청 결과와 부가 설명 및 정보 아이콘을 유지한다", () => {
    const html = renderToStaticMarkup(<CollectionRequestResult title="요청 결과" message="수집 요청이 접수되었습니다." description="목록에서 확인해 주세요." failureReason="오류 사유" onClose={vi.fn()} />);
    expect(html).toContain("수집 요청이 접수되었습니다.");
    expect(html).toContain("목록에서 확인해 주세요.");
    expect(html).toContain("실패 사유: ");
    expect(html).toContain("오류 사유");
    expect(html).toContain("<svg");
    expect(html).toContain('aria-describedby="collection-result-dialog-message"');
  });

  it.each([
    ["재수집 요청 결과를 확인하지 못했습니다.", "목록에서 현재 상태를 확인해 주세요."],
    ["상태가 변경되어 요청하지 못했습니다.", "최신 상태를 다시 확인해 주세요."],
  ])("상태 안내와 후속 행동을 이어 표시한다", (message, description) => {
    const html = renderToStaticMarkup(<CollectionRequestResult title="결과 확인 안내" message={message} description={description} continuation onClose={vi.fn()} />);
    expect(html).toContain(message);
    expect(html).toContain(description);
    expect(html).toContain("font-normal");
    expect(html).not.toContain("mt-0.5");
    expect(html).toContain("<svg");
  });
});
