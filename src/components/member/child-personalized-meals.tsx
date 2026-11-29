"use client";

import { LoginLink } from "@/components/auth/login-link";

import { ApiNotice } from "@/components/api-notice";

import { countMealRisks, MealEmptyResult, MealMenuList, MealRiskSummary } from "./meal-results";
import { PageHeading } from "@/components/page-heading";
import { MealQueryControls, MealQueryPanel } from "./meal-query-panel";

import {
  LoaderCircle, Utensils,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { getSeoulToday } from "@/components/public/school-meals/school-meals-date";
import { getChildMealQuery, getChildMealUrl } from "./child-meal-query";
import {
  ChildProfile, getAllergens, getChild, getPersonalizedMeals, getSchool, MemberApiError,
  PersonalizedMealMode, PersonalizedMealQuery,
} from "@/lib/member-api";

function message(error: MemberApiError) {
  if (error.status === 401) return "로그인이 필요합니다.";
  if (error.status === 403) return "이메일 인증 또는 자녀 접근 권한을 확인해 주세요.";
  if (error.status === 404) return "자녀 또는 급식 정보를 찾을 수 없습니다.";
  if (error.status === 429) return "요청이 많습니다. 잠시 후 다시 시도해 주세요.";
  if (error.status === 502) return "급식 제공 기관과 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  return error.message;
}

export function ChildPersonalizedMeals({ childId }: { childId?: string }) {
  return <Suspense fallback={<div className="mx-auto w-full max-w-[1220px] px-5 pb-12 pt-5"><PageHeading title="자녀 급식" description="자녀의 알레르기 기준으로 급식 위험 여부를 확인하세요." parents={[{ label: "자녀 관리", href: "/children" }]} /><p role="status" className="flex items-center justify-center py-8 text-sm font-bold text-zinc-500"><LoaderCircle aria-hidden="true" className="mr-2 h-5 w-5 animate-spin" />급식 정보를 불러오고 있습니다.</p></div>}><ChildPersonalizedMealsContent childId={childId} /></Suspense>;
}

function ChildPersonalizedMealsContent({ childId }: { childId?: string }) {
  const hasChild = Boolean(childId);
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const { mode, date } = getChildMealQuery(params, getSeoulToday());
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [schoolName, setSchoolName] = useState("");
  const [allergenNames, setAllergenNames] = useState<ReadonlyMap<number, string>>(() => new Map());
  const [data, setData] = useState<PersonalizedMealQuery | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MemberApiError | null>(null);
  const [dataScope, setDataScope] = useState("");
  const requestSequence = useRef(0);
  const scope = `${childId ?? ""}:${mode}:${date}`;

  function changeQuery(nextMode: PersonalizedMealMode, nextDate: string) {
    const href = getChildMealUrl({ pathname, search: window.location.search, hash: window.location.hash }, { mode: nextMode, date: nextDate });
    if (href !== `${pathname}${window.location.search}${window.location.hash}`) router.replace(href, { scroll: false });
  }


  const load = useCallback(async () => {
    const requestId = ++requestSequence.current;
    if (!childId) {
      if (requestId === requestSequence.current) setLoading(false);
      return;
    }
    setLoading(true); setError(null);
    try {
      const [initialProfile, initialMeals, allergens] = await Promise.all([getChild(childId), getPersonalizedMeals(childId, mode, date), getAllergens().catch(() => [])]);
      let profile = initialProfile;
      let meals = initialMeals;
      if (profile.version !== undefined && meals.profileVersion !== undefined && (profile.version !== meals.profileVersion || profile.schoolId !== meals.schoolId)) {
        [profile, meals] = await Promise.all([getChild(childId), getPersonalizedMeals(childId, mode, date)]);
      }
      const school = await getSchool(profile.schoolId).catch(() => null);
      if (requestId !== requestSequence.current) return;
      if (profile.id !== childId || meals.childId !== childId) throw new MemberApiError(0, "자녀 급식 정보를 확인하지 못했습니다.");
      if (profile.version === undefined || meals.profileVersion === undefined || profile.version !== meals.profileVersion || profile.schoolId !== meals.schoolId) {
        throw new MemberApiError(0, "학교나 알레르기 설정을 확인하지 못했습니다. 다시 시도해 주세요.");
      }
      setChild(profile); setSchoolName(school?.name ?? ""); setAllergenNames(new Map(allergens.map((allergen) => [allergen.code, allergen.name]))); setData(meals); setDataScope(scope);
    } catch (reason) {
      if (requestId !== requestSequence.current) return;
      setChild(null); setData(null); setSchoolName(""); setAllergenNames(new Map());
      setError(reason instanceof MemberApiError ? reason : new MemberApiError(0, "자녀 급식을 불러오지 못했습니다."));
      setDataScope(scope);
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [childId, date, mode, scope]);

  useEffect(() => {
    void load();
    return () => {
      requestSequence.current += 1;
    };
  }, [load]);

  const heading = <PageHeading title="자녀 급식" description="자녀의 알레르기 기준으로 급식 위험 여부를 확인하세요." parents={[{ label: "자녀 관리", href: "/children" }]} />;
  const queryControls = <MealQueryControls mode={mode} date={date} onChange={changeQuery} />;
  const currentChild = !loading && child?.id === childId && data?.childId === childId && dataScope === scope;
  const currentError = dataScope === scope ? error : null;
  if (hasChild && (!currentChild || currentError)) {
    const auth = currentError?.status === 401;
    return <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">
      {heading}
      <MealQueryPanel controls={queryControls} mode={mode} />
      <MealRiskSummary mode={mode} criteria="unknown" />
      <section aria-busy={loading || dataScope !== scope} className="rounded-2xl border border-zinc-200 bg-white px-6 py-6 md:px-8 dark:border-zinc-800 dark:bg-[#101419]"><h2 className="text-lg font-extrabold">급식 정보</h2><div className="py-8">{currentError ? <ApiNotice centered title={auth ? "로그인이 필요합니다" : "자녀 급식을 불러오지 못했습니다"} action={auth ? <LoginLink className="inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 font-bold text-white">로그인</LoginLink> : <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도</button>}>{message(currentError)}</ApiNotice> : <p role="status" className="flex items-center justify-center text-sm font-bold text-zinc-500"><LoaderCircle aria-hidden="true" className="mr-2 h-5 w-5 animate-spin" />자녀 급식을 불러오고 있습니다.</p>}</div></section>
    </div>;
  }
  if (!hasChild) return <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">{heading}<section className="w-full rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-[#101419]"><Utensils className="mx-auto h-9 w-9 text-zinc-400" /><h2 className="mt-3 text-xl font-extrabold">등록된 자녀를 먼저 선택해 주세요</h2><p className="mt-2 text-sm font-medium text-zinc-500">자녀를 등록하면 알레르기 기준에 맞춘 급식을 확인할 수 있어요.</p><Link href="/children" className="mt-5 inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 text-sm font-extrabold text-white">자녀 관리로 이동</Link></section></div>;
  if (!child || !data) return null;
  const collecting = data.collectionStatus === "COLLECTING" || data.pendingTargets.length > 0;
  const showRisk = data.allergenStatus === "NONE" || data.allergenStatus === "SET";
  const criteria = data.allergenStatus === "UNSET" ? "unset" : showRisk ? "configured" : "unavailable";

  return <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">
    {heading}
    <MealQueryPanel
      identity={<div><div className="flex flex-wrap items-center gap-2.5"><h2 className="min-w-0 break-keep text-2xl font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]">{child.name}</h2><span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-bold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">{child.grade}학년 {child.classNumber}반</span></div>{schoolName && <p className="mt-1.5 text-sm font-medium text-zinc-500 dark:text-zinc-400">{schoolName}</p>}</div>}
      controls={queryControls}
      mode={mode}
      range={data}
    />
    <MealRiskSummary
      mode={mode}
      criteria={criteria}
      summary={showRisk && (data.collectionStatus === "READY" || collecting) ? countMealRisks(data.meals) : undefined}
      allergenHref={`/children/${childId}/allergens`}
      collection={collecting ? {
        pendingCount: data.pendingTargets?.length ?? 0,
        retryAfterSeconds: data.retryAfterSeconds,
        onRefresh: () => void load(),
        loading,
      } : undefined}
    />
    {!data.meals.length ? data.collectionStatus === "READY" || collecting ? <MealEmptyResult collecting={collecting} /> : <div className="flex flex-wrap items-center gap-3"><p role="alert" className="text-sm text-zinc-500">급식 수집 상태를 확인하지 못했습니다. 다시 확인해 주세요.</p><button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />다시 확인</button></div> : <MealMenuList meals={data.meals} allergenNames={allergenNames} showRisk={showRisk} />}
  </div>;
}
