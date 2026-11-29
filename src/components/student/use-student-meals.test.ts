import { beforeEach, describe, expect, it, vi } from "vitest";
const test = vi.hoisted(() => ({ index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>, get: vi.fn() }));
vi.mock("react", async (original) => ({ ...await original<typeof import("react")>(),
  useState: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = initial; return [test.slots[i], (value: unknown) => { test.slots[i] = value; }]; },
  useRef: (initial: unknown) => { const i = test.index++; if (!(i in test.slots)) test.slots[i] = { current: initial }; return test.slots[i]; },
  useCallback: (fn: unknown) => fn,
  useEffect: (effect: () => void | (() => void)) => { test.effects.push(effect); },
}));
vi.mock("@/lib/student-api", async (original) => ({ ...await original<typeof import("@/lib/student-api")>(), getStudentMeals: test.get }));
import { useStudentMeals } from "./use-student-meals";
const mealQuery = { schoolId: "school-a", profileVersion: 1, allergenStatus: "UNSET", rangeStart: "2026-11-20", rangeEnd: "2026-11-20", collectionStatus: "READY", meals: [], pendingTargets: [] };
const RenderMeals = (schoolId = "school-a", version = 1, date = "2026-11-20") => { test.index = 0; return useStudentMeals({ schoolId, version, mode: "daily", date }); };
const settle = async () => { await Promise.resolve(); await Promise.resolve(); };
beforeEach(() => { test.index = 0; test.slots = []; test.effects = []; test.get.mockReset(); });

describe("student meal request context", () => {
  it("uses the requested date and preserves a confirmed empty result without a retry fallback", async () => {
    test.get.mockResolvedValue(mealQuery);
    RenderMeals(); test.effects.shift()?.(); await settle();
    expect(test.get).toHaveBeenCalledWith("daily", "2026-11-20", { signal: expect.any(AbortSignal) });
    expect(RenderMeals().state).toMatchObject({ status: "ready", data: mealQuery });
  });
  it.each([{ ...mealQuery, schoolId: "old-school" }, { ...mealQuery, profileVersion: 2 }])("rejects a different school or profile version instead of mixing its data with the current title", async (body) => {
    test.get.mockResolvedValue(body);
    RenderMeals(); test.effects.shift()?.(); await settle();
    expect(RenderMeals().state).toMatchObject({ status: "error", error: { code: "STUDENT_CONTEXT_CHANGED" } });
  });
  it("hides old data immediately on a date change before the next effect runs", async () => {
    test.get.mockResolvedValue(mealQuery);
    RenderMeals(); test.effects.shift()?.(); await settle();
    expect(RenderMeals().state.status).toBe("ready");
    expect(RenderMeals("school-a", 1, "2026-11-21").state.status).toBe("loading");
  });
  it("discards an old school's late response after school/session cleanup", async () => {
    let finish!: (body: unknown) => void;
    test.get.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    RenderMeals(); const cleanup = test.effects.shift()?.();
    if (typeof cleanup === "function") cleanup();
    test.get.mockResolvedValueOnce({ ...mealQuery, schoolId: "school-b", profileVersion: 2 });
    const next = RenderMeals("school-b", 2);
    await next.load(); finish(mealQuery); await settle();
    expect(RenderMeals("school-b", 2).state).toMatchObject({ status: "ready", data: { schoolId: "school-b", profileVersion: 2 } });
  });
  it("keeps collection metadata and lookup errors distinct from an empty READY response", async () => {
    test.get.mockResolvedValueOnce({ ...mealQuery, collectionStatus: "COLLECTING", retryAfterSeconds: 3, pendingTargets: [{ mealDate: "2026-11-20", mealType: "LUNCH" }] });
    const view = RenderMeals(); await view.load();
    expect(RenderMeals().state).toMatchObject({ status: "ready", data: { collectionStatus: "COLLECTING", retryAfterSeconds: 3 } });
    test.get.mockRejectedValueOnce(new Error("unavailable")); await view.load();
    expect(RenderMeals().state.status).toBe("error");
  });
});
