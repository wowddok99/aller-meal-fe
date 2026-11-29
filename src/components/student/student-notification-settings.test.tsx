import { NotificationAllergenRequirement, NotificationPreferencePanel, NotificationPreferenceFields, NotificationPreferenceFooter } from "@/components/member/notification-preference-panel";
import { MemberSettingsActions } from "@/components/member/member-settings-actions";
import { isValidElement, type ReactNode, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>, get: vi.fn(), allergies: vi.fn(), profile: vi.fn(), put: vi.fn(), saved: vi.fn(), blocked: false }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(),
  useState: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = initial; return [test.slots[i], (value: unknown) => { test.slots[i] = value; }]; },
  useRef: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = { current: initial }; return test.slots[i]; },
  useCallback: (fn: unknown) => fn, useEffect: (effect: () => void | (() => void)) => { test.effects.push(effect); },
}));
vi.mock("@/lib/student-api", async (original) => ({ ...await original<typeof import("@/lib/student-api")>(), getStudentNotificationPreference: test.get, getStudentAllergens: test.allergies, getStudentProfile: test.profile, updateStudentNotificationPreference: test.put }));
vi.mock("@/components/member/mutation-recovery", () => ({ useMutationRecovery: () => ({ unknown: test.blocked, isBlocked: () => test.blocked, markUnknown: () => { test.blocked = true; } }) }));
vi.mock("@/components/member/edit-navigation-guard", () => ({ useUnsavedChangesGuard: () => ({ requestLeave: (fn: () => void) => fn() }) }));
import { StudentNotificationEditor, toStudentNotificationInput } from "./student-notification-settings";
import { StudentApiError } from "@/lib/student-api";
const context = { school: { id: "school-a", name: "학교", region: "서울", address: "주소" }, version: 1 };
const preference = { emailEnabled: false, notificationTime: "08:30:00", timezone: "Asia/Seoul" as const, updatedAt: null };
function nodes(node: ReactNode): ReactElement<Record<string, unknown>>[] { if (Array.isArray(node)) return node.flatMap(nodes); if (!isValidElement<{ children?: ReactNode; action?: ReactNode }>(node)) return []; if ([NotificationAllergenRequirement, NotificationPreferencePanel, NotificationPreferenceFields, NotificationPreferenceFooter, MemberSettingsActions].some((component) => component === node.type)) return nodes((node.type as (props: unknown) => ReactNode)(node.props)); return [node as ReactElement<Record<string, unknown>>, ...nodes(node.props.children), ...nodes(node.props.action)]; }
const RenderEditor = () => { test.index = 0; return StudentNotificationEditor({ context, onSaved: test.saved, onReload: vi.fn() }); };
const find = (predicate: (n: ReactElement<Record<string, unknown>>) => boolean) => nodes(RenderEditor()).find(predicate)!;
const trigger = async (node: ReactElement<Record<string, unknown>>, prop = "onClick", event?: unknown) => (node.props[prop] as (event: unknown) => Promise<void> | void)(event);
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const save = async () => { await trigger(find((n) => n.type === "button" && Array.isArray(n.props.children) && n.props.children.some((value) => value === "저장" || value === "저장 중"))); await settle(); };
beforeEach(() => { test.index = 0; test.slots = []; test.effects = []; test.blocked = false; vi.clearAllMocks(); test.get.mockResolvedValue(preference); test.allergies.mockResolvedValue({ status: "NONE", allergenCodes: [], updatedAt: null }); test.profile.mockResolvedValue(context); test.put.mockResolvedValue({ ...preference, emailEnabled: true }); });
async function load() { RenderEditor(); const cleanup = test.effects.shift()?.(); await settle(); return cleanup; }

