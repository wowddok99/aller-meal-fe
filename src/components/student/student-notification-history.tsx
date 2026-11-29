"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, RefreshCw } from "lucide-react";
import { NotificationHistoryTable } from "@/components/member/notification-history-table";
import { NotificationNavigationLink } from "@/components/member/notification-preference-panel";
import { ApiNotice } from "@/components/api-notice";
import { LoginLink } from "@/components/auth/login-link";
import { GuardedLink } from "@/components/member/guarded-link";
import { getStudentNotificationHistory, StudentApiError, type StudentNotificationHistory as History } from "@/lib/student-api";
import { parseDateValue } from "@/lib/date-picker-date";
import { StudentIdentity } from "./student-identity";
import { useStudentProfile } from "./use-student-profile";
import { StudentFrame } from "./student-frame";

type HistoryState = { status: "loading" } | { status: "error"; error: unknown } | { status: "ready"; data: History };
const pageSize = 10;
export function getStudentNotificationMealUrl(date: string) {
  return parseDateValue(date) ? `/student/meals?${new URLSearchParams({ mode: "daily", date })}` : undefined;
}

export function useStudentHistory() {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ page: number; state: HistoryState }>({ page: 1, state: { status: "loading" } });
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    const current = ++generation.current;
    controller.current?.abort(); controller.current = new AbortController();
    setResult({ page, state: { status: "loading" } });
    try {
      const data = await getStudentNotificationHistory(page, pageSize, { signal: controller.current.signal });
      if (current === generation.current) setResult({ page, state: { status: "ready", data } });
    } catch (error) { if (current === generation.current) setResult({ page, state: { status: "error", error } }); }
  }, [page]);
  useEffect(() => { void load(); return () => { generation.current += 1; controller.current?.abort(); }; }, [load]);
  return { page, state: result.page === page ? result.state : { status: "loading" } as HistoryState, load, onPage: (next: number) => { if (Number.isSafeInteger(next) && next > 0) setPage(next); } };
}

export function StudentNotificationHistory() {
  return <StudentFrame title="알림 이력" description="본인 계정으로 발송한 급식 이메일의 상태와 사유를 확인해 주세요." parents={[{ label: "본인 관리", href: "/student" }]}><HistoryContent /></StudentFrame>;
}

function HistoryContent() {
  const { page, state, load, onPage } = useStudentHistory();
  const { state: schoolState } = useStudentProfile();
  return <>
    <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-zinc-200 bg-white px-6 py-5 md:px-8 dark:border-zinc-800 dark:bg-[#101419]"><StudentIdentity schoolName={schoolState.status === "ready" ? schoolState.profile.school?.name : undefined} /><NotificationNavigationLink href="/student/settings/notifications" icon={Bell}>이메일 알림 설정</NotificationNavigationLink></section>
    <StudentHistoryTable state={state} page={page} onRetry={() => void load()} onPage={onPage} />
  </>;
}

export function StudentHistoryTable({ state, page, onRetry, onPage }: { state: HistoryState; page: number; onRetry: () => void; onPage: (page: number) => void }) {
  const data = state.status === "ready" ? state.data : undefined;
  const error = state.status === "error" && state.error instanceof StudentApiError ? state.error : undefined;
  const retry = <button type="button" onClick={onRetry} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />다시 시도</button>;
  const errorNotice = state.status === "error" ? <ApiNotice centered title="알림 이력을 불러오지 못했습니다" action={error?.code === "STUDENT_SCHOOL_NOT_SET" ? <GuardedLink href="/student/settings/school" className="text-sm font-bold text-mint-700 underline dark:text-mint-300">학교 선택</GuardedLink> : error?.status === 401 ? <LoginLink className="text-sm font-bold text-mint-700 underline dark:text-mint-300">로그인</LoginLink> : retry}>{error?.message ?? "잠시 후 다시 시도해 주세요."}</ApiNotice> : undefined;
  return <NotificationHistoryTable data={data} loading={state.status === "loading"} errorNotice={errorNotice} page={page} onPage={onPage} getMealHref={getStudentNotificationMealUrl} />;
}
