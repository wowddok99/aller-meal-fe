import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)> }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(),
  useId: () => "management-menu-test-id",
  useState: (initial: unknown) => { const i = state.index++; if (!(i in state.slots)) state.slots[i] = initial; return [state.slots[i], (value: unknown) => { state.slots[i] = value; }]; },
  useRef: (initial: unknown) => { const i = state.index++; if (!(i in state.slots)) state.slots[i] = { current: initial }; return state.slots[i]; },
  useEffect: (effect: () => void | (() => void)) => { state.effects.push(effect); },
}));
import { MemberManagementMenu } from "@/components/member/member-management-menu";
type Element = ReactElement<Record<string, unknown>>;
const RenderMenu = (onDelete?: () => void) => { state.index = 0; return MemberManagementMenu({ label: "우리 학교 관리 메뉴", editHref: onDelete ? "/children/child-a" : "/student/settings/school", guarded: !onDelete, onDelete }) as Element; };
const children = (node: Element) => node.props.children as Element[];
const send = (node: Element, prop: string, event?: unknown) => (node.props[prop] as (event: unknown) => void)(event);
let documentTarget: EventTarget;
const triggerFocus = vi.fn(), itemFocus = vi.fn(), deleteFocus = vi.fn();
const editItem = { focus: itemFocus };
const deleteItem = { focus: deleteFocus };
beforeEach(() => {
  state.index = 0; state.slots = []; state.effects = []; vi.clearAllMocks();
  documentTarget = new EventTarget(); vi.stubGlobal("document", documentTarget);
  RenderMenu();
  (state.slots[1] as { current: unknown }).current = { contains: () => false };
  (state.slots[2] as { current: unknown }).current = { focus: triggerFocus };
  (state.slots[3] as { current: unknown }).current = { querySelectorAll: () => [editItem] };
});
afterEach(() => vi.unstubAllGlobals());
function open() { send(children(RenderMenu())[0], "onClick"); const view = RenderMenu(); const cleanup = state.effects.pop()?.(); return { menu: children(view)[1], cleanup }; }
describe("student school action menu", () => {
  it("opens with arrow keys, focuses the school action and keeps one-item arrow navigation usable", () => {
    const preventDefault = vi.fn(); send(children(RenderMenu())[0], "onKeyDown", { key: "ArrowDown", preventDefault });
    const menu = children(RenderMenu())[1]; state.effects.pop()?.();
    expect(preventDefault).toHaveBeenCalledOnce(); expect(itemFocus).toHaveBeenCalledOnce();
    expect(children(menu)[0].props.href).toBe("/student/settings/school");
    expect(children(menu)[0].props.children).toContain("수정");
    send(menu, "onKeyDown", { key: "End", preventDefault }); expect(itemFocus).toHaveBeenCalledTimes(2);
  });
  it("uses the same keyboard menu with a child delete action and gives focus back before opening its dialog", () => {
    const onDelete = vi.fn();
    const preventDefault = vi.fn();
    (state.slots[3] as { current: unknown }).current = { querySelectorAll: () => [editItem, deleteItem] };
    send(children(RenderMenu(onDelete))[0], "onKeyDown", { key: "ArrowUp", preventDefault });
    const menu = children(RenderMenu(onDelete))[1];
    const cleanup = state.effects.pop()?.();
    expect(deleteFocus).toHaveBeenCalledOnce();
    expect(children(menu)[0].props.href).toBe("/children/child-a");
    send(menu, "onKeyDown", { key: "ArrowDown", target: deleteItem, preventDefault });
    expect(itemFocus).toHaveBeenCalledOnce();
    send(children(menu)[1], "onClick");
    expect(state.slots[0]).toBe(false);
    expect(triggerFocus).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
    expect(triggerFocus.mock.invocationCallOrder[0]).toBeLessThan(onDelete.mock.invocationCallOrder[0]);
    if (typeof cleanup === "function") cleanup();
  });
  it("closes on Escape and restores the trigger focus", () => {
    const { cleanup } = open(); const event = new Event("keydown"); Object.defineProperty(event, "key", { value: "Escape" }); documentTarget.dispatchEvent(event);
    expect(state.slots[0]).toBe(false); expect(triggerFocus).toHaveBeenCalledOnce(); if (typeof cleanup === "function") cleanup();
  });
  it("closes outside without stealing the clicked target's focus and releases listeners", () => {
    const { cleanup } = open(); documentTarget.dispatchEvent(new Event("pointerdown"));
    expect(state.slots[0]).toBe(false); expect(triggerFocus).not.toHaveBeenCalled();
    if (typeof cleanup === "function") cleanup();
    const event = new Event("keydown"); Object.defineProperty(event, "key", { value: "Escape" }); documentTarget.dispatchEvent(event); expect(triggerFocus).not.toHaveBeenCalled();
  });
});
