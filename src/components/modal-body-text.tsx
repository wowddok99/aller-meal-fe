"use client";

import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";

/** 줄 수는 항상 20px 기준 복제본으로 측정해 행간 변경에 따른 진동을 막습니다. */
export function observeModalBody(element: HTMLElement) {
  let frame = 0;
  let lastWidth = -1;
  let active = true;
  const measure = () => {
    frame = 0;
    if (!active || !element.isConnected || !element.parentElement) return;
    const width = element.getBoundingClientRect().width;
    if (width <= 0) return;
    const clone = element.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((item) => item.removeAttribute("id"));
    clone.setAttribute("aria-hidden", "true");
    clone.setAttribute("inert", "");
    Object.assign(clone.style, { position: "fixed", visibility: "hidden", pointerEvents: "none", left: "-100000px", top: "0", width: `${width}px`, height: "auto", maxHeight: "none", overflow: "visible" });
    clone.style.setProperty("--modal-body-line-height", "20px");
    element.parentElement.appendChild(clone);
    const height = clone.getBoundingClientRect().height;
    clone.remove();
    // 결과와 보충 설명 사이 2px 간격은 한 줄로 계산하지 않습니다.
    const lineHeight = height >= 59 ? "22px" : "20px";
    if (element.style.getPropertyValue("--modal-body-line-height") !== lineHeight) element.style.setProperty("--modal-body-line-height", lineHeight);
  };
  const schedule = () => { if (active && !frame) frame = requestAnimationFrame(measure); };
  const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver((entries) => {
    const width = entries[0]?.contentRect.width;
    if (width !== lastWidth) { lastWidth = width; schedule(); }
  });
  resize?.observe(element);
  const mutation = new MutationObserver(schedule);
  mutation.observe(element, { childList: true, characterData: true, subtree: true });
  window.addEventListener("resize", schedule);
  document.fonts?.addEventListener("loadingdone", schedule);
  void document.fonts?.ready.then(schedule);
  schedule();
  return () => {
    active = false;
    if (frame) cancelAnimationFrame(frame);
    resize?.disconnect();
    mutation.disconnect();
    window.removeEventListener("resize", schedule);
    document.fonts?.removeEventListener("loadingdone", schedule);
  };
}

export function useModalBodyRef<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => ref.current ? observeModalBody(ref.current) : undefined, []);
  return ref;
}

export function ModalBodyText({ className = "", ...props }: ComponentProps<"p">) {
  const ref = useModalBodyRef<HTMLParagraphElement>();
  return <p ref={ref} className={`leading-[var(--modal-body-line-height,20px)] ${className}`} {...props} />;
}

export function ModalNoticeText({ title, children, continuation }: { title: string; children?: ReactNode; continuation: boolean }) {
  const ref = useModalBodyRef<HTMLDivElement>();
  return <div ref={ref} className="min-w-0">
    <p className={`text-sm ${continuation ? "font-normal text-zinc-600 dark:text-zinc-300" : "font-semibold text-zinc-700 dark:text-zinc-200"} leading-[var(--modal-body-line-height,20px)]`}>{title}</p>
    {children ? <div className={`${continuation ? "text-zinc-600 dark:text-zinc-300" : "mt-0.5 text-zinc-500 dark:text-zinc-400"} text-sm leading-[var(--modal-body-line-height,20px)]`}>{children}</div> : null}
  </div>;
}
