"use client";

import { useRouter } from "next/navigation";
import { useAccountAccess } from "@/components/account-access-provider";
import { useEditNavigation } from "@/components/member/edit-navigation-guard";

let pending: { token: string; message: string; email: string | undefined } | null = null;
export function createStudentSaveNotice(message: string, email?: string) {
  const token = crypto.randomUUID();
  pending = { token, message, email };
  return token;
}
export function consumeStudentSaveNotice(token: string, email?: string) {
  const notice = pending; pending = null;
  return notice?.token === token && notice.email === email ? notice.message : undefined;
}
/** Called only after every requested write has acknowledged its result. */
export function useStudentSaveReturn() {
  const router = useRouter();
  const navigation = useEditNavigation();
  const { profile } = useAccountAccess();
  return (message: string) => navigation.runTerminalExit(() => {
    const settingsSaved = createStudentSaveNotice(message, profile?.email);
    router.push(`/student?${new URLSearchParams({ settingsSaved })}`);
  });
}
