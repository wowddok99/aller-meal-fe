import { MemberSettingsActions } from "@/components/member/member-settings-actions";
import { AllergenNoneOption, AllergenOptions, AllergenSelectionSummary } from "@/components/member/allergen-selection";
import { isValidElement, type ReactNode, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>, catalog: vi.fn(), get: vi.fn(), profile: vi.fn(), put: vi.fn(), saved: vi.fn(), reload: vi.fn(), blocked: false }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(),
  useState: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = initial; return [test.slots[i], (value: unknown) => { test.slots[i] = value; }]; },
  useRef: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = { current: initial }; return test.slots[i]; },
  useCallback: (fn: unknown) => fn, useEffect: (effect: () => void | (() => void)) => { test.effects.push(effect); },
}));
vi.mock("@/lib/member-api", async (original) => ({ ...await original<typeof import("@/lib/member-api")>(), getAllergens: test.catalog }));
vi.mock("@/lib/student-api", async (original) => ({ ...await original<typeof import("@/lib/student-api")>(), getStudentAllergens: test.get, getStudentProfile: test.profile, replaceStudentAllergens: test.put }));
vi.mock("@/components/member/mutation-recovery", () => ({ useMutationRecovery: () => ({ unknown: test.blocked, isBlocked: () => test.blocked, markUnknown: () => { test.blocked = true; } }) }));
vi.mock("@/components/member/edit-navigation-guard", () => ({ useUnsavedChangesGuard: () => ({ requestLeave: (fn: () => void) => fn() }) }));
import { StudentAllergenEditor } from "./student-allergen-settings";
import { StudentApiError } from "@/lib/student-api";
const context = { school: { id: "school-a", name: "학교", region: "서울", address: "주소" }, version: 1 };
function nodes(node: ReactNode): ReactElement<Record<string, unknown>>[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement<{ children?: ReactNode; action?: ReactNode }>(node)) return []; if ([AllergenNoneOption, AllergenOptions, AllergenSelectionSummary, MemberSettingsActions].some((component) => component === node.type)) return nodes((node.type as (props: unknown) => ReactNode)(node.props)); return [node as ReactElement<Record<string, unknown>>, ...nodes(node.props.children), ...nodes(node.props.action)]; }
const RenderEditor = () => { test.index = 0; return StudentAllergenEditor({ context, onSaved: test.saved, onReload: test.reload }); };
const find = (testNode: (node: ReactElement<Record<string, unknown>>) => boolean) => nodes(RenderEditor()).find(testNode)!;
const trigger = async (node: ReactElement<Record<string, unknown>>, prop = "onClick") => (node.props[prop] as () => Promise<void> | void)();
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const save = async () => { await trigger(find((n) => n.type === "button" && (n.props.children === "저장" || Array.isArray(n.props.children) && n.props.children.some((value) => value === "저장" || value === "저장 중")))); await settle(); };
beforeEach(() => {
  test.index = 0; test.slots = []; test.effects = []; test.blocked = false; vi.clearAllMocks();
  test.catalog.mockResolvedValue([{ code: 1, name: "난류" }, { code: 7, name: "고등어" }]);
  test.get.mockResolvedValue({ status: "UNSET", allergenCodes: [], updatedAt: null }); test.profile.mockResolvedValue(context);
  test.put.mockResolvedValue({ status: "NONE", allergenCodes: [], updatedAt: "2026-11-20T00:00:00Z" });
});
async function load() { RenderEditor(); const cleanup = test.effects.shift()?.(); await settle(); return cleanup; }

