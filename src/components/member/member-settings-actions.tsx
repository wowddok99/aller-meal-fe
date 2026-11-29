"use client";

import { LoaderCircle } from "lucide-react";
import { GuardedLink } from "./guarded-link";

export function MemberSettingsActions({ cancel, onSave, saving, saveDisabled }: {
  cancel: { href: string } | { onClick: () => void };
  onSave: () => void;
  saving: boolean;
  saveDisabled: boolean;
}) {
  const cancelClass = "inline-flex h-11 w-full items-center justify-center rounded-[10px] border border-zinc-300 bg-white px-5 text-sm font-bold text-zinc-700 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-50 md:w-24 dark:border-zinc-700 dark:bg-[#101419] dark:text-zinc-200";
  return <div className="mt-5 flex justify-end">
    <div className="grid w-full grid-cols-2 gap-3 md:flex md:w-auto">
      {"href" in cancel ? (
        <GuardedLink href={cancel.href} onNavigate={(event) => { if (saving) event.preventDefault(); }} aria-disabled={saving} tabIndex={saving ? -1 : undefined} className={`${cancelClass} aria-disabled:cursor-not-allowed aria-disabled:opacity-50`}>취소</GuardedLink>
      ) : (
        <button type="button" onClick={cancel.onClick} disabled={saving} className={cancelClass}>취소</button>
      )}
      <button type="button" onClick={onSave} disabled={saveDisabled || saving} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-mint-500 px-5 text-sm font-extrabold text-white hover:bg-mint-600 focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-50 md:w-24">{saving && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />}{saving ? "저장 중" : "저장"}</button>
    </div>
  </div>;
}
