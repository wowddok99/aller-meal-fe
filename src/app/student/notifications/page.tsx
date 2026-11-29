import type { Metadata } from "next";
import { MemberShell } from "@/components/member/member-shell";
import { StudentNotificationHistory } from "@/components/student/student-notification-history";
export const metadata: Metadata = { description: "본인 급식 이메일의 발송 상태와 이력을 확인합니다." };
export default function StudentNotificationHistoryPage() { return <MemberShell><StudentNotificationHistory /></MemberShell>; }
