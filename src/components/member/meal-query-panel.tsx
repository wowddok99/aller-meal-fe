import type { ReactNode } from "react";
import { DatePicker } from "@/components/date-picker";
import { getSeoulToday } from "@/components/public/school-meals/school-meals-date";
import type { PersonalizedMealMode } from "@/lib/member-api";

const modes = [["today", "오늘"], ["daily", "일간"], ["weekly", "주간"]] as const;

export function MealQueryControls({ mode, date, onChange }: {
  mode: PersonalizedMealMode;
  date: string;
  onChange: (mode: PersonalizedMealMode, date: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px]">
      <div role="group" aria-label="급식 조회 범위" className="grid h-11 grid-cols-3 rounded-[10px] border border-zinc-300 p-0.5 dark:border-zinc-700">
        {modes.map(([value, label]) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => onChange(value, value === "today" ? getSeoulToday() : date)} className={`rounded-[8px] text-sm font-extrabold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 ${mode === value ? "bg-mint-500 text-white" : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"}`}>
            {label}
          </button>
        ))}
      </div>
      <DatePicker label={mode === "weekly" ? "기준 날짜" : "조회 날짜"} value={date} disabled={mode === "today"} onChange={(value) => onChange(mode, value)} />
    </div>
  );
}

export function MealQueryPanel({ identity, controls, mode, range }: {
  identity?: ReactNode;
  controls: ReactNode;
  mode: PersonalizedMealMode;
  range?: { rangeStart: string; rangeEnd: string };
}) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white px-6 py-5 md:px-8 md:py-6 dark:border-zinc-800 dark:bg-[#101419]">
      <div className="grid gap-5 lg:grid-cols-[minmax(220px,0.7fr)_minmax(460px,1.3fr)] lg:items-center">
        {identity ?? <h2 className="text-xl font-extrabold">급식 조회</h2>}
        {controls}
      </div>
      {range && (
        <div className="mt-4 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
          <p className="font-medium text-zinc-500 dark:text-zinc-400">
            {mode === "weekly" ? "조회 기간" : "조회 날짜"} <span className="font-bold text-zinc-700 dark:text-zinc-200">{mode === "weekly" ? `${range.rangeStart} ~ ${range.rangeEnd}` : range.rangeStart}</span>
          </p>
        </div>
      )}
    </section>
  );
}
