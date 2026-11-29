import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { SessionRestore } from "@/components/auth/session-restore";
import { getProtectedRestoreDestination } from "@/shared/auth/protected-page-session";

export const metadata: Metadata = { description: "로그인 상태를 확인합니다." };

export default async function RestorePage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <AuthShell showDescription={false} showSecurityNotice={false} compact><SessionRestore next={getProtectedRestoreDestination(next)} /></AuthShell>;
}
