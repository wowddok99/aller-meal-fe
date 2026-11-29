"use client";

import { LoginLink } from "@/components/auth/login-link";

import { NotificationHistoryTable } from "./notification-history-table";
import { NotificationNavigationLink } from "./notification-preference-panel";
import { ApiNotice } from "@/components/api-notice";

import { PageHeading } from "@/components/page-heading";

import {
  Bell,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ChildProfile,
  getChild,
  getNotificationHistory,
  getSchool,
  MemberApiError,
  NotificationHistory,
} from "@/lib/member-api";

const pageSize = 10;

function errorMessage(error: MemberApiError) {
  if (error.status === 401) return "로그인이 필요합니다.";
  if (error.status === 403) return "이메일 인증 또는 자녀 접근 권한을 확인해 주세요.";
  if (error.status === 404) return "자녀 또는 알림 이력을 찾을 수 없습니다.";
  if (error.status === 429) return "요청이 많습니다. 잠시 후 다시 시도해 주세요.";
  return error.message;
}

export function ChildNotificationHistory({ childId }: { childId?: string }) {
  const hasChild = Boolean(childId);
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [schoolName, setSchoolName] = useState("");
  const [history, setHistory] = useState<NotificationHistory | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MemberApiError | null>(null);

  const load = useCallback(async () => {
    if (!childId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [profile, notificationHistory] = await Promise.all([
        getChild(childId),
        getNotificationHistory(childId, page, pageSize),
      ]);
      const school = await getSchool(profile.schoolId).catch(() => null);
      setChild(profile);
      setSchoolName(school?.name ?? "");
      setHistory(notificationHistory);
    } catch (reason) {
      setError(reason instanceof MemberApiError ? reason : new MemberApiError(0, "알림 이력을 불러오지 못했습니다."));
    } finally {
      setLoading(false);
    }
  }, [childId, page]);

  useEffect(() => { void load(); }, [load]);

  const heading = <PageHeading title="알림 이력" description="자녀별 급식 알림 발송 이력을 확인하세요." parents={[{ label: "자녀 관리", href: "/children" }]} />;
  const auth = error?.status === 401;
  const errorNotice = error ? <ApiNotice centered title={auth ? "로그인이 필요합니다" : "알림 이력을 불러오지 못했습니다"} action={auth ? <LoginLink className="inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 font-bold text-white">로그인</LoginLink> : <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도</button>}>{error.status === 0 ? "잠시 후 다시 시도해 주세요." : errorMessage(error)}</ApiNotice> : undefined;
  if (!hasChild) return <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">{heading}<section className="w-full rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-[#101419]"><Bell className="mx-auto h-9 w-9 text-zinc-400" /><h2 className="mt-3 text-xl font-extrabold">등록된 자녀를 먼저 선택해 주세요</h2><p className="mt-2 text-sm font-medium text-zinc-500">자녀를 등록하면 급식 알림 발송 이력을 확인할 수 있어요.</p><Link href="/children" className="mt-5 inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 text-sm font-extrabold text-white">자녀 관리로 이동</Link></section></div>;

  return <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">
    {heading}
    {child && <section className="rounded-2xl border border-zinc-200 bg-white px-6 py-5 md:px-8 md:py-6 dark:border-zinc-800 dark:bg-[#101419]"><div className="flex flex-wrap items-center justify-between gap-5"><div><div className="flex flex-wrap items-center gap-2.5"><h2 className="min-w-0 break-keep text-2xl font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]">{child.name}</h2><span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-bold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">{child.grade}학년 {child.classNumber}반</span></div>{schoolName && <p className="mt-1.5 text-sm font-medium text-zinc-500 dark:text-zinc-400">{schoolName}</p>}</div><NotificationNavigationLink href={`/children/${childId}/notification-preference`} icon={Bell}>이메일 알림 설정</NotificationNavigationLink></div></section>}
    <NotificationHistoryTable data={error ? undefined : history ?? undefined} loading={loading} errorNotice={errorNotice} page={page} onPage={setPage} />
  </div>;
}
