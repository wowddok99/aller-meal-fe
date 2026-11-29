import { beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>, get: vi.fn() }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(),
  useState: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = initial; return [test.slots[i], (value: unknown) => { test.slots[i] = value; }]; },
  useRef: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = { current: initial }; return test.slots[i]; },
  useCallback: (fn: unknown) => fn, useEffect: (effect: () => void | (() => void)) => { test.effects.push(effect); },
}));
vi.mock("@/lib/student-api", async (original) => ({ ...await original<typeof import("@/lib/student-api")>(), getStudentNotificationHistory: test.get }));
import { useStudentHistory } from "./student-notification-history";
const RenderHistory = () => { test.index = 0; return useStudentHistory(); };
const settle = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const body = { notifications: [], page: 1, pageSize: 10, totalCount: 21 };
beforeEach(() => { test.index = 0; test.slots = []; test.effects = []; test.get.mockReset(); });
describe("student history request pagination and lifecycle", () => {
  it("sends actual page/pageSize and hides previous data immediately after page change", async () => {
    test.get.mockResolvedValue(body); RenderHistory(); test.effects.shift()?.(); await settle();
    const first = RenderHistory(); expect(first.state.status).toBe("ready"); first.onPage(2);
    const second = RenderHistory(); expect(second.state.status).toBe("loading"); await second.load();
    expect(test.get).toHaveBeenLastCalledWith(2, 10, { signal: expect.any(AbortSignal) });
  });
  it("ignores an old page response after a newer page is loaded", async () => {
    let finish!: (value: unknown) => void; test.get.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const first = RenderHistory(); const cleanup = test.effects.shift()?.(); if (typeof cleanup === "function") cleanup(); first.onPage(2);
    test.get.mockResolvedValueOnce({ ...body, page: 2 }); await RenderHistory().load(); finish(body); await settle();
    expect(RenderHistory().state).toMatchObject({ status: "ready", data: { page: 2 } });
  });
  it("keeps retrieval failures as errors rather than successful empty history", async () => {
    test.get.mockRejectedValue(new Error("unavailable")); RenderHistory(); test.effects.shift()?.(); await settle(); expect(RenderHistory().state.status).toBe("error");
  });
});
