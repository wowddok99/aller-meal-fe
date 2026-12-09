import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiNotice } from "./api-notice";

describe("모달 안내", () => {
  it("결과 미확인과 다음 행동을 같은 굵기와 간격으로 표시한다", () => {
    const html = renderToStaticMarkup(<ApiNotice modal continuation title="결과를 확인하지 못했습니다.">현재 상태를 다시 확인해 주세요.</ApiNotice>);
    expect(html).toContain("결과를 확인하지 못했습니다.");
    expect(html).toContain("현재 상태를 다시 확인해 주세요.");
    expect(html).toContain("font-normal");
    expect(html).not.toContain("mt-0.5");
    expect(html).toContain("<svg");
  });

  it("결과와 보충 설명은 구분하고 모달 외 안내는 기존 간격을 유지한다", () => {
    const modal = renderToStaticMarkup(<ApiNotice modal title="요청이 접수되었습니다.">접수 결과를 확인할 수 있습니다.</ApiNotice>);
    const general = renderToStaticMarkup(<ApiNotice title="일반 안내">추가 설명</ApiNotice>);
    expect(modal).toContain("font-semibold");
    expect(modal).toContain("mt-0.5");
    expect(general).toContain("mt-1 leading-6");
    expect(general).toContain("<svg");
  });
});
