import type { FormEvent, ReactElement } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ login: vi.fn(), profile: vi.fn(), push: vi.fn(), refresh: vi.fn(), hook: 0, values: [] as unknown[] }));
vi.mock("react", async (importOriginal) => ({
  ...await importOriginal<typeof import("react")>(),
  useState: (initial: unknown) => {
    const index = state.hook++;
    if (!(index in state.values)) state.values[index] = index === 0 ? " USER@EXAMPLE.COM " : index === 1 ? "password123" : initial;
    return [state.values[index], (next: unknown) => { state.values[index] = typeof next === "function" ? next(state.values[index]) : next; }];
  },
  useRef: (initial: unknown) => {
    const index = state.hook++;
    if (!(index in state.values)) state.values[index] = { current: initial };
    return state.values[index];
  },
}));
vi.mock("@/generated/api/member", () => ({ getAccountProfile: state.profile }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push, refresh: state.refresh }) }));
vi.mock("@/lib/auth-api", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/auth-api")>(),
  login: state.login,
}));

import { LoginForm } from "./login-form";
import { ApiClientError } from "@/shared/api/api-client-error";

beforeEach(() => {
  vi.clearAllMocks(); state.hook = 0; state.values = [];
  state.profile.mockResolvedValue({ displayName: "학생", email: "user@example.com", userStatus: "ACTIVE", role: "MEMBER", usageType: "STUDENT" });
});
afterEach(() => { vi.unstubAllGlobals(); });

async function submit(next: string) {
  vi.stubGlobal("window", { location: { search: `?next=${encodeURIComponent(next)}`, origin: "https://allermeal.test" } });
  state.hook = 0;
  const section = LoginForm() as ReactElement<{ children: ReactElement[] }>;
  const form = section.props.children[1] as ReactElement<{ onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void> }>;
  const preventDefault = vi.fn();
  await form.props.onSubmit({ preventDefault } as unknown as FormEvent<HTMLFormElement>);
  expect(preventDefault).toHaveBeenCalledOnce();
}

describe("login submission navigation", () => {
  it("uses the returned pending status before an original child destination", async () => {
    state.login.mockResolvedValue({ userStatus: "WITHDRAWAL_PENDING", sessionId: "session-1" });
    await submit("/children/child-1/meals?date=2026-11-09&mode=daily#lunch");
    expect(state.login).toHaveBeenCalledWith({ email: "user@example.com", password: "password123", rememberMe: false });
    expect(state.push).toHaveBeenCalledWith("/account/withdrawal");
    expect(state.refresh).toHaveBeenCalledOnce();
    expect(state.profile).not.toHaveBeenCalled();
  });

  it("keeps a normal account's original child date and fragment", async () => {
    state.login.mockResolvedValue({ userStatus: "ACTIVE" });
    const next = "/children/child-1/meals?date=2026-11-09&mode=daily#lunch";
    await submit(next);
    expect(state.push).toHaveBeenCalledWith(next);
    expect(state.refresh).toHaveBeenCalledOnce();
  });

  it("does not navigate when authentication fails", async () => {
    state.login.mockRejectedValue(new Error("Request failed"));
    await submit("/children/child-1/meals");
    expect(state.push).not.toHaveBeenCalled();
    expect(state.refresh).not.toHaveBeenCalled();
    expect(state.profile).not.toHaveBeenCalled();
  });

  it("loads the latest server profile for the default student destination", async () => {
    state.login.mockResolvedValue({ userStatus: "ACTIVE" });
    await submit("");
    expect(state.profile).toHaveBeenCalledWith({ cache: "no-store" });
    expect(state.push).toHaveBeenCalledWith("/student");
  });

  it("honors a newly pending profile before safe next", async () => {
    state.login.mockResolvedValue({ userStatus: "ACTIVE" });
    state.profile.mockResolvedValue({ userStatus: "WITHDRAWAL_PENDING" });
    await submit("/student/meals?mode=daily&date=2026-11-20#lunch");
    expect(state.push).toHaveBeenCalledWith("/account/withdrawal");
  });

  it("retries only account confirmation after login succeeds and profile loading fails", async () => {
    state.login.mockResolvedValue({ userStatus: "ACTIVE" });
    state.profile.mockRejectedValueOnce(new Error("profile unavailable"));
    await submit("");
    expect(state.push).not.toHaveBeenCalled();
    expect(state.values).toContain("로그인은 완료했지만 계정 정보를 불러오지 못했습니다. 다시 확인해 주세요.");
    expect(state.values).not.toContain("password123");
    await submit("");
    expect(state.login).toHaveBeenCalledOnce();
    expect(state.profile).toHaveBeenCalledTimes(2);
    expect(state.push).toHaveBeenCalledWith("/student");
  });

  it("blocks duplicate credential submissions while login is pending", async () => {
    let finish!: (value: unknown) => void;
    state.login.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const first = submit("");
    const duplicate = submit("");
    expect(state.login).toHaveBeenCalledOnce();
    finish({ userStatus: "ACTIVE" });
    await Promise.all([first, duplicate]);
    expect(state.profile).toHaveBeenCalledOnce();
  });

  it.each([{ status: 401, code: "SESSION_INACTIVE" }, { status: 0, code: "SESSION_CHANGED" }])("returns to credential entry after a confirmed session loss: %j", async ({ status, code }) => {
    state.login.mockResolvedValue({ userStatus: "ACTIVE" });
    state.profile.mockRejectedValueOnce(new ApiClientError({ status, code, message: "session changed" }));
    await submit("");
    expect(state.push).not.toHaveBeenCalled();
    expect(state.values).toContain("로그인 상태가 변경되었습니다. 다시 로그인해 주세요.");
    expect(state.values).not.toContain("password123");
    await submit("");
    expect(state.login).toHaveBeenCalledOnce();
    expect(state.profile).toHaveBeenCalledOnce();
    expect(state.values).toContainEqual({ password: "비밀번호를 입력해 주세요." });
  });
});
