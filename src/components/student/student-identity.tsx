"use client";

import { useAccountAccess } from "@/components/account-access-provider";

export function StudentIdentity({ schoolName }: { schoolName?: string }) {
  const { profile } = useAccountAccess();
  return <div className="min-w-0"><h2 className="min-w-0 break-keep text-2xl font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]">{profile?.displayName ?? "닉네임 미설정"}</h2><p className="mt-1.5 break-words text-sm font-medium text-zinc-500 dark:text-zinc-400">{schoolName ?? "학교 정보를 확인해 주세요."}</p></div>;
}
