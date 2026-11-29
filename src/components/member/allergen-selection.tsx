import { Check, CircleHelp } from "lucide-react";
import type { Allergen } from "@/lib/member-api";
import { GuardedLink } from "./guarded-link";

export function AllergenSelectionHeading() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-extrabold tracking-[-0.02em]">알레르기 성분 선택</h2>
      <GuardedLink href="/allergens" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700 dark:bg-[#101419] dark:text-zinc-200 dark:hover:bg-zinc-900">
        <CircleHelp aria-hidden="true" className="h-4 w-4 text-mint-700 dark:text-mint-300" />성분 안내
      </GuardedLink>
    </div>
  );
}

export function AllergenUnsetNotice() {
  return <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">아직 알레르기를 설정하지 않았습니다. 저장하지 않고 나가도 급식 메뉴를 볼 수 있습니다.</p>;
}

export function AllergenNoneOption({ checked, disabled, onToggle }: {
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <label className={`mt-5 flex items-center gap-3 rounded-[10px] border p-4 focus-within:ring-2 focus-within:ring-mint-500 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${checked ? "border-mint-500 bg-mint-50 dark:bg-mint-950/20" : "border-zinc-200 dark:border-zinc-700"}`}>
      <input type="checkbox" aria-label="알레르기 없음" checked={checked} disabled={disabled} onChange={onToggle} className="h-4 w-4 cursor-pointer accent-mint-600 disabled:cursor-not-allowed" />
      <span className="font-bold">알레르기 없음</span>
    </label>
  );
}

export function AllergenOptions({ allergens, selectedCodes, onToggle, disabled }: {
  allergens: Allergen[];
  selectedCodes: number[];
  onToggle: (code: number) => void;
  disabled: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="mt-5 grid min-w-0 gap-2.5 disabled:opacity-60 disabled:[&_label]:cursor-not-allowed sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
      <legend className="mb-3 text-sm font-medium text-zinc-500 dark:text-zinc-400">해당하는 성분을 모두 선택해 주세요.</legend>
      {allergens.map((allergen) => {
        const checked = selectedCodes.includes(allergen.code);
        return (
          <label key={allergen.code} className={`flex min-h-14 min-w-0 cursor-pointer items-center gap-3 rounded-[10px] border px-4 transition-colors focus-within:ring-2 focus-within:ring-mint-500 ${checked ? "border-mint-500 bg-mint-50 text-mint-800 dark:bg-mint-950/30 dark:text-mint-200" : "border-zinc-200 hover:border-mint-400 dark:border-zinc-700"}`}>
            <input type="checkbox" aria-label={allergen.name} checked={checked} onChange={() => onToggle(allergen.code)} className="sr-only" />
            <span aria-hidden="true" className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${checked ? "border-mint-500 bg-mint-500 text-white" : "border-zinc-400"}`}>
              {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            </span>
            <span aria-hidden="true" className={`inline-flex min-w-6 shrink-0 justify-center rounded-md px-1.5 py-0.5 text-xs font-extrabold ${checked ? "bg-mint-500/15 text-mint-800 dark:text-mint-200" : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300"}`}>{allergen.code}</span>
            <span className="min-w-0 break-words text-sm font-extrabold">{allergen.name}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function AllergenSelectionSummary({ allergens, selectedCodes, confirmedNone, onClear, disabled }: {
  allergens: Allergen[];
  selectedCodes: number[];
  confirmedNone?: boolean;
  onClear: () => void;
  disabled: boolean;
}) {
  const selectedAllergens = allergens.filter((allergen) => selectedCodes.includes(allergen.code));
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {confirmedNone ? <span className="text-sm font-semibold">알레르기 없음</span> : selectedAllergens.length === 0 ? (
          <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">선택한 성분 없음</span>
        ) : (
          <>
            <span className="text-sm font-bold text-zinc-500 dark:text-zinc-400">선택한 성분 ({selectedAllergens.length}개)</span>
            {selectedAllergens.map((allergen) => (
              <span key={allergen.code} className="rounded-full border border-mint-200 bg-mint-50 px-3 py-1 text-xs font-bold text-mint-700 dark:border-mint-900 dark:bg-mint-950/30 dark:text-mint-300">{allergen.code} {allergen.name}</span>
            ))}
          </>
        )}
      </div>
      <button type="button" disabled={disabled || selectedCodes.length === 0} onClick={onClear} className="h-10 rounded-[10px] border border-zinc-300 px-4 text-sm font-bold transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900">선택 해제</button>
    </div>
  );
}
