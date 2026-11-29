import type { Metadata } from "next";
import { MemberShell } from "@/components/member/member-shell";
import { StudentAllergenSettings } from "@/components/student/student-allergen-settings";
export const metadata: Metadata = { description: "본인 알레르기 여부와 급식 확인 기준을 설정합니다." };
export default function StudentAllergensPage() { return <MemberShell><StudentAllergenSettings /></MemberShell>; }
