import type { ReactElement, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ slots: [] as unknown[], index: 0, effects: [] as (() => () => void)[], cleanups: [] as (() => void)[] }));
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useState: (initial: unknown) => {
    const index = state.index++;
    if (!(index in state.slots)) state.slots[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
    return [state.slots[index], (value: unknown) => { state.slots[index] = typeof value === "function" ? (value as (v: unknown) => unknown)(state.slots[index]) : value; }];
  },
  useEffect: (effect: () => () => void) => { if (!state.effects.length && !state.cleanups.length) state.effects.push(effect); },
}));
vi.mock("./orval-mutator", () => ({
  API_MUTATION_RESULT_UNKNOWN_EVENT: "mutation-unknown", API_SESSION_CHANGED_EVENT: "changed",
  API_SESSION_EXPIRED_EVENT: "expired", API_SESSION_PENDING_EVENT: "pending", API_SESSION_UNCERTAIN_EVENT: "uncertain",
  observeAuthSessionTransition: () => {},
}));
vi.mock("@/components/modal-body-text", () => ({ ModalBodyText: "p" }));
import { ApiClientProvider } from "./api-client-provider";

type Node = ReactElement<{ children?: ReactNode; onClick?: () => void; href?: string }>;
function descendants(value: ReactNode): Node[] {
  if (!value || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap(descendants);
  if (!("props" in value)) return [];
  const node = value as Node;
  return [node, ...descendants(node.props.children)];
}
function render() { state.index = 0; return ApiClientProvider({ children: "login form" }); }
function changed() { window.dispatchEvent(new Event("changed")); }

beforeEach(() => {
  state.slots = []; state.index = 0; state.effects = []; state.cleanups = [];
  const target = new EventTarget();
  Object.assign(target, { location: { pathname: "/auth/login", search: "", hash: "", reload: vi.fn() } });
  vi.stubGlobal("window", target);
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  render(); state.cleanups = state.effects.splice(0).map((effect) => effect());
});
afterEach(() => { for (const cleanup of state.cleanups) cleanup(); vi.unstubAllGlobals(); });

describe("session change 안내", () => {
  it.each([
    ["로그인 상태 변경", "changed", undefined],
    ["저장 공간 접근 불가", "changed", "storage"],
    ["로그인 상태 변경 중", "pending", true],
    ["로그인 상태 확인 불가", "uncertain", undefined],
    ["요청 결과 미확인", "mutation-unknown", undefined],
  ])("%s 안내의 두 문장을 같은 문단의 줄바꿈으로 표시한다", (_name, name, detail) => {
    Object.assign(window.location, { pathname: name === "pending" ? "/children" : "/auth/login" });
    window.dispatchEvent(new CustomEvent(name, { detail }));
    const description = descendants(render()).find((node) => (node.props as { id?: string }).id === "session-changed-description");
    const elements = descendants(description ?? null);
    expect(elements.filter((node) => node.type === "p")).toHaveLength(1);
    expect(elements.filter((node) => node.type === "br")).toHaveLength(1);
  });
  it("로그인 화면에서 새로고침 없이 로그인 폼으로 돌아갈 수 있다", () => {
    changed();
    const dialog = descendants(render());
    const retry = dialog.find((node) => node.type === "button" && node.props.children === "다시 로그인");
    expect(retry).toBeDefined();
    retry?.props.onClick?.();
    expect(descendants(render()).some((node) => node.type === "section")).toBe(false);
    expect(window.location.reload).not.toHaveBeenCalled();
  });
  it("다른 화면에서 현재 위치를 보존해 로그인 화면으로 이동할 수 있다", () => {
    Object.assign(window.location, { pathname: "/children", search: "?date=1", hash: "" });
    changed();
    const link = descendants(render()).find((node) => node.type === "a" && node.props.children === "다시 로그인");
    expect(link?.props.href).toBe("/auth/login?next=%2Fchildren%3Fdate%3D1");
  });
  it("다른 화면의 변경 안내에서 다시 로그인과 작성 내용 경고를 별도 줄로 표시한다", () => {
    Object.assign(window.location, { pathname: "/children" });
    changed();
    const description = descendants(render()).find((node) => (node.props as { id?: string }).id === "session-changed-description");
    expect(descendants(description ?? null).filter((node) => node.type === "br")).toHaveLength(2);
  });
});
