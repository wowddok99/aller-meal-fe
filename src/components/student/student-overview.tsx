"use client";

import { useEffect } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { useAccountAccess } from "@/components/account-access-provider";
import { ApiNotice } from "@/components/api-notice";
import { MemberManagementCard } from "@/components/member/member-management-card";
import { MemberManagementMenu } from "@/components/member/member-management-menu";
import { SuccessToast, useSuccessToast } from "@/components/success-toast";
import { StudentFrame } from "./student-frame";
import { StudentSchoolForm } from "./student-school-form";
import { useStudentProfile } from "./use-student-profile";
import { consumeStudentSaveNotice } from "./student-save-return";

export function StudentOverview({ settingsSaved }: { settingsSaved?: string } = {}) {
  return <StudentFrame title="우리 학교 급식" description="본인의 급식과 알레르기 설정을 관리하세요."><OverviewContent settingsSaved={settingsSaved} /></StudentFrame>;
}

function OverviewContent({ settingsSaved }: { settingsSaved?: string }) {
  const { profile: account } = useAccountAccess();
  const { state, load, commit } = useStudentProfile();
  const { notice, notify } = useSuccessToast();
  // Wait through the destination's initial load: the account boundary may
  // remount this content while restoring identity after the route changes.
  useEffect(() => { if (settingsSaved && state.status !== "loading") { const message = consumeStudentSaveNotice(settingsSaved, account?.email); if (message) notify(message); } }, [settingsSaved, state.status, account?.email, notify]);
  return <>
    {state.status === "loading" ? <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-zinc-500"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />학교 설정을 불러오고 있습니다.</p> : state.status === "error" ?
      <section className="rounded-2xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-[#101419]"><ApiNotice centered title="학교 설정을 불러오지 못했습니다" action={<button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />다시 시도</button>}>현재 학교를 확인한 뒤 이용할 수 있습니다.</ApiNotice></section> : !state.profile.school ?
        <StudentSchoolForm profile={state.profile} onSaved={(profile) => { commit(profile); notify("학교를 저장했습니다."); }} /> :
        <MemberManagementCard
          label="우리 학교 관리"
          name={account?.displayName?.trim() || "내 정보"}
          context={state.profile.school.name}
          menu={<MemberManagementMenu label="우리 학교 관리 메뉴" editHref="/student/settings/school" guarded />}
          links={{
            meals: "/student/meals",
            allergens: "/student/settings/allergens",
            notificationSettings: "/student/settings/notifications",
            notificationHistory: "/student/notifications",
          }}
          mealLabel="우리 학교 급식"
          mealDescription="우리 학교의 급식 메뉴와 알레르기 위험 여부를 확인합니다."
          guarded
        />}
    <SuccessToast notice={notice} />
  </>;
}
