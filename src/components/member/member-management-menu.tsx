"use client";

import { MoreVertical, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { GuardedLink } from "./guarded-link";

function menuItems(menu: HTMLElement | null) {
  return Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
}

export function MemberManagementMenu({ label, editHref, guarded, onDelete }: {
  label: string;
  editHref: string;
  guarded?: boolean;
  onDelete?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const openAtEnd = useRef(false);
  const menuId = useId();
  const EditLink = guarded ? GuardedLink : Link;

  function closeAndFocusTrigger() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const items = menuItems(menu.current);
    items.at(openAtEnd.current ? -1 : 0)?.focus();
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeAndFocusTrigger();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={container} className="relative -mr-2">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => { openAtEnd.current = false; setOpen(!open); }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          openAtEnd.current = event.key === "ArrowUp";
          setOpen(true);
        }}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
      >
        <MoreVertical className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={label}
          className="absolute right-0 top-full z-20 mt-2 w-28 rounded-xl border border-zinc-200 bg-white p-1.5 text-left shadow-lg dark:border-zinc-700 dark:bg-[#151b22]"
          onKeyDown={(event) => {
            if (event.key === "Tab") {
              closeAndFocusTrigger();
              return;
            }
            if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const items = menuItems(menu.current);
            if (!items.length) return;
            if (event.key === "Home") { items[0].focus(); return; }
            if (event.key === "End") { items.at(-1)?.focus(); return; }
            const current = items.indexOf(event.target as HTMLElement);
            const direction = event.key === "ArrowDown" ? 1 : -1;
            items[(current + direction + items.length) % items.length]?.focus();
          }}
        >
          <EditLink role="menuitem" tabIndex={-1} href={editHref} onClick={closeAndFocusTrigger} className="flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-bold text-zinc-700 transition-colors hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-mint-500 dark:text-zinc-200 dark:hover:bg-zinc-800">
            <Pencil className="h-4 w-4" aria-hidden="true" />수정
          </EditLink>
          {onDelete && (
            <button type="button" role="menuitem" tabIndex={-1} onClick={() => { closeAndFocusTrigger(); onDelete(); }} className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-bold text-red-600 transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 dark:text-red-400 dark:hover:bg-red-950/20">
              <Trash2 className="h-4 w-4" aria-hidden="true" />삭제
            </button>
          )}
        </div>
      )}
    </div>
  );
}
