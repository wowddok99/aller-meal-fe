import { isValidElement, type FormEvent, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  request: vi.fn(),
  values: [] as unknown[],
  index: 0,
  effects: [] as Array<() => void>,
}));

vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useState(initial: unknown) {
    const index = state.index++;
    if (!(index in state.values)) state.values[index] = index === 0 ? "parent@example.com" : initial;
    return [state.values[index], (value: unknown) => { state.values[index] = value; }];
  },
  useRef(initial: unknown) {
    const index = state.index++;
    if (!(index in state.values)) state.values[index] = { current: initial };
    return state.values[index];
  },
  useEffect(effect: () => void) { state.effects.push(effect); },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/components/success-toast", () => ({
  SuccessToast: () => null,
  useSuccessToast: () => ({ notice: null, notify: vi.fn() }),
}));
vi.mock("@/lib/auth-api", () => ({
  requestPasswordReset: state.request,
  getAuthErrorMessage: () => "요청을 처리하지 못했습니다.",
}));

import { PasswordResetRequestForm } from "./password-reset-form";

function render() {
  state.index = 0;
  state.effects = [];
  return PasswordResetRequestForm();
}

function findElement(node: ReactNode, type: string): ReactElement | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = findElement(child, type);
      if (match) return match;
    }
  }
  if (!isValidElement<{ children?: ReactNode }>(node)) return;
  if (node.type === type) return node;
  return findElement(node.props.children, type);
}

function submit(view = render()) {
  const form = findElement(view, "form") as ReactElement<{
    onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  }>;
  return form.props.onSubmit({ preventDefault() {} } as FormEvent<HTMLFormElement>);
}

beforeEach(() => {
  state.values = [];
  state.request.mockReset();
  vi.useFakeTimers();
});

afterEach(() => vi.useRealTimers());

it("opens help instead of resending during the one-minute wait", async () => {
  state.request.mockResolvedValue(undefined);
  await submit();

  const view = render();
  expect(renderToStaticMarkup(view)).toContain('aria-disabled="true"');
  state.effects.forEach((effect) => effect());
  const button = findElement(view, "button") as ReactElement<{ onClick: () => void }>;
  button.props.onClick();

  const markup = renderToStaticMarkup(render());
  expect(markup).toContain("1분 후 다시 전송할 수 있습니다.");
  expect(markup).toContain("받은편지함과 스팸함");
  vi.advanceTimersByTime(59_999);
  await submit();
  expect(state.request).toHaveBeenCalledOnce();

  vi.advanceTimersByTime(1);
  expect(renderToStaticMarkup(render())).not.toContain('aria-disabled="true"');
  await submit();
  expect(state.request).toHaveBeenCalledTimes(2);
});

it("keeps the request action available after an error", async () => {
  state.request.mockRejectedValueOnce(new Error("request failed"));
  await submit();
  const markup = renderToStaticMarkup(render());
  expect(markup).toContain("요청을 처리하지 못했습니다.");
  expect(markup).not.toContain('aria-disabled="true"');
});
