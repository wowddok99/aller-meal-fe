import { SchoolSearchField, SchoolSearchResults } from "@/components/member/school-selection";
import { isValidElement, type ReactNode, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>, search: vi.fn(), save: vi.fn(), get: vi.fn(), saved: vi.fn(), blocked: false, guard: { dirty: false, busy: false } }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(),
  useState: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = initial; return [test.slots[i], (value: unknown) => { test.slots[i] = value; }]; },
  useRef: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = { current: initial }; return test.slots[i]; },
  useEffect: (effect: () => void | (() => void)) => { test.effects.push(effect); },
}));
vi.mock("@/lib/member-api", async (original) => ({ ...await original<typeof import("@/lib/member-api")>(), searchSchools: test.search }));
vi.mock("@/lib/student-api", async (original) => ({ ...await original<typeof import("@/lib/student-api")>(), saveStudentSchool: test.save, getStudentProfile: test.get }));
vi.mock("@/components/member/mutation-recovery", () => ({ useMutationRecovery: () => ({ unknown: test.blocked, isBlocked: () => test.blocked, markUnknown: () => { test.blocked = true; } }) }));
vi.mock("@/components/member/edit-navigation-guard", () => ({ useUnsavedChangesGuard: (state: typeof test.guard) => { test.guard = state; return { requestLeave: (action: () => void) => action(), runTerminalExit: (action: () => void) => action() }; } }));
import { StudentApiError } from "@/lib/student-api";
import { StudentSchoolForm } from "./student-school-form";
const school = { id: "school-a", name: "우리학교", region: "서울", address: "서울시 주소", neisSchoolCode: "A", educationOfficeCode: "B" };
const profile = { school: null, version: null };
function nodes(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!isValidElement<{ children?: ReactNode; action?: ReactNode }>(node)) return [];
  if ([SchoolSearchField, SchoolSearchResults].some((component) => component === node.type)) return nodes((node.type as (props: unknown) => ReactNode)(node.props));
  return [node as ReactElement<Record<string, unknown>>, ...nodes(node.props.children), ...nodes(node.props.action)];
}
function render() { test.index = 0; return StudentSchoolForm({ profile, onSaved: test.saved }); }
function find(predicate: (node: ReactElement<Record<string, unknown>>) => boolean) { return nodes(render()).find(predicate)!; }
const event = { preventDefault: vi.fn() };
async function trigger(node: ReactElement<Record<string, unknown>>, prop: string, value: unknown = event) { return (node.props[prop] as (event: unknown) => Promise<void> | void)(value); }
async function search() {
  await trigger(find((n) => n.type === "input" && n.props.type === "search"), "onChange", { target: { value: "우리학교" } });
  await trigger(find((n) => n.type === "button" && n.props.children === "검색"), "onClick");
}
async function select() { await trigger(find((n) => n.type === "input" && n.props.type === "radio"), "onChange"); }
beforeEach(() => {
  test.index = 0; test.slots = []; test.effects = []; test.blocked = false; test.saved.mockReset(); test.get.mockReset(); test.save.mockReset(); test.search.mockReset();
  test.search.mockResolvedValue({ schools: [school] }); test.save.mockResolvedValue({ school, version: 1 });
  render(); test.effects.shift()?.();
});
afterEach(() => vi.unstubAllGlobals());

