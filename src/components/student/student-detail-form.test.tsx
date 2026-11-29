import { SchoolSearchField, SchoolSearchResults, SelectedSchoolField } from "@/components/member/school-selection";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>, saveName: vi.fn(), saveSchool: vi.fn(), get: vi.fn(), getAccount: vi.fn(), search: vi.fn(), saved: vi.fn(), blocked: false, accountName: "기존닉네임" as string | null }));
vi.mock("@/generated/api/member", () => ({ getAccountProfile: test.getAccount }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(), useState: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = initial; return [test.slots[i], (v: unknown) => { test.slots[i] = v; }]; }, useRef: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = { current: initial }; return test.slots[i]; }, useEffect: (fn: () => void | (() => void)) => { test.effects.push(fn); } }));
vi.mock("@/components/account-access-provider", () => ({ useAccountAccess: () => ({ profile: { displayName: test.accountName } }) }));
vi.mock("@/components/member/edit-navigation-guard", () => ({ useUnsavedChangesGuard: vi.fn() }));
vi.mock("@/components/member/mutation-recovery", () => ({ useMutationRecovery: () => ({ unknown: test.blocked, isBlocked: () => test.blocked, markUnknown: () => { test.blocked = true; } }) }));
vi.mock("@/lib/member-api", () => ({ searchSchools: test.search }));
vi.mock("@/lib/student-api", async (original) => ({ ...await original<typeof import("@/lib/student-api")>(), saveStudentSchool: test.saveSchool, getStudentProfile: test.get }));
import { ApiClientError } from "@/shared/api/api-client-error";
import { StudentDetailForm } from "./student-detail-form";
const profile = { school: { id: "school-a", name: "학교A", region: "서울", address: "주소" }, version: 1 };
const next = { id: "school-b", name: "학교B", region: "부산", address: "새주소" };
function nodes(node: ReactNode): ReactElement<Record<string, unknown>>[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement<{children?: ReactNode; action?: ReactNode}>(node)) return []; if ([SchoolSearchField, SchoolSearchResults, SelectedSchoolField].some((component) => component === node.type)) return nodes((node.type as (props: unknown) => ReactNode)(node.props)); return [node as ReactElement<Record<string, unknown>>, ...nodes(node.props.children), ...nodes(node.props.action)]; }
const RenderForm = () => { test.index = 0; return StudentDetailForm({ profile, saveDisplayName: test.saveName, onSaved: test.saved }); };
const find = (predicate: (node: ReactElement<Record<string, unknown>>) => boolean) => nodes(RenderForm()).find(predicate)!;
const fire = async (node: ReactElement<Record<string, unknown>>, prop: string, event: unknown = { preventDefault: vi.fn() }) => (node.props[prop] as (event: unknown) => Promise<void> | void)(event);
const name = (value: string) => fire(find((node) => node.type === "input" && node.props.type !== "search"), "onChange", { target: { value } });
async function selectSchool() { await fire(find((n) => n.type === "button" && n.props.children === "학교 변경"), "onClick"); await fire(find((n) => n.props.type === "search"), "onChange", { target: { value: "학교B" } }); await fire(find((n) => n.type === "button" && n.props.children === "검색"), "onClick"); await fire(find((n) => n.type === "button" && n.props.children === "선택"), "onClick"); }
beforeEach(() => { test.index = 0; test.slots = []; test.effects = []; test.blocked = false; test.accountName = "기존닉네임"; vi.clearAllMocks(); test.get.mockResolvedValue(profile); test.getAccount.mockResolvedValue({ displayName: "확인한닉네임" }); test.saveName.mockResolvedValue({ displayName: "새닉네임" }); test.saveSchool.mockResolvedValue({ school: next, version: 2 }); test.search.mockResolvedValue({ schools: [next] }); });
describe("student basic information edit", () => {
  it("uses nickname and school fields, a cancel action and no grade/class fields", () => { const all = nodes(RenderForm()); expect(all.some((n) => n.props.children === "기본 정보")).toBe(true); expect(all.some((n) => n.props.children === "취소" && n.props.href === "/student")).toBe(true); expect(all.filter((n) => n.type === "input")).toHaveLength(1); });
  it("sends nickname independently and never inserts it into the school request", async () => { await name(" 새닉네임 "); await fire(RenderForm(), "onSubmit"); expect(test.saveName).toHaveBeenCalledWith("새닉네임"); expect(test.saveSchool).not.toHaveBeenCalled(); expect(test.saved).toHaveBeenCalledWith(profile); });
  it("preserves the nickname ACK after a known school failure without announcing full success", async () => { await name("새닉네임"); await selectSchool(); test.saveSchool.mockRejectedValueOnce(new ApiClientError({ status: 400, code: "INVALID_REQUEST", message: "학교를 확인해 주세요." })); await fire(RenderForm(), "onSubmit"); expect(test.saved).not.toHaveBeenCalled(); expect(test.slots).toContain("닉네임은 저장했습니다. 학교를 확인해 주세요."); await fire(RenderForm(), "onSubmit"); expect(test.saveName).toHaveBeenCalledOnce(); expect(test.saveSchool).toHaveBeenLastCalledWith({ schoolId: "school-b" }, { mutationErrorDisplay: "local" }); });
  it("blocks all replay after unknown school outcome even when nickname was acknowledged", async () => { await name("새닉네임"); await selectSchool(); test.saveSchool.mockRejectedValueOnce(new ApiClientError({ status: 0, code: "MUTATION_RESULT_UNKNOWN", message: "unknown" })); await fire(RenderForm(), "onSubmit"); await fire(RenderForm(), "onSubmit"); expect(test.blocked).toBe(true); expect(test.saveSchool).toHaveBeenCalledOnce(); expect(test.saveName).toHaveBeenCalledOnce(); expect(test.saved).not.toHaveBeenCalled(); });
  it("does not start nickname or school mutations for a changed school context", async () => { await name("새닉네임"); test.get.mockResolvedValue({ ...profile, version: 2 }); await fire(RenderForm(), "onSubmit"); expect(test.saveName).not.toHaveBeenCalled(); expect(test.saveSchool).not.toHaveBeenCalled(); });
  it.each(["", "a".repeat(51), "a\nb"])("rejects invalid nickname input before any mutation: %s", async (value) => { await name(value); await fire(RenderForm(), "onSubmit"); expect(test.saveName).not.toHaveBeenCalled(); expect(test.saveSchool).not.toHaveBeenCalled(); });
  it("keeps nickname result uncertainty blocked after reading current account and school", async () => {
    await name("새닉네임"); test.saveName.mockRejectedValueOnce(new ApiClientError({ status: 0, code: "MUTATION_RESULT_UNKNOWN", message: "unknown" })); await fire(RenderForm(), "onSubmit");
    await fire(find((n) => n.type === "button" && Array.isArray(n.props.children) && n.props.children.includes("다시 확인")), "onClick"); await Promise.resolve(); await Promise.resolve();
    await fire(RenderForm(), "onSubmit"); expect(test.getAccount).toHaveBeenCalledWith({ cache: "no-store" }); expect(test.saveName).toHaveBeenCalledOnce(); expect(test.saveSchool).not.toHaveBeenCalled(); expect(test.saved).not.toHaveBeenCalled();
  });
  it("does not send writes after an old editor's preflight response returns", async () => {
    RenderForm(); const cleanup = test.effects.shift()?.(); await name("새닉네임"); let finish!: (value: unknown) => void; test.get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const pending = fire(RenderForm(), "onSubmit"); if (typeof cleanup === "function") cleanup(); finish(profile); await pending; expect(test.saveName).not.toHaveBeenCalled(); expect(test.saveSchool).not.toHaveBeenCalled();
  });
  it("preserves legacy null nickname when changing only school without submitting a made-up name", async () => {
    test.accountName = null; await selectSchool(); await fire(RenderForm(), "onSubmit");
    expect(test.saveName).not.toHaveBeenCalled(); expect(test.saveSchool).toHaveBeenCalledWith({ schoolId: "school-b" }, { mutationErrorDisplay: "local" });
  });
  it("accepts fifty supplementary Unicode characters and keeps a late nickname ACK from changing a new editor", async () => {
    RenderForm(); const cleanup = test.effects.shift()?.(); const value = "😀".repeat(50); await name(value);
    let finish!: (value: unknown) => void; test.saveName.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const pending = fire(RenderForm(), "onSubmit"); for (let i = 0; i < 5; i++) await Promise.resolve();
    expect(test.saveName).toHaveBeenCalledWith(value); await fire(RenderForm(), "onSubmit"); expect(test.saveName).toHaveBeenCalledOnce();
    if (typeof cleanup === "function") cleanup(); finish({ displayName: value }); await pending; expect(test.saved).not.toHaveBeenCalled();
  });
});
