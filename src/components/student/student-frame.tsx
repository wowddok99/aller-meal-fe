"use client";

import type { ReactNode } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { useAccountAccess } from "@/components/account-access-provider";
import { ApiNotice } from "@/components/api-notice";
import { LoginLink } from "@/components/auth/login-link";
import { PageHeading } from "@/components/page-heading";

/** The shared shell stays visible; student data components mount only after server confirmation. */
export function StudentFrame({ title, description, controls, children, parents }: { parents?: Array<{ label: string; href: string }>; title: string; description: string; controls?: ReactNode; children: ReactNode }) {
  const { profile, isAuthenticated, sessionChecking, reloadAccount } = useAccountAccess();
  const allowed = !sessionChecking && isAuthenticated === true && profile?.userStatus === "ACTIVE" && profile.usageType === "STUDENT";
  const denied = isAuthenticated === true && profile?.userStatus === "ACTIVE" && (profile.usageType === "PARENT" || profile.usageType === null);
  return <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">
    <PageHeading title={title} description={description} parents={parents} />
    {controls}
    {allowed ? children : <section className="rounded-2xl border border-zinc-200 bg-white p-6 md:p-8 dark:border-zinc-800 dark:bg-[#101419]">
      {sessionChecking || profile?.userStatus === "WITHDRAWAL_PENDING" ? <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-zinc-500"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />계정 상태를 확인하고 있습니다.</p> :
        <ApiNotice centered title={isAuthenticated === false ? "로그인이 필요합니다" : denied ? "학생 계정에서 이용할 수 있습니다" : "계정 정보를 불러오지 못했습니다"}
          action={isAuthenticated === false ? <LoginLink className="inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 text-sm font-bold text-white">로그인</LoginLink> : denied ? undefined :
            <button type="button" onClick={reloadAccount} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />다시 시도</button>}>
          {isAuthenticated === false ? "로그인한 뒤 우리 학교 급식을 확인해 주세요." : denied ? "자녀 급식 메뉴를 이용해 주세요." : "잠시 후 다시 시도해 주세요."}
        </ApiNotice>}
    </section>}
  </div>;
}
