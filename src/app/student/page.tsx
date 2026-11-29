import type { Metadata } from "next";
import { MemberShell } from "@/components/member/member-shell";
import { StudentOverview } from "@/components/student/student-overview";
export const metadata: Metadata = { description: "우리 학교 급식과 본인 알레르기 및 알림을 관리합니다." };
export default async function StudentPage({ searchParams }: { searchParams: Promise<{ settingsSaved?: string | string[] }> }) { const { settingsSaved } = await searchParams; return <MemberShell><StudentOverview settingsSaved={typeof settingsSaved === "string" ? settingsSaved : undefined} /></MemberShell>; }
