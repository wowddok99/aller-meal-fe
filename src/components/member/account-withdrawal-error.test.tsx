import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MemberApiError } from "@/lib/member-api";
import { WithdrawalRequestErrorDetail, withdrawalRequestError } from "./account-withdrawal";

describe("탈퇴 예약 실패 안내", () => {
  it.each([
    [new MemberApiError(429, "rate limited"), "요청이 많습니다."],
    [new Error("unexpected"), "회원 탈퇴를 예약하지 못했습니다."],
  ])("상황과 다음 행동을 별도 줄로 표시한다", (reason, expectedDetail) => {
    const result = withdrawalRequestError(reason);
    expect(result.guidance).toBe(true);
    expect(renderToStaticMarkup(<WithdrawalRequestErrorDetail detail={result.detail} nextAction={result.nextAction} />)).toBe(`${expectedDetail}<br/>잠시 후 다시 시도해 주세요.`);
  });

  it("이미 예약된 경우에는 후속 행동을 임의로 추가하지 않는다", () => {
    const result = withdrawalRequestError(new MemberApiError(409, "conflict"));
    expect(result).toEqual({ detail: "이미 회원 탈퇴가 예약되어 있습니다.", nextAction: "", guidance: false });
  });
});
