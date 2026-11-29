"use client";

import { LoaderCircle, RefreshCw } from "lucide-react";
import { ApiNotice } from "@/components/api-notice";
import { useStudentSaveReturn } from "./student-save-return";
import { StudentFrame } from "./student-frame";
import { StudentDetailForm } from "./student-detail-form";
import { updateStudentDisplayName, type StudentProfile } from "@/lib/student-api";
import { useAccountAccess } from "@/components/account-access-provider";
import { useStudentProfile } from "./use-student-profile";

export function StudentSchoolSettings() {
  const returnAfterSave = useStudentSaveReturn();
  return <StudentFrame title="수정" description="본인 기본 정보를 확인하고 수정하세요." parents={[{ label: "본인 관리", href: "/student" }]}><SchoolSettingsContent onSaved={() => returnAfterSave("기본 정보를 저장했습니다.")} /></StudentFrame>;
}

function SchoolSettingsContent({ onSaved }: { onSaved: () => void }) {
  const { state, load, commit } = useStudentProfile();
  const { reloadAccount } = useAccountAccess();
  function acknowledge(profile: StudentProfile) {
    commit(profile); onSaved();
    // Re-read shared identity only after the whole edit is acknowledged. An
    // intermediate refresh would unmount the editor between the two writes.
    reloadAccount();
  }
  return <>
    {state.status === "ready" ? <StudentDetailForm profile={state.profile} saveDisplayName={(name) => updateStudentDisplayName(name, { mutationErrorDisplay: "local" })} onSaved={acknowledge} /> :
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 md:p-8 dark:border-zinc-800 dark:bg-[#101419]">
        {state.status === "loading" ? <p role="status" className="flex items-center justify-center gap-2 text-sm text-zinc-500"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />학교 설정을 불러오고 있습니다.</p> :
          <ApiNotice centered title="학교 설정을 불러오지 못했습니다" action={<button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />다시 시도</button>}>현재 학교를 확인한 뒤 변경할 수 있습니다.</ApiNotice>}
      </section>}
  </>;
}
