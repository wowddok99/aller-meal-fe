import type { Metadata } from "next";
import { MemberShell } from "@/components/member/member-shell";
import { StudentMeals } from "@/components/student/student-meals";

export const metadata: Metadata = { description: "우리 학교 급식 메뉴와 본인 알레르기 기준의 안내를 확인합니다." };

export default function StudentMealsPage() {
  return <MemberShell><StudentMeals /></MemberShell>;
}
