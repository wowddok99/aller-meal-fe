import { afterEach, describe, expect, it, vi } from "vitest";
import { observeModalBody } from "./modal-body-text";

afterEach(() => vi.unstubAllGlobals());

describe("모달 본문 줄 높이", () => {
  it("20px 기준 줄 수로 행간을 정하고 너비·내용·글꼴 변경을 반영한다", async () => {
    let width = 200;
    let height = 40;
    let resize!: (entries: Array<{ contentRect: { width: number } }>) => void;
    let changed!: () => void;
    let fontLoaded!: () => void;
    let frame: FrameRequestCallback | undefined;
    let current = "";
    let baseline = "";
    const remove = vi.fn();
    const clone = { removeAttribute: vi.fn(), querySelectorAll: () => [], setAttribute: vi.fn(), style: { setProperty: (_name: string, value: string) => { baseline = value; } }, getBoundingClientRect: () => ({ height }), remove };
    const element = {
      isConnected: true,
      parentElement: { appendChild: vi.fn() },
      getBoundingClientRect: () => ({ width }),
      cloneNode: () => clone,
      style: { getPropertyValue: () => current, setProperty: (_name: string, value: string) => { current = value; } },
    };
    class Resize { constructor(callback: typeof resize) { resize = callback; } observe() {} disconnect() {} }
    class Mutation { constructor(callback: typeof changed) { changed = callback; } observe() {} disconnect() {} }
    vi.stubGlobal("ResizeObserver", Resize);
    vi.stubGlobal("MutationObserver", Mutation);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frame = callback; return 1; });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", { fonts: { addEventListener: (_name: string, listener: () => void) => { fontLoaded = listener; }, removeEventListener: vi.fn(), ready: Promise.resolve() } });
    const flush = () => { const run = frame; frame = undefined; run?.(0); };
    const stop = observeModalBody(element as unknown as HTMLElement);
    await Promise.resolve();
    flush();
    expect(current).toBe("20px");
    expect(baseline).toBe("20px");
    height = 60; width = 120;
    resize([{ contentRect: { width } }]); flush();
    expect(current).toBe("22px");
    resize([{ contentRect: { width } }]);
    expect(frame).toBeUndefined();
    height = 42;
    changed(); flush();
    expect(current).toBe("20px");
    height = 62;
    fontLoaded(); flush();
    expect(current).toBe("22px");
    expect(remove).toHaveBeenCalledTimes(4);
    stop();
    fontLoaded();
    expect(frame).toBeUndefined();
  });
});
