import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_MUTATION_RESULT_UNKNOWN_EVENT, resetOrvalMutatorForTests } from "@/shared/api/orval-mutator";
import { ApiClientError } from "@/shared/api/api-client-error";
import {
  getStudentProfile, saveStudentSchool, getStudentAllergens, replaceStudentAllergens,
  getStudentNotificationPreference, updateStudentNotificationPreference,
  getStudentMeals, getStudentNotificationHistory,
  updateStudentDisplayName,
} from "./student-api";

const base = "/api/v1/account/student-profile";
const markerKey = "allermeal:auth-session-generation";
const identity = { generation: "student-session", sessionId: "session-a", userId: "user-a" };
const profile = { school: { id: "school-a", name: "우리학교", region: "서울", address: "서울시" }, version: 1 };
const preference = { emailEnabled: false, notificationTime: "08:30:00", timezone: "Asia/Seoul", updatedAt: null };
const meals = {
  schoolId: "school-a", profileVersion: 1, allergenStatus: "UNSET", rangeStart: "2026-11-20", rangeEnd: "2026-11-20",
  collectionStatus: "READY", retryAfterSeconds: 0, pendingTargets: [],
  meals: [{ mealId: "meal-a", mealDate: "2026-11-20", mealType: "LUNCH", sourceReceivedAt: "2026-11-20T00:00:00Z",
    labelingStatus: "LABELED", nutritionInfo: "700kcal", originInfo: "국내산", origins: [{ ingredients: ["쌀"], origin: "국내산" }],
    riskLevel: null, riskVersion: null, items: [{ name: "밥", rawText: "밥", displayOrder: 1, labelingStatus: "LABELED", riskLevel: null, matchedAllergenCodes: [] }] }],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const failure = (code: string, status: number) => json({ error: { code, message: "internal domain message", traceId: "trace-a" } }, status);
let storedMarker: string;
let events: EventTarget;
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

beforeEach(() => {
  storedMarker = JSON.stringify(identity);
  events = new EventTarget();
  vi.stubGlobal("window", events);
  vi.stubGlobal("document", { cookie: "csrf_token=csrf-a" });
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === markerKey ? storedMarker : null, setItem: vi.fn() });
  fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  resetOrvalMutatorForTests();
});
afterEach(() => vi.unstubAllGlobals());

