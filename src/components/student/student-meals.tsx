"use client";

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { ApiNotice } from "@/components/api-notice";
import { LoginLink } from "@/components/auth/login-link";
import { MealQueryControls, MealQueryPanel } from "@/components/member/meal-query-panel";
import { getChildMealQuery, getChildMealUrl } from "@/components/member/child-meal-query";
import { getSeoulToday } from "@/components/public/school-meals/school-meals-date";
import { SuccessToast, useSuccessToast } from "@/components/success-toast";
import { getAllergens, type PersonalizedMealMode } from "@/lib/member-api";
import { StudentApiError } from "@/lib/student-api";
import { StudentIdentity } from "./student-identity";
import { StudentFrame } from "./student-frame";
import { StudentSchoolForm } from "./student-school-form";
import { useStudentProfile } from "./use-student-profile";
import { useStudentMeals } from "./use-student-meals";
import { StudentMealView, StudentMealSummary } from "./student-meal-view";

const description = "본인의 알레르기 기준으로 급식 위험 여부를 확인하세요.";
const panel = "rounded-2xl border border-zinc-200 bg-white p-5 md:p-7 dark:border-zinc-800 dark:bg-[#101419]";

export function StudentMeals() {
  return <Suspense fallback={<StudentFrame title="우리 학교 급식" description={description} parents={[{ label: "본인 관리", href: "/student" }]}><p role="status" className="py-8 text-center text-sm text-zinc-500">조회 조건을 확인하고 있습니다.</p></StudentFrame>}><StudentMealsQuery /></Suspense>;
}

function StudentMealsQuery() {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const { mode, date } = getChildMealQuery(params, getSeoulToday());
  function change(mode: PersonalizedMealMode, date: string) {
    router.replace(getChildMealUrl({ pathname, search: window.location.search, hash: window.location.hash }, { mode, date }), { scroll: false });
  }
  const controls = <MealQueryControls mode={mode} date={date} onChange={change} />;
  return <StudentFrame title="우리 학교 급식" description={description} parents={[{ label: "본인 관리", href: "/student" }]}><StudentMealsContent mode={mode} date={date} controls={controls} /></StudentFrame>;
}

function Retry({ onClick, label = "다시 시도" }: { onClick: () => void; label?: string }) {
  return <button type="button" onClick={onClick} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />{label}</button>;
}

function StudentMealsContent({ mode, date, controls }: { mode: PersonalizedMealMode; date: string; controls: ReactNode }) {
  const { state, load, commit } = useStudentProfile();
  const automaticRefreshAttempted = useRef(false);
  const { notice, notify } = useSuccessToast();
  const [allergenNames, setAllergenNames] = useState<ReadonlyMap<number, string>>(() => new Map());
  useEffect(() => {
    let current = true;
    void getAllergens().then((allergens) => { if (current) setAllergenNames(new Map(allergens.map((allergen) => [allergen.code, allergen.name]))); }).catch(() => { /* Keep server allergen codes visible if names are unavailable. */ });
    return () => { current = false; };
  }, []);
  return <>
    {state.status === "loading" ? <section className={panel}><p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-500"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />학교 설정을 불러오고 있습니다.</p></section> :
      state.status === "error" ? <section className={panel}><ApiNotice centered title="학교 설정을 불러오지 못했습니다" action={<Retry onClick={() => void load()} />}>현재 학교를 확인한 뒤 급식을 조회할 수 있습니다.</ApiNotice></section> :
        !state.profile.school ? <StudentSchoolForm profile={state.profile} onSaved={(profile) => { commit(profile); notify("학교를 저장했습니다."); }} /> :
          state.profile.version !== null ? <>
            <StudentMealResults key={`${state.profile.school.id}:${state.profile.version}:${mode}:${date}`} schoolId={state.profile.school.id} schoolName={state.profile.school.name} version={state.profile.version} mode={mode} date={date} controls={controls} allergenNames={allergenNames} refreshProfile={() => void load()} automaticRefreshAttempted={automaticRefreshAttempted} />
          </> : null}
    <SuccessToast notice={notice} />
  </>;
}

function StudentMealResults({ schoolId, schoolName, version, mode, date, controls, refreshProfile, allergenNames, automaticRefreshAttempted }: { schoolId: string; schoolName: string; version: number; mode: PersonalizedMealMode; date: string; controls: ReactNode; refreshProfile: () => void; allergenNames: ReadonlyMap<number, string>; automaticRefreshAttempted: React.RefObject<boolean> }) {
  const { state, load } = useStudentMeals({ schoolId, version, mode, date });
  const contextChanged = state.status === "error" && state.error instanceof StudentApiError && (state.error.code === "STUDENT_CONTEXT_CHANGED" || state.error.code === "STUDENT_SCHOOL_NOT_SET");
  useEffect(() => {
    if (contextChanged && !automaticRefreshAttempted.current) {
      automaticRefreshAttempted.current = true;
      refreshProfile();
    } else if (state.status === "ready") {
      automaticRefreshAttempted.current = false;
    }
  }, [contextChanged, state.status, refreshProfile, automaticRefreshAttempted]);
  const data = state.status === "ready" ? state.data : undefined;
  const top = <MealQueryPanel identity={<StudentIdentity schoolName={schoolName} />} controls={controls} mode={mode} range={data} />;
  if (state.status !== "ready") {
    const error = state.status === "error" && state.error instanceof StudentApiError ? state.error : undefined;
    const changed = error?.code === "STUDENT_CONTEXT_CHANGED" || error?.code === "STUDENT_SCHOOL_NOT_SET";
    return <>{top}<StudentMealSummary mode={mode} /><section aria-busy={state.status === "loading"} className="rounded-2xl border border-zinc-200 bg-white px-6 py-6 md:px-8 dark:border-zinc-800 dark:bg-[#101419]"><h2 className="text-lg font-extrabold">급식 정보</h2><div className="py-8">{state.status === "loading" ? <p role="status" className="flex items-center justify-center text-sm font-bold text-zinc-500"><LoaderCircle aria-hidden="true" className="mr-2 h-5 w-5 animate-spin" />급식 정보를 불러오고 있습니다.</p> : <ApiNotice centered title={error?.status === 401 ? "로그인이 필요합니다" : "급식을 불러오지 못했습니다"} action={error?.status === 401 ? <LoginLink className="inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 font-bold text-white">로그인</LoginLink> : <Retry label={changed ? "다시 확인" : "다시 시도"} onClick={changed ? refreshProfile : () => void load()} />}>{error?.message ?? "잠시 후 다시 시도해 주세요."}</ApiNotice>}</div></section></>;
  }
  return <>{top}<StudentMealView data={state.data} mode={mode} allergenNames={allergenNames} onRefresh={() => void load()} /></>;
}
