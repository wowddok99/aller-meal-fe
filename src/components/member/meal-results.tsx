"use client";

import { useState } from "react";
import { ChevronDown, Info, RefreshCw, Utensils } from "lucide-react";
import { GuardedLink as Link } from "@/components/member/guarded-link";
import type { PersonalizedMeal, PersonalizedMealItem, PersonalizedMealMode } from "@/lib/member-api";
type MealItem = Omit<PersonalizedMealItem, "riskLevel"> & { riskLevel: string | null };
type Meal = Omit<PersonalizedMeal, "items" | "origins" | "riskLevel" | "riskVersion"> & {
  items: MealItem[];
  origins?: { ingredients?: string[]; origin?: string }[] | null;
  riskLevel: string | null;
};
type RiskCounts = { safe: number; risky: number; unknown: number };

function mealType(value: string) {
  return ({ BREAKFAST: "아침", LUNCH: "점심", DINNER: "저녁" } as Record<string, string>)[value] ?? value;
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  }).format(date);
}

function formatMealDate(value: string) {
  const date = new Date(`${value}T12:00:00+09:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    weekday: "short",
    timeZone: "Asia/Seoul",
  }).format(date);
}

function risk(value: string | null, labeling?: string) {
  if (value === "SAFE" && labeling !== "PENDING" && labeling !== "LABELING_FAILED") {
    return { label: "안전", style: "border-mint-500/50 text-mint-700 dark:text-mint-300" };
  }
  if (value === "RISKY") return { label: "주의", style: "border-amber-500/60 text-amber-800 dark:text-amber-300" };
  if (labeling === "LABELING_FAILED" || value === "LABELING_FAILED") return { label: "판별 실패", style: "border-amber-500/50 text-amber-800 dark:text-amber-300" };
  if (labeling === "PENDING" || value === "PENDING") return { label: "확인 중", style: "border-amber-500/50 text-amber-800 dark:text-amber-300" };
  return { label: "확인 필요", style: "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300" };
}

function RiskBadge({ value, labeling }: { value: string | null; labeling?: string }) {
  const item = risk(value, labeling);
  return <span className={`inline-flex h-8 w-fit items-center justify-self-start rounded-[9px] border px-3 text-xs font-extrabold ${item.style}`}>{item.label}</span>;
}

function Detail({ label, value, asList = false }: { label: string; value: string; asList?: boolean }) {
  const [open, setOpen] = useState(false);
  return <div className="border-t border-zinc-200 dark:border-zinc-800"><button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex h-12 w-full items-center justify-between px-6 text-sm font-extrabold transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint-500 md:px-8 dark:hover:bg-white/[0.02]"><span>{label}</span><ChevronDown className={`h-4 w-4 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`} /></button>{open && <div className="border-t border-zinc-200 bg-zinc-50 px-6 py-3 text-sm font-medium leading-6 text-zinc-600 md:px-8 dark:border-zinc-800 dark:bg-black/20 dark:text-zinc-300">{value ? asList ? <ul className="space-y-1.5">{value.split(" · ").map((item) => <li key={item}>{item}</li>)}</ul> : <p>{value}</p> : <p>제공된 정보가 없습니다.</p>}</div>}</div>;
}

function OriginDetail({ origins, fallback }: { origins?: Meal["origins"]; fallback: string }) {
  const [open, setOpen] = useState(false);
  const hasOrigins = Boolean(origins?.length);
  return <div className="border-t border-zinc-200 dark:border-zinc-800"><button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex h-12 w-full items-center justify-between px-6 text-sm font-extrabold transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint-500 md:px-8 dark:hover:bg-white/[0.02]"><span>원산지 정보</span><ChevronDown className={`h-4 w-4 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`} /></button>{open && <div className="border-t border-zinc-200 bg-zinc-50 px-6 py-3 text-sm font-medium leading-6 text-zinc-600 md:px-8 dark:border-zinc-800 dark:bg-black/20 dark:text-zinc-300">{hasOrigins ? <dl className="space-y-1.5">{origins?.map((item) => <div key={`${item.ingredients?.join(",")}-${item.origin}`} className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1"><dt>{item.ingredients?.join(", ")}:</dt><dd>{item.origin}</dd></div>)}</dl> : <p>{fallback || "제공된 정보가 없습니다."}</p>}</div>}</div>;
}

function MealCard({ meal, allergenNames, showDate = true, showRisk = true }: { meal: Meal; allergenNames: ReadonlyMap<number, string>; showDate?: boolean; showRisk?: boolean }) {
  const items = [...(meal.items ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  return <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#101419]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-6 py-4 md:px-8 dark:border-zinc-800"><div className="flex items-center gap-3"><h3 className="text-xl font-extrabold tracking-[-0.02em]">{mealType(meal.mealType)}</h3>{showDate && <span className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">{meal.mealDate}</span>}</div><div className="flex flex-wrap items-center gap-3">{showRisk && <RiskBadge value={meal.riskLevel} labeling={meal.labelingStatus} />}<span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">수신 {formatDateTime(meal.sourceReceivedAt)}</span></div></div>
    {items.length ? <><div className={`hidden gap-3 border-b border-zinc-200 bg-zinc-50 px-6 py-3 text-xs font-bold text-zinc-500 md:gap-x-5 md:px-8 dark:border-zinc-800 dark:bg-black/20 dark:text-zinc-400 md:grid ${showRisk ? "grid-cols-3" : ""}`}><span>메뉴</span>{showRisk && <><span>알레르기 위험</span><span>주의 성분</span></>}</div><div className="divide-y divide-zinc-200 dark:divide-zinc-800">{items.map((item, index) => <MealRow key={`${item.displayOrder}-${item.name}`} item={item} index={index} allergenNames={allergenNames} showRisk={showRisk} />)}</div></> : <p className="p-8 text-center text-sm font-semibold text-zinc-500">표시할 메뉴가 없습니다.</p>}
    <Detail label="영양 정보" value={meal.nutritionInfo} asList /><OriginDetail origins={meal.origins} fallback={meal.originInfo} />
  </section>;
}

function MealDay({ date, meals, allergenNames, showRisk }: { date: string; meals: Meal[]; allergenNames: ReadonlyMap<number, string>; showRisk: boolean }) {
  return <section aria-labelledby={`meal-date-${date}`} className="space-y-3">
    <div className="flex items-baseline justify-between gap-3 px-1">
      <h2 id={`meal-date-${date}`} className="text-base font-extrabold tracking-[-0.02em]">{formatMealDate(date)}</h2>
      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{meals.length}식</span>
    </div>
    <div className="space-y-3">{meals.map((meal) => <MealCard key={meal.mealId} meal={meal} allergenNames={allergenNames} showDate={false} showRisk={showRisk} />)}</div>
  </section>;
}

function MealRow({ item, index, allergenNames, showRisk }: { item: MealItem; index: number; allergenNames: ReadonlyMap<number, string>; showRisk: boolean }) {
  const matchedAllergens = item.matchedAllergenCodes?.map((code) => allergenNames.get(code) ?? `${code}번 성분`) ?? [];
  return <div className={`grid gap-3 px-6 py-3.5 md:gap-x-5 md:px-8 md:items-center ${showRisk ? "md:grid-cols-3" : ""}`}>
    <div className="flex min-w-0 items-start gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-bold dark:bg-zinc-800">{index + 1}</span><div className="min-w-0"><p className="font-extrabold">{item.name}</p>{item.rawText && item.rawText !== item.name && <p className="truncate text-xs font-medium text-zinc-500 dark:text-zinc-400">{item.rawText}</p>}</div></div>
    {showRisk && <><RiskBadge value={item.riskLevel} labeling={item.labelingStatus} />
    {matchedAllergens.length ? <p className="text-sm font-bold text-amber-800 dark:text-amber-300">{matchedAllergens.join(", ")}</p> : <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">해당 없음</p>}</>}
  </div>;
}

export function countMealRisks(meals: Meal[]): RiskCounts {
  const counts = { safe: 0, risky: 0, unknown: 0 };
  for (const meal of meals) {
    for (const item of meal.items ?? []) {
      const label = risk(item.riskLevel, item.labelingStatus).label;
      if (label === "안전") counts.safe += 1;
      else if (label === "주의") counts.risky += 1;
      else counts.unknown += 1;
    }
  }
  return counts;
}

export function MealMenuList({ meals, allergenNames, showRisk = true }: {
  meals: Meal[];
  allergenNames: ReadonlyMap<number, string>;
  showRisk?: boolean;
}) {
  const grouped = new Map<string, Meal[]>();
  for (const meal of meals) {
    const day = grouped.get(meal.mealDate);
    if (day) day.push(meal);
    else grouped.set(meal.mealDate, [meal]);
  }

  return <div className="space-y-7">
    {[...grouped.entries()].map(([date, dayMeals]) => (
      <MealDay key={date} date={date} meals={dayMeals} allergenNames={allergenNames} showRisk={showRisk} />
    ))}
  </div>;
}

export function MealRiskSummary({ summary, mode, criteria, allergenHref, collection }: {
  summary?: RiskCounts;
  mode: PersonalizedMealMode;
  criteria: "unset" | "configured" | "unknown" | "unavailable";
  allergenHref?: string;
  collection?: { pendingCount: number; retryAfterSeconds?: number | null; onRefresh?: () => void; loading?: boolean };
}) {
  const unset = criteria === "unset";
  return <section className="rounded-2xl border border-zinc-200 bg-white px-6 py-6 md:px-8 dark:border-zinc-800 dark:bg-[#101419]">
    <div className="flex items-center justify-between gap-4"><h2 className="text-lg font-extrabold tracking-[-0.02em]">{mode === "weekly" ? "주간 위험 요약" : "위험 요약"}</h2>{allergenHref && <Link href={allergenHref} className="text-sm font-bold text-mint-700 underline-offset-4 transition-colors hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:text-mint-300">{unset ? "알레르기 설정" : criteria === "configured" ? "알레르기 기준 수정" : "알레르기 기준"}</Link>}</div>
    {unset ? <p className="mt-5 text-sm font-medium text-zinc-500 dark:text-zinc-400">알레르기 기준을 설정하면 메뉴별 위험 여부를 확인할 수 있습니다.</p> : criteria === "unavailable" ? (
      <p className="mt-5 text-sm font-medium text-zinc-500 dark:text-zinc-400">알레르기 기준을 확인하지 못했습니다.</p>
    ) : <div className="mt-5 grid divide-y divide-zinc-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-zinc-800"><Summary label="주의" description="알레르기 확인이 필요한 메뉴" value={summary?.risky} tone="amber" /><Summary label="안전" description="등록된 알레르기 성분이 없는 메뉴" value={summary?.safe} tone="mint" /><Summary label="확인 필요" description="정보 확인 또는 판별이 필요한 메뉴" value={summary?.unknown} tone="zinc" /></div>}
    {collection && <div role="status" className="mt-5 flex flex-col gap-3 border-l-2 border-amber-500 bg-amber-500/[0.06] px-4 py-3 text-sm md:flex-row md:items-center md:justify-between"><p className="flex items-start gap-2 font-bold text-amber-900 dark:text-amber-300"><Info className="mt-0.5 h-4 w-4 shrink-0" /> 급식 정보를 준비 중입니다. 확인 전 항목은 안전으로 판단하지 마세요.</p><div className="flex items-center gap-3"><p className="shrink-0 text-xs font-bold text-amber-800 dark:text-amber-300">{collection.pendingCount}건 대기{typeof collection.retryAfterSeconds === "number" ? ` · 약 ${collection.retryAfterSeconds}초 후 재확인` : ""}</p><button type="button" onClick={collection.onRefresh} disabled={collection.loading} className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-amber-500/60 bg-white px-3 text-xs font-extrabold text-amber-900 transition-colors hover:bg-amber-500/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50 dark:bg-[#101419] dark:text-amber-300"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 확인</button></div></div>}
  </section>;
}

function Summary({ label, description, value, tone }: { label: string; description: string; value?: number; tone: "mint" | "amber" | "zinc" }) {
  const config = {
    mint: { value: "text-mint-700 dark:text-mint-300" },
    amber: { value: "text-amber-800 dark:text-amber-300" },
    zinc: { value: "text-zinc-800 dark:text-zinc-100" },
  }[tone];
  return <div className="min-h-[116px] px-0 py-4 first:pt-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:[&:not(:first-child)]:pl-6"><p className="text-sm font-bold text-zinc-600 dark:text-zinc-300">{label}</p><p className={`mt-1.5 text-2xl font-extrabold leading-none tracking-[-0.03em] ${config.value}`}>{value === undefined ? <><span aria-hidden="true">-</span><span className="sr-only">조회 전</span></> : <>{value}<span className="ml-0.5 text-base font-bold">개</span></>}</p><p className="mt-2 text-sm font-medium leading-5 text-zinc-500 dark:text-zinc-400">{description}</p></div>;
}

export function MealEmptyResult({ collecting }: { collecting: boolean }) {
  return (
    <section className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-[#101419]">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
        <Utensils aria-hidden="true" className="h-6 w-6" />
      </span>
      <h2 className="mt-3 text-base font-bold text-zinc-800 dark:text-zinc-100">{collecting ? "급식을 수집하고 있습니다" : "조회된 급식이 없습니다"}</h2>
      <p className="mt-2 text-sm font-medium text-zinc-500">{collecting ? "잠시 후 새로고침해 주세요." : "다른 날짜나 조회 범위를 선택해 주세요."}</p>
    </section>
  );
}
