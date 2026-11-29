import type { Metadata } from "next";
import { MemberShell } from "@/components/member/member-shell";
import { StudentNotificationSettings } from "@/components/student/student-notification-settings";
export const metadata: Metadata = { description: "인증된 본인 이메일의 급식 알림 수신 여부와 시간을 설정합니다." };
export default function StudentNotificationsSettingsPage() { return <MemberShell><StudentNotificationSettings /></MemberShell>; }