describe("student allergy editor boundaries", () => {
  it("does not save an untouched UNSET and accepts an explicit NONE decision", async () => {
    await load(); await save(); expect(test.put).not.toHaveBeenCalled();
    await trigger(find((n) => n.type === "input" && n.props["aria-label"] === "알레르기 없음"), "onChange");
    await save();
    expect(test.put).toHaveBeenCalledWith({ status: "NONE", allergenCodes: [] }, { mutationErrorDisplay: "local" });
    expect(test.saved).toHaveBeenCalledWith("알레르기 설정을 저장했습니다.");
  });
  it("restores server SET codes without dropping them when catalog entries are missing", async () => {
    test.get.mockResolvedValue({ status: "SET", allergenCodes: [99], updatedAt: "2026-11-20T00:00:00Z" });
    await load();
    expect(test.slots.some((value) => value instanceof Error)).toBe(true);
    expect(nodes(RenderEditor()).some((n) => n.type === "input")).toBe(false);
    expect(test.put).not.toHaveBeenCalled();
  });
  it("offers child-equivalent selection summary, clear and cancel without making clear an implicit NONE", async () => {
    await load(); await trigger(find((n) => n.type === "input" && n.props["aria-label"] === "난류"), "onChange");
    expect(nodes(RenderEditor()).some((n) => n.type === "span" && Array.isArray(n.props.children) && n.props.children.join("") === "선택한 성분 (1개)")).toBe(true);
    await trigger(find((n) => n.type === "button" && n.props.children === "선택 해제")); await save();
    expect(test.put).not.toHaveBeenCalled();
    expect(find((n) => n.type === "input" && n.props["aria-label"] === "알레르기 없음").props.checked).toBe(false);
    expect(nodes(RenderEditor()).some((n) => n.props.children === "취소" && n.props.href === "/student")).toBe(true);
    const group = find((n) => n.type === "div" && typeof n.props.className === "string" && n.props.className.includes("grid-cols-2"));
    expect(group.props.className).toContain("md:flex md:w-auto");
    expect(nodes(group).filter((n) => n.props.children === "취소" || n.type === "button").every((n) => (n.props.className as string).includes("w-full") && (n.props.className as string).includes("md:w-24"))).toBe(true);
  });
  it("does not expose a writable NONE default after the public list fails", async () => {
    test.catalog.mockRejectedValue(new Error("catalog unavailable")); await load();
    expect(nodes(RenderEditor()).some((n) => n.type === "input")).toBe(false); expect(test.put).not.toHaveBeenCalled();
  });
  it("rejects changed school/version before sending a mutation", async () => {
    await load(); await trigger(find((n) => n.type === "input" && n.props["aria-label"] === "알레르기 없음"), "onChange");
    test.profile.mockResolvedValue({ ...context, version: 2 }); await save();
    expect(test.put).not.toHaveBeenCalled(); expect(test.saved).not.toHaveBeenCalled();
  });
  it("does not clear an unknown write through a GET or replay it", async () => {
    await load(); await trigger(find((n) => n.type === "input" && n.props["aria-label"] === "알레르기 없음"), "onChange");
    test.put.mockRejectedValueOnce(new StudentApiError(0, "unconfirmed", "MUTATION_RESULT_UNKNOWN")); await save();
    const check = find((n) => n.type === "button" && Array.isArray(n.props.children) && n.props.children.includes("다시 확인"));
    await trigger(check); await save(); expect(test.put).toHaveBeenCalledOnce(); expect(test.saved).not.toHaveBeenCalled();
  });
  it("ignores a load after the old school/session editor unmounts", async () => {
    let finish!: (value: unknown) => void; test.get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    RenderEditor(); const cleanup = test.effects.shift()?.(); if (typeof cleanup === "function") cleanup();
    finish({ status: "NONE", allergenCodes: [], updatedAt: null }); await settle();
    expect(nodes(RenderEditor()).some((n) => n.type === "input")).toBe(false);
  });
  it("blocks duplicate saves and ignores a late acknowledgement after school/session cleanup", async () => {
    const cleanup = await load(); await trigger(find((n) => n.type === "input" && n.props["aria-label"] === "알레르기 없음"), "onChange");
    let finish!: (value: unknown) => void; test.put.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    await save(); await save(); expect(test.put).toHaveBeenCalledOnce();
    if (typeof cleanup === "function") cleanup(); finish({ status: "NONE", allergenCodes: [], updatedAt: "2026-11-20T00:00:00Z" }); await settle();
    expect(test.saved).not.toHaveBeenCalled();
  });
});