describe("student school-only editor", () => {
  it("searches on Enter without submitting the outer form or interrupting Korean input", async () => {
    const input = () => find((node) => node.type === "input" && node.props.type === "search");
    await trigger(input(), "onChange", { target: { value: "우리학교" } });
    const preventDefault = vi.fn();
    for (const nativeEvent of [{ isComposing: true, keyCode: 13 }, { isComposing: false, keyCode: 229 }]) {
      await trigger(input(), "onKeyDown", { key: "Enter", nativeEvent, preventDefault });
    }
    expect(test.search).not.toHaveBeenCalled();
    await trigger(input(), "onKeyDown", { key: "Enter", nativeEvent: { isComposing: false, keyCode: 13 }, preventDefault });
    expect(test.search).toHaveBeenCalledOnce();
    expect(preventDefault).toHaveBeenCalledTimes(4);
    expect(test.save).not.toHaveBeenCalled();
  });

  it("searches actual public schools, exposes address and radio selection, and saves only schoolId", async () => {
    expect(nodes(render()).some((n) => n.type === "button" && n.props.type === "submit")).toBe(false);
    await search();
    expect(nodes(render()).some((n) => n.type === "button" && n.props.type === "submit")).toBe(false);
    await select();
    expect(nodes(render()).some((n) => n.type === "button" && n.props.type === "submit")).toBe(true);
    expect(nodes(render()).some((n) => n.type === "p" && Array.isArray(n.props.children) && n.props.children.includes("선택한 학교: "))).toBe(false);
    expect(test.search).toHaveBeenCalledWith("우리학교");
    expect(nodes(render()).some((n) => n.props.children === school.address)).toBe(true);
    expect(find((n) => n.type === "input" && n.props.type === "radio").props.checked).toBe(true);
    expect(test.guard.dirty).toBe(true);
    await trigger(render(), "onSubmit");
    expect(test.save).toHaveBeenCalledWith({ schoolId: "school-a" }, { mutationErrorDisplay: "local" });
    expect(test.saved).toHaveBeenCalledWith({ school, version: 1 });
    render(); expect(test.guard.dirty).toBe(false);
  });
  it("requires an explicit selection and never adds student name, grade, class or settings fields", async () => {
    await trigger(render(), "onSubmit");
    expect(test.save).not.toHaveBeenCalled();
    expect(nodes(render()).filter((n) => n.type === "input").map((n) => n.props.type)).toEqual(["search"]);
  });
  it("keeps failed searches distinct from a successful empty result", async () => {
    test.search.mockRejectedValueOnce(new Error("unavailable"));
    await search();
    expect(test.slots).toContain("학교를 검색하지 못했습니다. 학교명을 확인한 뒤 다시 시도해 주세요.");
    test.search.mockResolvedValueOnce({ schools: [] }); await search();
    expect(test.slots).toContain("");
    expect(nodes(render()).some((n) => n.props.children === "검색 결과가 없습니다. 학교명을 다시 확인해 주세요.")).toBe(true);
  });
  it("blocks duplicate saves and acknowledges only after the response", async () => {
    await search(); await select();
    let finish!: (value: unknown) => void;
    test.save.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const first = trigger(render(), "onSubmit"); await trigger(render(), "onSubmit");
    expect(test.save).toHaveBeenCalledOnce(); expect(test.saved).not.toHaveBeenCalled();
    finish({ school, version: 1 }); await first;
    expect(test.saved).toHaveBeenCalledOnce();
  });
  it("keeps unknown saves blocked even after checking current state without replaying the write", async () => {
    await search(); await select();
    test.save.mockRejectedValueOnce(new StudentApiError(0, "unknown", "MUTATION_RESULT_UNKNOWN"));
    await trigger(render(), "onSubmit");
    expect(test.blocked).toBe(true); expect(test.saved).not.toHaveBeenCalled();
    test.get.mockResolvedValue({ school, version: 1 });
    await trigger(find((n) => n.type === "button" && Array.isArray(n.props.children) && n.props.children.includes("다시 확인")), "onClick");
    await trigger(render(), "onSubmit");
    expect(test.save).toHaveBeenCalledOnce(); expect(test.get).toHaveBeenCalledOnce();
    expect(test.saved).not.toHaveBeenCalled();
  });
  it("ignores an old search when its keyword changes", async () => {
    await search(); await select();
    expect(nodes(render()).some((n) => n.type === "button" && n.props.type === "submit")).toBe(true);
    let finish!: (value: unknown) => void;
    test.search.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const pending = search(); await Promise.resolve();
    await trigger(find((n) => n.type === "input" && n.props.type === "search"), "onChange", { target: { value: "다른학교" } });
    finish({ schools: [school] }); await pending;
    expect(nodes(render()).some((n) => n.type === "input" && n.props.type === "radio")).toBe(false);
    expect(nodes(render()).some((n) => n.type === "button" && n.props.type === "submit")).toBe(false);
  });
  it("lets an unresolved first-use editor reopen the same dated meal page without replaying its mutation", async () => {
    await search(); await select(); test.save.mockRejectedValueOnce(new StudentApiError(0, "unknown", "MUTATION_RESULT_UNKNOWN")); await trigger(render(), "onSubmit");
    const assign = vi.fn(); vi.stubGlobal("window", { location: { pathname: "/student/meals", search: "?mode=daily&date=2026-11-20", hash: "#lunch", assign } });
    await trigger(find((n) => n.type === "button" && n.props.children === "급식에서 현재 학교 확인"), "onClick");
    expect(assign).toHaveBeenCalledWith("/student/meals?mode=daily&date=2026-11-20#lunch"); expect(test.save).toHaveBeenCalledOnce(); expect(test.saved).not.toHaveBeenCalled();
  });
});