describe("student profile adapter", () => {
  it("updates only displayName via the generated account PATCH with local error ownership and CSRF", async () => {
    const response = { displayName: "새닉네임", email: "student@example.test", userStatus: "ACTIVE", role: "MEMBER", usageType: "STUDENT" };
    fetchMock.mockResolvedValue(json(response));
    await expect(updateStudentDisplayName("새닉네임", { mutationErrorDisplay: "local" })).resolves.toEqual(response);
    const [url, options] = fetchMock.mock.calls[0]; expect(url).toBe("/api/v1/account/profile"); expect(options?.method).toBe("PATCH");
    expect(JSON.parse(options?.body as string)).toEqual({ displayName: "새닉네임" }); expect(new Headers(options?.headers).get("X-CSRF-Token")).toBe("csrf-a");
  });
  it.each([{}, { displayName: "다른닉네임", email: "student@example.test", userStatus: "ACTIVE", role: "MEMBER", usageType: "STUDENT" }])("does not confirm an incomplete or contradictory nickname ACK", async (body) => {
    fetchMock.mockResolvedValue(json(body)); await expect(updateStudentDisplayName("새닉네임", { mutationErrorDisplay: "local" })).rejects.toMatchObject({ code: "MUTATION_RESULT_UNKNOWN" });
  });
  it("preserves a pending rejection and does not replay a lost nickname PATCH", async () => {
    fetchMock.mockResolvedValueOnce(failure("ACCOUNT_WITHDRAWAL_PENDING", 403)).mockRejectedValueOnce(new TypeError("response lost"));
    await expect(updateStudentDisplayName("새닉네임", { mutationErrorDisplay: "local" })).rejects.toMatchObject({ status: 403, code: "ACCOUNT_WITHDRAWAL_PENDING" });
    await expect(updateStudentDisplayName("새닉네임", { mutationErrorDisplay: "local" })).rejects.toMatchObject({ code: "MUTATION_RESULT_UNKNOWN" }); expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("distinguishes a confirmed school-not-set profile from a selected school", async () => {
    fetchMock.mockResolvedValueOnce(json({ school: null, version: null })).mockResolvedValueOnce(json(profile));
    await expect(getStudentProfile()).resolves.toEqual({ school: null, version: null });
    await expect(getStudentProfile()).resolves.toEqual(profile);
  });

  it.each([null, {}, { school: null, version: 1 }, { ...profile, version: null }, { ...profile, version: -1 }, { ...profile, school: { id: "school-a" } }])("rejects missing or inconsistent profile fields: %j", async (body) => {
    fetchMock.mockImplementation(async () => json(body));
    await expect(getStudentProfile()).rejects.toMatchObject({ code: "INVALID_RESPONSE", status: 0 });
  });

  it("sends only the school ID through the generated API with session and CSRF protection", async () => {
    fetchMock.mockResolvedValue(json(profile));
    await expect(saveStudentSchool({ schoolId: "school-a" }, { mutationErrorDisplay: "local" })).resolves.toEqual(profile);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(base);
    expect(options).toMatchObject({ method: "PUT", body: JSON.stringify({ schoolId: "school-a" }), credentials: "include", cache: "no-store" });
    expect(new Headers(options?.headers).get("X-CSRF-Token")).toBe("csrf-a");
    expect(new Headers(options?.headers).get("X-Expected-Session-Id")).toBe("session-a");
  });

  it("does not confirm school saving from a school-not-set response", async () => {
    fetchMock.mockResolvedValue(json({ school: null, version: null }));
    await expect(saveStudentSchool({ schoolId: "school-a" })).rejects.toMatchObject({ code: "MUTATION_RESULT_UNKNOWN" });
  });
});

describe("student optional settings", () => {
  it.each(["UNSET", "NONE", "SET"] as const)("preserves %s without deriving the state from an empty array", async (status) => {
    const body = { status, allergenCodes: status === "SET" ? [1, 7] : [], updatedAt: status === "UNSET" ? null : "2026-11-20T00:00:00Z" };
    fetchMock.mockImplementation(async () => json(body));
    await expect(getStudentAllergens()).resolves.toEqual(body);
    await expect(replaceStudentAllergens({ status, allergenCodes: body.allergenCodes })).resolves.toEqual(body);
    expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual({ status, allergenCodes: body.allergenCodes });
  });

  it.each([
    { status: "UNSET", allergenCodes: [1], updatedAt: null }, { status: "NONE", allergenCodes: [1], updatedAt: null },
    { status: "SET", allergenCodes: [], updatedAt: null }, { status: "SET", allergenCodes: [1, 1], updatedAt: null },
    { status: "SET", allergenCodes: [0], updatedAt: null }, { status: "MISSING", allergenCodes: [], updatedAt: null },
    { status: "UNSET", allergenCodes: [] },
  ])("rejects contradictory or incomplete allergen data: %j", async (body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(getStudentAllergens()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("preserves default OFF, stored ON, timezone and null timestamps", async () => {
    fetchMock.mockResolvedValueOnce(json(preference)).mockResolvedValueOnce(json({ ...preference, emailEnabled: true }));
    await expect(getStudentNotificationPreference()).resolves.toEqual(preference);
    const input = { emailEnabled: true, notificationTime: "08:30:00", timezone: "Asia/Seoul" } as const;
    await expect(updateStudentNotificationPreference(input)).resolves.toEqual({ ...preference, emailEnabled: true });
    expect(fetchMock.mock.calls[1][0]).toBe(`${base}/notification-preference`);
    expect(JSON.parse(fetchMock.mock.calls[1][1]?.body as string)).toEqual(input);
  });

  it.each([{ ...preference, emailEnabled: undefined }, { ...preference, timezone: "UTC" }, { ...preference, notificationTime: "25:00:00" }])("rejects incomplete preferences instead of supplying defaults: %j", async (body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(getStudentNotificationPreference()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});

describe("student meals and history", () => {
  it("keeps UNSET null risks and every meal field without inventing a child identity", async () => {
    fetchMock.mockResolvedValue(json(meals));
    await expect(getStudentMeals("today", "2026-11-20")).resolves.toEqual(meals);
    expect(fetchMock.mock.calls[0][0]).toBe(`${base}/meals/today`);
  });

  it("keeps HTTP 202 collection metadata, school/version context and explicit retry null", async () => {
    const body = { ...meals, meals: [], collectionStatus: "COLLECTING", retryAfterSeconds: 3, pendingTargets: [{ mealDate: "2026-11-20", mealType: "LUNCH" }] };
    fetchMock.mockResolvedValueOnce(json(body, 202)).mockResolvedValueOnce(json({ ...body, collectionStatus: "READY", pendingTargets: [], retryAfterSeconds: null }));
    await expect(getStudentMeals("daily", "2026-11-20")).resolves.toEqual(body);
    await expect(getStudentMeals("weekly", "2026-11-20")).resolves.toMatchObject({ retryAfterSeconds: null });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`${base}/meals/2026-11-20`, `${base}/meals/weekly?date=2026-11-20`]);
  });

  it("preserves an absent retry hint without inventing zero", async () => {
    const withoutHint = Object.fromEntries(Object.entries(meals).filter(([key]) => key !== "retryAfterSeconds"));
    fetchMock.mockResolvedValue(json(withoutHint));
    const result = await getStudentMeals("today", "2026-11-20");
    expect(result).toEqual(withoutHint);
    expect(result).not.toHaveProperty("retryAfterSeconds");
  });

  it.each(["NONE", "SET"])("preserves uncertain risks for %s instead of promoting them to SAFE", async (allergenStatus) => {
    const body = { ...meals, allergenStatus, meals: [{ ...meals.meals[0], riskLevel: "UNKNOWN", riskVersion: "v1", items: [{ ...meals.meals[0].items[0], riskLevel: "LABELING_FAILED" }] }] };
    fetchMock.mockResolvedValue(json(body));
    await expect(getStudentMeals("today", "2026-11-20")).resolves.toEqual(body);
  });

  it.each([
    { ...meals, schoolId: undefined }, { ...meals, profileVersion: undefined }, { ...meals, allergenStatus: undefined },
    { ...meals, retryAfterSeconds: -1 }, { ...meals, meals: undefined }, { ...meals, pendingTargets: undefined },
    { ...meals, meals: [{ ...meals.meals[0], riskLevel: "SAFE" }] },
    { ...meals, meals: [{ ...meals.meals[0], items: [{ ...meals.meals[0].items[0], riskLevel: "SAFE" }] }] },
    { ...meals, meals: [{ ...meals.meals[0], items: [{ name: "밥" }] }] },
  ])("rejects lost meal fields or UNSET safety claims: %j", async (body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(getStudentMeals("today", "2026-11-20")).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("preserves confirmed empty history and server pagination", async () => {
    const body = { notifications: [], page: 2, pageSize: 10, totalCount: 0 };
    fetchMock.mockResolvedValue(json(body));
    await expect(getStudentNotificationHistory(2, 10)).resolves.toEqual(body);
    expect(fetchMock.mock.calls[0][0]).toBe(`${base}/notifications?page=2&pageSize=10`);
  });

  it("preserves actual history records including nullable send/failure metadata", async () => {
    const notification = { notificationId: "notification-a", notificationDate: "2026-11-20", channel: "EMAIL", reason: "NO_MEAL", status: "PENDING", attemptCount: 0,
      createdAt: "2026-11-20T00:00:00Z", updatedAt: "2026-11-20T00:00:00Z", sentAt: null, failureCode: null };
    const body = { notifications: [notification], page: 1, pageSize: 20, totalCount: 1 };
    fetchMock.mockResolvedValue(json(body));
    await expect(getStudentNotificationHistory()).resolves.toEqual(body);
  });

  it.each([{ page: 1, pageSize: 20, totalCount: 0 }, { notifications: [{ notificationId: "incomplete" }], page: 1, pageSize: 20, totalCount: 1 }])("rejects incomplete history instead of silently dropping records: %j", async (body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(getStudentNotificationHistory()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});

describe("student errors and request options", () => {
  it.each([[409, "STUDENT_SCHOOL_NOT_SET"], [403, "STUDENT_ACCESS_REQUIRED"], [403, "ACCOUNT_WITHDRAWAL_PENDING"], [503, "SERVICE_UNAVAILABLE"]] as const)("preserves HTTP %s %s without exposing internal messages", async (status, code) => {
    fetchMock.mockImplementation(async () => failure(code, status));
    await expect(getStudentAllergens()).rejects.toMatchObject({ status, code, traceId: "trace-a" });
    await expect(getStudentAllergens()).rejects.toBeInstanceOf(ApiClientError);
    await expect(getStudentProfile()).rejects.not.toHaveProperty("message", "internal domain message");
  });

  it("preserves session changes and expiry for upper-level session handling", async () => {
    fetchMock.mockImplementationOnce(async () => { storedMarker = JSON.stringify({ ...identity, generation: "new-session" }); return json(profile); });
    await expect(getStudentProfile()).rejects.toMatchObject({ code: "SESSION_CHANGED" });
    storedMarker = JSON.stringify(identity);
    resetOrvalMutatorForTests();
    fetchMock.mockResolvedValueOnce(failure("SESSION_INACTIVE", 401)).mockResolvedValueOnce(json({ sessionId: "another", userId: "another" }));
    await expect(getStudentProfile()).rejects.toMatchObject({ status: 401, code: "SESSION_INACTIVE", sessionExpired: true });
  });

  it("passes read options into the generated request", async () => {
    fetchMock.mockResolvedValue(json(profile));
    await getStudentProfile({ headers: { "X-Test-Request": "student" } });
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("X-Test-Request")).toBe("student");
  });

  it.each(["network", "server", "malformed"])("reports uncertain %s mutations locally without retrying or claiming save failure", async (kind) => {
    const globalNotice = vi.fn();
    events.addEventListener(API_MUTATION_RESULT_UNKNOWN_EVENT, globalNotice);
    if (kind === "network") fetchMock.mockRejectedValue(new TypeError("lost response"));
    else fetchMock.mockResolvedValue(kind === "server" ? failure("INTERNAL_SERVER_ERROR", 500) : json({}));
    for (const write of [
      () => saveStudentSchool({ schoolId: "school-a" }, { mutationErrorDisplay: "local" }),
      () => replaceStudentAllergens({ status: "NONE", allergenCodes: [] }, { mutationErrorDisplay: "local" }),
      () => updateStudentNotificationPreference({ emailEnabled: false, notificationTime: "08:30:00", timezone: "Asia/Seoul" }, { mutationErrorDisplay: "local" }),
    ]) await expect(write()).rejects.toMatchObject({ code: "MUTATION_RESULT_UNKNOWN", message: expect.stringContaining("확인하지 못했습니다") });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(globalNotice).not.toHaveBeenCalled();
  });
});
