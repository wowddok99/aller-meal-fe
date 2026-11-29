import { beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>, get: vi.fn() }));
vi.mock("react", () => ({
  useState: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = initial; return [test.slots[i], (value: unknown) => { test.slots[i] = value; }]; },
  useRef: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = { current: initial }; return test.slots[i]; },
  useCallback: (fn: unknown) => fn,
  useEffect: (effect: () => void | (() => void)) => { test.effects.push(effect); },
}));
vi.mock("@/lib/student-api", () => ({ getStudentProfile: test.get }));
import { useStudentProfile } from "./use-student-profile";
const selected = { school: { id: "school-a", name: "학교", region: "서울", address: "주소" }, version: 1 };
const RenderProfile = () => { test.index = 0; return useStudentProfile(); };
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
beforeEach(() => { test.index = 0; test.slots = []; test.effects = []; test.get.mockReset(); });

describe("student school profile restoration", () => {
  it("restores confirmed no-school state from the server", async () => {
    test.get.mockResolvedValue({ school: null, version: null });
    RenderProfile(); test.effects.shift()?.(); await settle();
    expect(RenderProfile().state).toEqual({ status: "ready", profile: { school: null, version: null } });
  });
  it("keeps lookup failure distinct from school-not-set", async () => {
    test.get.mockRejectedValue(new Error("unavailable"));
    RenderProfile(); test.effects.shift()?.(); await settle();
    expect(RenderProfile().state.status).toBe("error");
  });
  it("does not let an older initial GET overwrite the school save acknowledgement", async () => {
    let finish!: (value: unknown) => void;
    test.get.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const view = RenderProfile(); test.effects.shift()?.();
    view.commit(selected);
    finish({ school: null, version: null }); await settle();
    expect(RenderProfile().state).toEqual({ status: "ready", profile: selected });
  });
  it("discards an in-flight profile after unmount/session boundary cleanup", async () => {
    let finish!: (value: unknown) => void;
    test.get.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    RenderProfile(); const cleanup = test.effects.shift()?.();
    if (typeof cleanup === "function") cleanup();
    finish(selected); await settle();
    expect(RenderProfile().state.status).toBe("loading");
  });
});
