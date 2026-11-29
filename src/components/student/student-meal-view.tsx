"use client";

import { RefreshCw } from "lucide-react";
import { countMealRisks, MealEmptyResult, MealMenuList, MealRiskSummary } from "@/components/member/meal-results";
import type { PersonalizedMealMode } from "@/lib/member-api";
import type { StudentMealQuery } from "@/lib/student-api";

export function getStudentMealSummary(data: StudentMealQuery) {
  if (data.allergenStatus === "UNSET" || (data.collectionStatus !== "READY" && data.collectionStatus !== "COLLECTING")) return undefined;
  return countMealRisks(data.meals);
}

export function StudentMealSummary({ data, mode = "daily", onRefresh }: { data?: StudentMealQuery; mode?: PersonalizedMealMode; onRefresh?: () => void }) {
  const collecting = data && (data.collectionStatus === "COLLECTING" || data.pendingTargets.length > 0);
  const criteria = data ? data.allergenStatus === "UNSET" ? "unset" : "configured" : "unknown";
  return <MealRiskSummary
    summary={data && getStudentMealSummary(data)}
    mode={mode}
    criteria={criteria}
    allergenHref="/student/settings/allergens"
    collection={collecting ? { pendingCount: data.pendingTargets.length, retryAfterSeconds: data.retryAfterSeconds, onRefresh } : undefined}
  />;
}

export function StudentMealView({ data, mode = "daily", onRefresh, allergenNames = new Map<number, string>() }: { data: StudentMealQuery; mode?: PersonalizedMealMode; onRefresh: () => void; allergenNames?: ReadonlyMap<number, string> }) {
  const collecting = data.collectionStatus === "COLLECTING" || data.pendingTargets.length > 0;
  return <>
    <StudentMealSummary data={data} mode={mode} onRefresh={onRefresh} />
    {!data.meals.length ? data.collectionStatus === "READY" || collecting ? <MealEmptyResult collecting={collecting} /> : <div className="flex flex-wrap items-center gap-3"><p role="alert" className="text-sm text-zinc-500">급식 수집 상태를 확인하지 못했습니다. 다시 확인해 주세요.</p><button type="button" onClick={onRefresh} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />다시 확인</button></div> : <MealMenuList meals={data.meals} allergenNames={allergenNames} showRisk={data.allergenStatus !== "UNSET"} />}
  </>;
}
