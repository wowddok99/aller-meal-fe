import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { StudentMealQuery } from "@/lib/student-api";
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
import { StudentMealView, getStudentMealSummary } from "./student-meal-view";
const data: StudentMealQuery = {
  schoolId: "school-a", profileVersion: 1, allergenStatus: "UNSET", rangeStart: "2026-11-20", rangeEnd: "2026-11-20", collectionStatus: "READY", retryAfterSeconds: 0, pendingTargets: [],
  meals: [{ mealId: "meal-a", mealDate: "2026-11-20", mealType: "LUNCH", sourceReceivedAt: "2026-11-20T00:00:00Z", labelingStatus: "LABELED", nutritionInfo: "700kcal", originInfo: "쌀: 국내산", origins: [{ ingredients: ["쌀"], origin: "국내산" }], riskLevel: null, riskVersion: null,
    items: [{ name: "쌀밥", rawText: "쌀밥", displayOrder: 1, labelingStatus: "LABELED", riskLevel: null, matchedAllergenCodes: [] }] }],
};
const render = (query = data) => renderToStaticMarkup(<StudentMealView data={query} onRefresh={vi.fn()} />);

describe("student menu and risk presentation", () => {
  it("shows UNSET menus and optional allergen link without safety badges, summaries or zero risk claims", () => {
    const html = render();
    expect(html).toContain("쌀밥"); expect(html).toContain("알레르기 기준을 설정하면 메뉴별 위험 여부를 확인할 수 있습니다.");
    expect(html).toContain('href="/student/settings/allergens"');
    expect(html).not.toContain("안전"); expect(html).toContain("위험 요약");
    expect(getStudentMealSummary(data)).toBeUndefined();
  });
  it("keeps menu date, meal type, nutrition and structured origins in keyboard-operable detail disclosures", () => {
    const html = render();
    expect(html).toContain("2026-11-20"); expect(html).toContain("점심");
    expect(html).toContain("영양 정보"); expect(html).not.toContain("700kcal");
    expect(html).toContain("원산지 정보"); expect(html).not.toContain("국내산");
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(2); expect(html).not.toContain("<details");
  });
  it.each(["NONE", "SET"] as const)("preserves server uncertainty for %s without converting it to SAFE", (allergenStatus) => {
    const query: StudentMealQuery = { ...data, allergenStatus, meals: [{ ...data.meals[0], riskLevel: "UNKNOWN", riskVersion: "v1", items: [{ ...data.meals[0].items[0], riskLevel: "LABELING_FAILED" }] }] };
    expect(getStudentMealSummary(query)).toEqual({ safe: 0, risky: 0, unknown: 1 });
    expect(render(query)).toContain("판별 실패");
  });
  it("counts only server-confirmed safe items and preserves pending labeling", () => {
    const item = data.meals[0].items[0];
    const query: StudentMealQuery = { ...data, allergenStatus: "SET", meals: [{ ...data.meals[0], riskLevel: "RISKY", riskVersion: "v1", items: [
      { ...item, riskLevel: "SAFE" }, { ...item, name: "확인 중 메뉴", riskLevel: "SAFE", labelingStatus: "PENDING" }, { ...item, name: "주의 메뉴", riskLevel: "RISKY", matchedAllergenCodes: [1] },
    ] }] };
    expect(getStudentMealSummary(query)).toEqual({ safe: 1, risky: 1, unknown: 1 });
    expect(renderToStaticMarkup(<StudentMealView data={query} allergenNames={new Map([[1, "난류"]])} onRefresh={vi.fn()} />)).toContain("난류");
  });
  it("keeps weekly dates separated and preserves raw source text", () => {
    const query: StudentMealQuery = { ...data, rangeEnd: "2026-11-23", meals: [...data.meals, { ...data.meals[0], mealId: "meal-b", mealDate: "2026-11-23", items: [{ ...data.meals[0].items[0], rawText: "쌀밥(원문)" }] }] };
    const html = render(query);
    expect(html).toContain("2026-11-20"); expect(html).toContain("2026-11-23"); expect(html).toContain("쌀밥(원문)");
  });
  it("distinguishes collecting 202 from confirmed no-meal and keeps pending targets plus server retry", () => {
    const query: StudentMealQuery = { ...data, collectionStatus: "COLLECTING", retryAfterSeconds: 3, meals: [], pendingTargets: [{ mealDate: "2026-11-20", mealType: "LUNCH" }] };
    const html = render(query);
    expect(html).toContain("급식을 수집하고 있습니다"); expect(html).toContain("3초"); expect(html).toContain("다시 확인");
    expect(html).toContain("1건 대기"); expect(html).not.toContain("조회된 급식이 없습니다");
  });
  it("does not invent a zero-second retry or safety summary when collection hints are unavailable", () => {
    const html = render({ ...data, collectionStatus: "COLLECTING", retryAfterSeconds: null, meals: [] });
    expect(html).not.toContain("0초"); expect(html).toContain("위험 요약");
  });
  it("shows confirmed no-meal only for READY without pending targets", () => {
    expect(render({ ...data, meals: [] })).toContain("조회된 급식이 없습니다");
    expect(render({ ...data, collectionStatus: "UNKNOWN", meals: [] })).not.toContain("조회된 급식이 없습니다");
  });
  it.each(["NONE", "SET", "UNSET"] as const)("keeps unknown empty collection unconfirmed for %s and offers a working refresh", (allergenStatus) => {
    const query: StudentMealQuery = { ...data, allergenStatus, collectionStatus: "UNKNOWN", meals: [] };
    const html = render(query);
    expect(getStudentMealSummary(query)).toBeUndefined();
    expect(html).toContain("급식 수집 상태를 확인하지 못했습니다");
    expect(html).not.toContain(">0<span");
    expect(html.match(/class="sr-only">조회 전/g)?.length ?? 0).toBe(allergenStatus === "UNSET" ? 0 : 3);
    expect(html).toContain("다시 확인"); expect(html).toContain("lucide-refresh-cw");
    const onRefresh = vi.fn();
    const fallback = StudentMealView({ data: query, onRefresh }).props.children[1];
    fallback.props.children[1].props.onClick();
    expect(onRefresh).toHaveBeenCalledOnce();
  });
  it.each(["NONE", "SET"] as const)("retains the child-style zero summary for confirmed empty %s meals", (allergenStatus) => {
    const html = render({ ...data, allergenStatus, meals: [] });
    expect(html).toContain("위험 요약"); expect(html).toContain("안전"); expect(html.match(/>0<span/g)).toHaveLength(3);
    expect(html).toContain("border-dashed border-zinc-300 bg-white p-10");
    expect(html).not.toContain("알레르기 없음으로 설정했습니다"); expect(html).not.toContain("조회 기간");
  });
});
