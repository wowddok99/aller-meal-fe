"use client";

import type { ComponentProps, ReactNode } from "react";
import { Clock3, History, LockKeyhole } from "lucide-react";
import { GuardedLink } from "./guarded-link";
import { MemberSettingsActions } from "./member-settings-actions";

type PreferenceFields = { emailEnabled: boolean; notificationTime: string; timezone: string };

const navigationAction = "inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-sm font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700 dark:bg-[#101419] dark:text-zinc-200 dark:hover:bg-zinc-900";

export function NotificationNavigationLink({ href, icon: Icon, children }: {
  href: string;
  icon: typeof History;
  children: ReactNode;
}) {
  return <GuardedLink href={href} className={navigationAction}>
    <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-mint-700 dark:text-mint-300" />
    {children}
  </GuardedLink>;
}

export function NotificationPreferencePanel({ historyHref, children }: { historyHref: string; children: ReactNode }) {
  return <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#101419]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 p-5 md:p-7 dark:border-zinc-800">
      <h2 className="text-xl font-extrabold tracking-[-0.02em]">알림 설정</h2>
      <NotificationNavigationLink href={historyHref} icon={History}>알림 이력</NotificationNavigationLink>
    </div>
    <div className="p-5 md:p-7">{children}</div>
  </section>;
}

export function NotificationAllergenRequirement({ href, status, keepEnabled = false }: {
  href: string;
  status: "UNSET" | null;
  keepEnabled?: boolean;
}) {
  const message = status === null
    ? "알레르기 기준을 확인하지 못했습니다."
    : keepEnabled
      ? "알레르기 기준을 설정하면 켜둔 알림을 받을 수 있습니다."
      : "알레르기 기준을 설정한 뒤 알림을 받을 수 있습니다.";
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-zinc-50 px-4 py-3 text-sm dark:bg-zinc-950/40 md:px-5">
      <p className="text-zinc-600 dark:text-zinc-300">{message}</p>
      <GuardedLink href={href} className="shrink-0 rounded font-bold text-mint-700 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-mint-500 dark:text-mint-300">
        알레르기 설정
      </GuardedLink>
    </div>
  );
}

export function NotificationPreferenceFields({ value, onChange, disabled, emailSwitchDisabled, timeInvalid, requirement }: {
  value: PreferenceFields;
  onChange: (changes: Partial<Pick<PreferenceFields, "emailEnabled" | "notificationTime">>) => void;
  disabled: boolean;
  emailSwitchDisabled?: boolean;
  timeInvalid?: boolean;
  requirement?: ReactNode;
}) {
  return <div className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
    <div className="flex min-h-20 items-center justify-between gap-5 p-4 md:px-5">
      <div><h3 className="font-extrabold">이메일 알림</h3><p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">급식 알림을 가입한 이메일로 보내드립니다.</p></div>
      <button type="button" role="switch" aria-label="이메일 알림 사용" aria-checked={value.emailEnabled} disabled={disabled || emailSwitchDisabled} onClick={() => onChange({ emailEnabled: !value.emailEnabled })} className={`relative h-7 w-12 shrink-0 cursor-pointer rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${value.emailEnabled ? "bg-mint-500" : "bg-zinc-300 dark:bg-zinc-700"}`}><span className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${value.emailEnabled ? "translate-x-5" : "translate-x-0"}`} /></button>
    </div>
    {requirement}
    <label className="flex min-h-20 flex-col justify-between gap-3 p-4 md:flex-row md:items-center md:px-5">
      <span className="font-extrabold">알림 발송 시간</span>
      <span className="relative w-full md:w-52">
        <Clock3 aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input type="time" step="1" value={value.notificationTime} disabled={disabled || !value.emailEnabled} onChange={(event) => onChange({ notificationTime: event.target.value })} aria-invalid={timeInvalid} className="h-12 w-full rounded-[10px] border border-zinc-300 bg-white pl-11 pr-4 text-sm font-bold outline-none focus:border-mint-500 focus:ring-2 focus:ring-mint-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-[#0b0f13]" />
      </span>
    </label>
    <div className="flex min-h-20 flex-col justify-between gap-3 p-4 md:flex-row md:items-center md:px-5"><h3 className="font-extrabold">시간대</h3><p className="flex h-12 w-full items-center gap-3 rounded-[10px] border border-zinc-300 px-4 text-sm font-bold md:w-52 dark:border-zinc-700"><LockKeyhole aria-hidden="true" className="h-4 w-4" />{value.timezone}</p></div>
  </div>;
}

export function NotificationPreferenceFooter({ dirty, updatedAt, saveError, children, actions }: {
  dirty: boolean;
  updatedAt?: string | null;
  saveError?: ReactNode;
  children?: ReactNode;
  actions: ComponentProps<typeof MemberSettingsActions>;
}) {
  return <>
    {(dirty || updatedAt) && (
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        {dirty && <p role="status" className="font-medium">저장하지 않은 변경 사항이 있습니다.</p>}
        {updatedAt && <p className="ml-auto text-xs">마지막 저장 {new Date(updatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</p>}
      </div>
    )}
    {saveError && <div className="mt-4">{saveError}</div>}
    {children}
    <MemberSettingsActions {...actions} />
  </>;
}