describe("student notification preference", () => {
  it("restores server OFF without enabling it on page load", async () => {
    await load(); expect(find((n) => n.props.role === "switch").props["aria-checked"]).toBe(false); expect(test.put).not.toHaveBeenCalled();
  });
  it("describes an unsaved ON choice without announcing completion and keeps the action group separate from history", async () => {
    await load(); await trigger(find((n) => n.props.role === "switch"));
    expect(test.put).not.toHaveBeenCalled();
    expect(nodes(RenderEditor()).some((n) => typeof n.props.children === "string" && n.props.children.includes("사용으로 설정했습니다"))).toBe(false);
    expect(nodes(RenderEditor()).some((n) => typeof n.props.children === "string" && n.props.children.includes("저장하지 않은 변경 사항이 있습니다."))).toBe(true);
    const group = find((n) => n.type === "div" && typeof n.props.className === "string" && n.props.className.includes("grid-cols-2"));
    expect(group.props.className).toContain("md:flex md:w-auto");
    const actions = nodes(group).filter((n) => n.props.children === "취소" || n.type === "button"); expect(actions).toHaveLength(2);
    expect(actions.every((n) => (n.props.className as string).includes("w-full") && (n.props.className as string).includes("md:w-24"))).toBe(true);
    expect(nodes(group).some((n) => n.props.href === "/student/notifications")).toBe(false);
  });
  it("blocks enabling while allergens are unset and offers settings", async () => {
    test.allergies.mockResolvedValue({ status: "UNSET", allergenCodes: [], updatedAt: null });
    await load();
    const toggle = find((n) => n.props.role === "switch");
    expect(toggle.props.disabled).toBe(true);
    await trigger(toggle);
    expect(test.put).not.toHaveBeenCalled();
    expect(nodes(RenderEditor()).some((n) => n.props.href === "/student/settings/allergens")).toBe(true);
  });
  it("never renders a writable OFF default after a failed preference GET", async () => {
    test.get.mockRejectedValue(new Error("unavailable")); await load(); expect(nodes(RenderEditor()).some((n) => n.props.role === "switch")).toBe(false); expect(test.put).not.toHaveBeenCalled();
  });
  it.each(["", "25:00", "08:99"])("can turn saved ON off after an invalid time edit: %s", async (notificationTime) => {
    test.get.mockResolvedValue({ ...preference, emailEnabled: true });
    test.put.mockResolvedValue(preference);
    await load();
    await trigger(find((n) => n.type === "input" && n.props.type === "time"), "onChange", { target: { value: notificationTime } });
    expect(find((n) => n.type === "input" && n.props.type === "time").props["aria-invalid"]).toBe(true);
    await save(); expect(test.put).not.toHaveBeenCalled();
    await trigger(find((n) => n.props.role === "switch"));
    const time = find((n) => n.type === "input" && n.props.type === "time");
    expect(time.props.disabled).toBe(true); expect(time.props.value).toBe(preference.notificationTime);
    expect(find((n) => n.type === "button" && Array.isArray(n.props.children) && n.props.children.includes("저장")).props.disabled).toBe(false);
    await save();
    expect(test.put).toHaveBeenCalledOnce();
    expect(test.put).toHaveBeenCalledWith({ emailEnabled: false, notificationTime: "08:30:00", timezone: "Asia/Seoul" }, { mutationErrorDisplay: "local" });
  });
  it("keeps a valid edited time when turning saved ON off", async () => {
    test.get.mockResolvedValue({ ...preference, emailEnabled: true });
    await load();
    await trigger(find((n) => n.type === "input" && n.props.type === "time"), "onChange", { target: { value: "09:45" } });
    await trigger(find((n) => n.props.role === "switch")); await save();
    expect(test.put).toHaveBeenCalledWith({ emailEnabled: false, notificationTime: "09:45:00", timezone: "Asia/Seoul" }, { mutationErrorDisplay: "local" });
  });
  it.each(["", "25:00", "08:99", "08:30:99"])("rejects invalid time %s and normalizes valid minute input", (notificationTime) => {
    expect(toStudentNotificationInput({ ...preference, notificationTime })).toBeUndefined();
    expect(toStudentNotificationInput({ ...preference, notificationTime: "08:30" })?.notificationTime).toBe("08:30:00");
  });
  it("checks the current school/version before a write", async () => {
    await load(); await trigger(find((n) => n.props.role === "switch")); test.profile.mockResolvedValue({ ...context, version: 2 }); await save(); expect(test.put).not.toHaveBeenCalled();
  });
  it("blocks unknown-result replay even after reading the current preference", async () => {
    await load(); await trigger(find((n) => n.props.role === "switch")); test.put.mockRejectedValueOnce(new StudentApiError(0, "unconfirmed", "MUTATION_RESULT_UNKNOWN")); await save();
    await trigger(find((n) => n.type === "button" && Array.isArray(n.props.children) && n.props.children.includes("다시 확인"))); await settle(); await save();
    expect(test.put).toHaveBeenCalledOnce(); expect(test.saved).not.toHaveBeenCalled();
  });
  it("does not start a write after its in-flight context check belongs to an unmounted session", async () => {
    const cleanup = await load(); await trigger(find((n) => n.props.role === "switch"));
    let finish!: (value: unknown) => void; test.profile.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    await save(); if (typeof cleanup === "function") cleanup(); finish(context); await settle();
    expect(test.put).not.toHaveBeenCalled(); expect(test.saved).not.toHaveBeenCalled();
  });
  it("prevents duplicate writes and ignores a late successful response after cleanup", async () => {
    const cleanup = await load(); await trigger(find((n) => n.props.role === "switch"));
    let finish!: (value: unknown) => void; test.put.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    await save(); await save(); expect(test.put).toHaveBeenCalledOnce();
    if (typeof cleanup === "function") cleanup(); finish({ ...preference, emailEnabled: true }); await settle(); expect(test.saved).not.toHaveBeenCalled();
  });
});
