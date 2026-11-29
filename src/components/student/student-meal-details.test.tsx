import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StudentMealQuery } from "@/lib/student-api";
const state = vi.hoisted(() => ({ index: 0, values: [] as unknown[] }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(), useState: (initial: unknown) => { const index = state.index++; if (!(index in state.values)) state.values[index] = initial; return [state.values[index], (next: unknown) => { state.values[index] = typeof next === "function" ? next(state.values[index]) : next; }]; } }));
vi.mock("@/components/member/guarded-link", () => ({ GuardedLink: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a> }));
import { StudentMealView } from "./student-meal-view";
const data: StudentMealQuery = { schoolId: "school-a", profileVersion: 1, allergenStatus: "UNSET", rangeStart: "2026-11-20", rangeEnd: "2026-11-20", collectionStatus: "READY", meals: [{ mealId: "meal-a", mealDate: "2026-11-20", mealType: "LUNCH", sourceReceivedAt: "2026-11-20T00:00:00Z", labelingStatus: "LABELED", riskLevel: null, riskVersion: null, items: [], nutritionInfo: "700kcal", originInfo: "쌀: 국내산", origins: [{ ingredients: ["쌀"], origin: "국내산" }] }], pendingTargets: [] };
function nodes(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  if (typeof node.type === "function") return nodes((node.type as (props: unknown) => ReactNode)(node.props));
  return [node as ReactElement<Record<string, unknown>>, ...nodes(node.props.children)];
}
function render() { state.index = 0; return nodes(<StudentMealView data={data} onRefresh={vi.fn()} />); }
function toggle(label: string) { const button = render().find((node) => node.type === "button" && Array.isArray(node.props.children) && node.props.children.some((child) => isValidElement<{ children?: ReactNode }>(child) && child.props.children === label))!; (button.props.onClick as () => void)(); }
beforeEach(() => { state.index = 0; state.values = []; });
describe("child-equivalent meal detail controls", () => {
  it("opens nutrition and structured origins independently with aria-expanded buttons and closes them again", () => {
    expect(render().filter((node) => node.props["aria-expanded"] === false)).toHaveLength(2);
    toggle("영양 정보"); expect(render().some((node) => node.props.children === "700kcal")).toBe(true);
    toggle("원산지 정보"); expect(render().some((node) => node.props.children === "국내산")).toBe(true);
    expect(render().filter((node) => node.props["aria-expanded"] === true)).toHaveLength(2);
    toggle("영양 정보"); expect(render().some((node) => node.props.children === "700kcal")).toBe(false);
    expect(render().some((node) => node.props.children === "국내산")).toBe(true);
  });
});
