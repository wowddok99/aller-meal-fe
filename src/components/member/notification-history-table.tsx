"use client";

import { useId, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, CircleDashed, LoaderCircle } from "lucide-react";
import type { NotificationHistory, NotificationHistoryItem } from "@/lib/member-api";
import { GuardedLink } from "./guarded-link";

const reasonLabels: Record<string, string> = {
  RISK_DETECTED: "주의 메뉴 감지",
  NO_RISK: "급식 데이터 갱신",
  RISK_UNKNOWN: "위험도 확인 필요",
  RISK_LABELING_FAILED: "알레르기 판별 실패",
  RISK_PENDING: "알레르기 판별 대기",
  NO_MEAL: "급식 정보 없음",
};

const statusLabels: Record<string, string> = {
  PENDING: "발송 대기",
  SENDING: "발송 중",
  RETRY_PENDING: "재시도 대기",
  SENT: "발송 완료",
  FAILED: "발송 실패",
  CANCELED: "발송 취소",
};

type HistoryItem = Omit<NotificationHistoryItem, "sentAt" | "failureCode"> & {
  sentAt?: string | null;
  failureCode?: string | null;
};
type HistoryData = Omit<NotificationHistory, "notifications"> & { notifications: HistoryItem[] };

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return <div className="flex min-w-0 items-start justify-between gap-3 md:block"><dt className="shrink-0 text-xs font-bold text-zinc-500 md:sr-only">{label}</dt><dd className="min-w-0 break-words text-right md:text-left">{children}</dd></div>;
}

function Status({ status }: { status: string }) {
  const tone = status === "SENT" ? "bg-mint-500/10 text-mint-700 dark:text-mint-300" : status === "PENDING" || status === "SENDING" ? "bg-sky-500/10 text-sky-700 dark:text-sky-300" : status === "FAILED" ? "bg-red-500/10 text-red-700 dark:text-red-300" : status === "RETRY_PENDING" ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300";
  return <span title={status} className={`inline-flex min-h-7 items-center rounded-[9px] px-2.5 py-1 text-xs font-semibold ${tone}`}>{statusLabels[status] ?? status}</span>;
}

function sentTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" }).format(date);
}

export function NotificationHistoryTable({ data, loading, errorNotice, page, onPage, getMealHref }: {
  data?: HistoryData;
  loading: boolean;
  errorNotice?: ReactNode;
  page: number;
  onPage: (page: number) => void;
  getMealHref?: (date: string) => string | undefined;
}) {
  const headingId = useId();
  const totalPages = data ? Math.max(1, Math.ceil(data.totalCount / data.pageSize)) : undefined;
  return <section aria-labelledby={headingId} aria-busy={loading} className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#101419]">
    <div className="border-b border-zinc-200 px-6 py-5 md:px-8 dark:border-zinc-800"><h2 id={headingId} className="text-xl font-extrabold">알림 발송 이력</h2><p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">총 {data ? data.totalCount : "-"}건</p></div>
    <div aria-hidden="true" className="hidden grid-cols-6 gap-4 bg-zinc-50 px-6 py-4 text-sm font-bold text-zinc-500 md:grid md:px-8 dark:bg-black/20">{["알림일", "채널", "알림 발생 사유", "발송 상태", "발송 시각", "실패 코드"].map((label) => <span key={label}>{label}</span>)}</div>
    {loading ? <p role="status" className="flex min-h-48 items-center justify-center gap-2 p-6 text-sm text-zinc-500"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />알림 이력을 불러오고 있습니다.</p> : errorNotice ? <div className="p-8">{errorNotice}</div> : data?.notifications.length ?
        <div aria-live="polite">{data.notifications.map((item) => {
          const href = getMealHref?.(item.notificationDate);
          return <dl key={item.notificationId} className="grid gap-3 border-t border-zinc-200 px-6 py-4 text-sm dark:border-zinc-800 md:grid-cols-6 md:items-center md:gap-4 md:px-8">
            <Cell label="알림일">{href ? <GuardedLink href={href} className="rounded font-bold text-mint-700 underline focus-visible:ring-2 focus-visible:ring-mint-500 dark:text-mint-300">{item.notificationDate}</GuardedLink> : item.notificationDate}</Cell>
            <Cell label="채널">{item.channel === "EMAIL" ? "이메일" : item.channel}</Cell><Cell label="알림 발생 사유"><span title={item.reason}>{reasonLabels[item.reason] ?? item.reason}</span></Cell>
            <Cell label="발송 상태"><Status status={item.status} /><p className="mt-1 text-xs text-zinc-500">시도 {item.attemptCount}회</p></Cell><Cell label="발송 시각"><span title={item.sentAt ?? undefined}>{sentTime(item.sentAt)}</span></Cell><Cell label="실패 코드">{item.failureCode ?? "-"}</Cell>
          </dl>;
        })}</div> : <div className="flex min-h-48 flex-col items-center justify-center px-6 py-8 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"><CircleDashed aria-hidden="true" className="h-6 w-6" /></span><h3 className="mt-3 text-base font-bold">표시할 알림 이력이 없습니다</h3><p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">알림이 발송되면 이곳에서 확인할 수 있습니다.</p></div>}
    <nav aria-label="알림 이력 페이지 이동" className="flex items-center justify-center gap-2 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800"><button type="button" aria-label="이전 페이지" disabled={loading || !data || data.page <= 1} onClick={() => data && onPage(data.page - 1)} className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-zinc-300 focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700"><ChevronLeft aria-hidden="true" className="h-5 w-5" /></button><span className="min-w-14 text-center text-sm font-extrabold">{data?.page ?? page} / {totalPages ?? "-"}</span><button type="button" aria-label="다음 페이지" disabled={loading || !data || data.page >= (totalPages ?? 1)} onClick={() => data && onPage(data.page + 1)} className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-zinc-300 focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button></nav>
  </section>;
}
