"use client";

import { Fragment, useMemo, type ReactNode } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { StudentIdentity } from "./student-identity";
import { StudentFrame } from "./student-frame";
import { useStudentProfile } from "./use-student-profile";
import { ApiNotice } from "@/components/api-notice";
import { GuardedLink } from "@/components/member/guarded-link";
import { useStudentSaveReturn } from "./student-save-return";
import { getStudentProfile, StudentApiError, type StudentProfile } from "@/lib/student-api";

export type StudentSchoolContext = { school: NonNullable<StudentProfile["school"]>; version: number };
export type StudentEditorProps = { context: StudentSchoolContext; onSaved: (message: string) => void; onReload: () => void };

/** Settings DTOs carry no school identity; verify the surrounding profile before accepting them. */
export async function confirmStudentContext(context: StudentSchoolContext) {
  const current = await getStudentProfile();
  if (current.school?.id !== context.school.id || current.version !== context.version) throw new StudentApiError(0, "학교나 알레르기 설정이 변경되었습니다. 현재 설정을 다시 불러와 주세요.", "STUDENT_CONTEXT_CHANGED");
}

export function StudentSettingsFrame({ title, description, children }: { title: string; description: string; children: (props: StudentEditorProps) => ReactNode }) {
  return <StudentFrame title={title} description={description} parents={[{ label: "본인 관리", href: "/student" }]}><SettingsContent>{children}</SettingsContent></StudentFrame>;
}

function SettingsContent({ children }: { children: (props: StudentEditorProps) => ReactNode }) {
  const { state, load } = useStudentProfile();
  const returnAfterSave = useStudentSaveReturn();
  const context = useMemo(() => state.status === "ready" && state.profile.school && state.profile.version !== null ? { school: state.profile.school, version: state.profile.version } : null, [state]);
  const panel = "rounded-2xl border border-zinc-200 bg-white p-5 md:p-7 dark:border-zinc-800 dark:bg-[#101419]";
  return <>
    {state.status === "loading" ? <section className={panel}><p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-500"><LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />현재 학교를 확인하고 있습니다.</p></section> : state.status === "error" ?
      <section className={panel}><ApiNotice centered title="학교 설정을 불러오지 못했습니다" action={<button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />다시 시도</button>}>현재 학교를 확인한 뒤 설정할 수 있습니다.</ApiNotice></section> : !state.profile.school ?
        <section className={panel}><ApiNotice centered title="학교를 먼저 선택해 주세요" action={<GuardedLink href="/student/settings/school" className="text-sm font-bold text-mint-700 underline dark:text-mint-300">학교 선택</GuardedLink>}>학교를 선택하면 급식과 선택 설정을 이용할 수 있습니다.</ApiNotice></section> : state.profile.version !== null && <>
          <section className={panel}><StudentIdentity schoolName={state.profile.school.name} /></section>
          {context && <Fragment key={`${context.school.id}:${context.version}`}>{children({ context, onSaved: returnAfterSave, onReload: () => void load() })}</Fragment>}
        </>}
  </>;
}
