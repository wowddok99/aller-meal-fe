"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import type { AccountProfileResponse } from "@/generated/api/member/models";
import { getAccountProfile } from "@/generated/api/member";
import { useAccountAccess } from "@/components/account-access-provider";
import { SchoolSearchField, SchoolSearchResults, SelectedSchoolField } from "@/components/member/school-selection";
import { ApiNotice } from "@/components/api-notice";
import { GuardedLink } from "@/components/member/guarded-link";
import { useUnsavedChangesGuard } from "@/components/member/edit-navigation-guard";
import { useMutationRecovery } from "@/components/member/mutation-recovery";
import { searchSchools, type School } from "@/lib/member-api";
import { getStudentProfile, saveStudentSchool, StudentApiError, type StudentProfile } from "@/lib/student-api";
import { ApiClientError } from "@/shared/api/api-client-error";

export function StudentDetailForm({ profile, saveDisplayName, onSaved }: { profile: StudentProfile; saveDisplayName: (displayName: string) => Promise<AccountProfileResponse>; onSaved: (profile: StudentProfile) => void }) {
  const { profile: account } = useAccountAccess();
  const [name, setName] = useState(account?.displayName ?? "");
  const [savedName, setSavedName] = useState(account?.displayName ?? "");
  const [savedProfile, setSavedProfile] = useState(profile);
  const [school, setSchool] = useState(profile.school);
  const [changing, setChanging] = useState(!profile.school);
  const [keyword, setKeyword] = useState("");
  const [schools, setSchools] = useState<School[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [currentSchool, setCurrentSchool] = useState<string | null>(null);
  const [currentName, setCurrentName] = useState<string | null>(null);
  const busy = useRef(false);
  const searchBusy = useRef(false);
  const checkBusy = useRef(false);
  const generation = useRef(0);
  const searchSequence = useRef(0);
  const recovery = useMutationRecovery("student-detail");
  const normalizedName = name.trim();
  const dirty = normalizedName !== savedName || school?.id !== savedProfile.school?.id;
  useUnsavedChangesGuard({ dirty: dirty || recovery.unknown, busy: saving });
  useEffect(() => () => { generation.current += 1; searchSequence.current += 1; }, []);
  async function search(event: FormEvent | React.MouseEvent) {
    event.preventDefault(); if (busy.current || searchBusy.current || recovery.isBlocked()) return;
    if (!keyword.trim()) { setSearchError("검색할 학교명을 입력해 주세요."); return; }
    const seq = ++searchSequence.current; const current = generation.current;
    searchBusy.current = true; setSearching(true); setSearchError(""); setSchools([]); setSearched(false);
    try { const result = await searchSchools(keyword.trim()); if (seq === searchSequence.current && current === generation.current) { setSchools(result.schools); setSearched(true); } }
    catch { if (seq === searchSequence.current && current === generation.current) setSearchError("학교를 검색하지 못했습니다. 다시 시도해 주세요."); }
    finally { if (seq === searchSequence.current && current === generation.current) { searchBusy.current = false; setSearching(false); } }
  }
  async function save(event: FormEvent) {
    event.preventDefault(); if (busy.current || recovery.isBlocked() || !dirty) return;
    const nameChanged = normalizedName !== savedName;
    if (nameChanged && (!normalizedName || Array.from(normalizedName).length > 50 || /[\u0000-\u001f\u007f-\u009f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(normalizedName))) { setError("닉네임을 사용할 수 있는 문자로 1자 이상 50자 이하로 입력해 주세요."); return; }
    if (!school) { setError("학교를 선택해 주세요."); return; }
    const current = generation.current; let nameAcknowledged = false; let confirmedProfile = savedProfile; let phase = nameChanged ? "닉네임" : "학교";
    busy.current = true; setSaving(true); setError(""); searchSequence.current += 1; searchBusy.current = false; setSearching(false);
    try {
      const latest = await getStudentProfile();
      if (current !== generation.current) return;
      if (latest.school?.id !== savedProfile.school?.id || latest.version !== savedProfile.version) throw new StudentApiError(0, "학교 정보가 변경되었습니다. 관리 화면에서 현재 정보를 다시 확인해 주세요.", "STUDENT_CONTEXT_CHANGED");
      if (nameChanged) { const result = await saveDisplayName(normalizedName); if (current !== generation.current) return; setSavedName(result.displayName ?? ""); setName(result.displayName ?? ""); nameAcknowledged = true; }
      if (school.id !== savedProfile.school?.id) { phase = "학교"; confirmedProfile = await saveStudentSchool({ schoolId: school.id }, { mutationErrorDisplay: "local" }); if (current !== generation.current) return; setSavedProfile(confirmedProfile); setSchool(confirmedProfile.school); }
      if (current === generation.current) onSaved(confirmedProfile);
    } catch (reason) {
      if (current !== generation.current) return;
      const partial = nameAcknowledged ? "닉네임은 저장했습니다. " : "";
      if (reason instanceof ApiClientError && reason.code === "MUTATION_RESULT_UNKNOWN") { recovery.markUnknown(); setError(`${partial}${phase} 변경 요청의 처리 여부를 확인하지 못했습니다. 현재 정보를 다시 확인해 주세요.`); }
      else setError(`${partial}${reason instanceof ApiClientError ? reason.message : "변경 요청을 처리하지 못했습니다. 현재 정보를 확인해 주세요."}`);
    } finally { if (current === generation.current) { busy.current = false; setSaving(false); } }
  }
  async function checkCurrent() {
    if (checkBusy.current || busy.current) return; checkBusy.current = true; setChecking(true); const current = generation.current;
    try { const [result, currentAccount] = await Promise.all([getStudentProfile(), getAccountProfile({ cache: "no-store" })]); if (currentAccount.displayName !== null && typeof currentAccount.displayName !== "string") throw new StudentApiError(0, "현재 닉네임 응답을 확인하지 못했습니다.", "INVALID_RESPONSE"); if (current === generation.current) { setCurrentSchool(result.school?.name ?? "미설정"); setCurrentName(currentAccount.displayName ?? "닉네임 미설정"); } }
    catch { if (current === generation.current) setError("현재 학교와 요청 처리 여부를 확인하지 못했습니다. 다시 확인해 주세요."); }
    finally { if (current === generation.current) { checkBusy.current = false; setChecking(false); } }
  }
  const disabled = saving || recovery.unknown;
  return <form onSubmit={save} className="flex flex-col gap-4">
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 md:p-6 dark:border-zinc-800 dark:bg-[#101419]"><h2 className="break-words text-2xl font-extrabold tracking-[-0.02em]">{savedName || "닉네임 미설정"}</h2><p className="mt-1.5 text-sm font-medium text-zinc-500 dark:text-zinc-400">{savedProfile.school?.name ?? "학교를 선택해 주세요."}</p></section>
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 md:p-7 dark:border-zinc-800 dark:bg-[#101419]">
      <h2 className="text-xl font-extrabold tracking-[-0.02em]">기본 정보</h2><p className="mt-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">닉네임과 소속 학교를 수정할 수 있습니다.</p>
      <label className="mt-5 block font-bold">닉네임<input value={name} disabled={disabled} onChange={(event) => setName(event.target.value)} className="mt-2 h-12 w-full rounded-[10px] border border-zinc-300 bg-white px-4 font-semibold outline-none focus:border-mint-500 focus:ring-2 focus:ring-mint-500/20 dark:border-zinc-700 dark:bg-[#0b0f13]" /><span className="mt-2 block text-xs font-medium text-zinc-500">1자 이상 50자 이하로 입력해 주세요.</span></label>
      <div className="mt-6">
        <p className="font-bold">학교</p>
        <SelectedSchoolField name={school?.name ?? "학교 선택"} address={school?.address} expanded={changing} disabled={disabled} onChange={() => setChanging(!changing)} />
      </div>
      {changing && <div className="mt-4 space-y-3">
        <SchoolSearchField
          value={keyword}
          disabled={disabled}
          searching={searching}
          onSearch={search}
          onChange={(value) => { searchSequence.current += 1; searchBusy.current = false; setSearching(false); setKeyword(value); setSchools([]); setSearched(false); setSearchError(""); }}
        />
        <SchoolSearchResults
          schools={schools}
          selection="action"
          searching={searching}
          searched={searched}
          error={searchError}
          disabled={disabled}
          onSelect={(item) => { setSchool(item); setChanging(false); setSchools([]); setSearchSequenceReset(); }}
        />
      </div>}
      {error && <div className="mt-4"><ApiNotice title={error} action={recovery.unknown ? <button type="button" onClick={() => void checkCurrent()} disabled={checking} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold dark:border-zinc-700">{checking ? <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />}다시 확인</button> : undefined} /></div>}{currentSchool && <p role="status" className="mt-3 text-sm text-zinc-500">현재 닉네임: {currentName} · 현재 학교: {currentSchool}</p>}
      <div className="mt-7 flex justify-end border-t border-zinc-200 pt-5 dark:border-zinc-800"><div className="grid w-full grid-cols-2 gap-3 md:flex md:w-auto"><GuardedLink href="/student" aria-disabled={saving} onNavigate={(event) => { if (saving) event.preventDefault(); }} className="inline-flex h-11 items-center justify-center rounded-[10px] border border-zinc-300 px-5 text-sm font-bold focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700">취소</GuardedLink><button type="submit" disabled={disabled || !dirty} className="inline-flex h-11 items-center justify-center gap-2 rounded-[10px] bg-mint-500 px-5 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50">{saving && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />}{saving ? "저장 중" : "저장"}</button></div></div>
    </section>
  </form>;
  function setSearchSequenceReset() { searchSequence.current += 1; setKeyword(""); setSearched(false); }
}
