import type { Metadata } from "next";
import { MemberShell } from "@/components/member/member-shell";
import { StudentSchoolSettings } from "@/components/student/student-school-settings";

export const metadata: Metadata = { description: "본인 닉네임과 우리 학교 급식의 학교 정보를 수정합니다." };

export default function StudentSchoolPage() {
  return <MemberShell><StudentSchoolSettings /></MemberShell>;
}
