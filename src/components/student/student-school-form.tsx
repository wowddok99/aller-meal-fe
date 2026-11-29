"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { ApiNotice } from "@/components/api-notice";
import { useUnsavedChangesGuard } from "@/components/member/edit-navigation-guard";
import { SchoolSearchField, SchoolSearchResults } from "@/components/member/school-selection";
import { useMutationRecovery } from "@/components/member/mutation-recovery";
import { searchSchools, type School } from "@/lib/member-api";
import { getStudentProfile, saveStudentSchool, StudentApiError, type StudentProfile } from "@/lib/student-api";

export function StudentSchoolForm({ profile, onSaved, showHeading = true }: { showHeading?: boolean; profile: StudentProfile; onSaved: (profile: StudentProfile) => void }) {
  const [keyword, setKeyword] = useState("");
  const [schools, setSchools] = useState<School[]>([]);
  const [selected, setSelected] = useState<School | null>(null);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [confirmed, setConfirmed] = useState<StudentProfile | null>(null);
  const mounted = useRef(false);
  const sequence = useRef(0);
  const savingRef = useRef(false);
  const searchingRef = useRef(false);
  const checkingRef = useRef(false);
  const recovery = useMutationRecovery("student-school");
  const dirty = Boolean(selected && selected.id !== profile.school?.id);
  const navigation = useUnsavedChangesGuard({ dirty: dirty || recovery.unknown, busy: saving });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; sequence.current += 1; }; }, []);

  async function search(event: FormEvent | React.MouseEvent) {
    event.preventDefault();
    if (savingRef.current || searchingRef.current || recovery.isBlocked()) return;
    if (!keyword.trim()) { setSearchError("검색할 학교명을 입력해 주세요."); return; }
    const current = ++sequence.current;
    searchingRef.current = true; setSearching(true); setSearchError(""); setSearched(false); setSchools([]); setSelected(null);
    try {
      const result = await searchSchools(keyword.trim());
      if (mounted.current && current === sequence.current) { setSchools(result.schools); setSearched(true); }
    } catch {
      if (mounted.current && current === sequence.current) setSearchError("학교를 검색하지 못했습니다. 학교명을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      if (mounted.current && current === sequence.current) { searchingRef.current = false; setSearching(false); }
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (savingRef.current || recovery.isBlocked()) return;
    if (!selected) { setSaveError("학교를 검색하고 선택해 주세요."); return; }
    if (!dirty) return;
    savingRef.current = true; sequence.current += 1; searchingRef.current = false;
    setSaving(true); setSearching(false); setSaveError("");
    try {
      const saved = await saveStudentSchool({ schoolId: selected.id }, { mutationErrorDisplay: "local" });
      if (!mounted.current) return;
      setSelected(null); setKeyword(""); setSchools([]); setSearched(false);
      onSaved(saved);
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof StudentApiError && error.code === "MUTATION_RESULT_UNKNOWN") {
        recovery.markUnknown();
        setSaveError("학교 설정 요청의 처리 여부를 확인하지 못했습니다. 현재 학교를 다시 확인해 주세요.");
      } else setSaveError(error instanceof StudentApiError ? error.message : "학교 설정 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      if (mounted.current) { savingRef.current = false; setSaving(false); }
    }
  }

  async function checkCurrent() {
    if (checkingRef.current || savingRef.current) return;
    checkingRef.current = true; setChecking(true);
    try {
      const current = await getStudentProfile();
      if (mounted.current) setConfirmed(current);
    } catch {
      if (mounted.current) setSaveError("처리 여부와 현재 학교를 확인하지 못했습니다. 잠시 후 다시 확인해 주세요.");
    } finally { if (mounted.current) { checkingRef.current = false; setChecking(false); } }
  }

  function openCurrentMeals() {
    const destination = window.location.pathname === "/student/meals" ? `${window.location.pathname}${window.location.search}${window.location.hash}` : "/student/meals";
    // A same-path client link may keep this unresolved editor mounted. Explicitly
    // leaving reloads server state without treating a GET as proof of this write.
    navigation.requestLeave(() => navigation.runTerminalExit(() => window.location.assign(destination)));
  }

  const currentSchool = confirmed ? confirmed.school : profile.school;
  return <form onSubmit={save} className="rounded-2xl border border-zinc-200 bg-white p-5 md:p-7 dark:border-zinc-800 dark:bg-[#101419]">
    {showHeading && <><h2 className="text-lg font-extrabold">{profile.school ? "학교 변경" : "학교 선택"}</h2>
    <p className="mt-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">{profile.school ? "현재 학교를 확인하고 새 학교를 선택해 주세요." : "학교만 선택하면 바로 급식 메뉴를 확인할 수 있습니다."}</p></>}
    {currentSchool && <div className={showHeading ? "mt-4" : undefined}><p className="text-xs font-bold text-zinc-500">현재 학교</p><p className="mt-1 break-words font-bold">{currentSchool.name}</p><p className="mt-1 break-words text-sm text-zinc-500">{currentSchool.region} · {currentSchool.address}</p></div>}
    {confirmed && !confirmed.school && <p role="status" className="mt-4 text-sm text-zinc-600 dark:text-zinc-300">현재 학교가 설정되지 않았습니다.</p>}
    <div className={`space-y-4 ${showHeading || currentSchool || confirmed ? "mt-5" : ""}`}>
      <SchoolSearchField
        value={keyword}
        maxLength={100}
        disabled={saving || recovery.unknown}
        searching={searching}
        onSearch={search}
        onChange={(value) => { sequence.current += 1; searchingRef.current = false; setSearching(false); setKeyword(value); setSelected(null); setSchools([]); setSearched(false); setSearchError(""); }}
      />
      <SchoolSearchResults
        schools={schools}
        selection={{ radioName: "student-school" }}
        selectedId={selected?.id}
        searching={searching}
        searched={searched}
        error={searchError}
        disabled={saving || recovery.unknown}
        onSelect={(school) => { setSelected(school); setSaveError(""); }}
      />
    </div>
    {saveError && <div className="mt-4"><ApiNotice title={saveError} action={recovery.unknown ? <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={checkCurrent} disabled={checking} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:opacity-50 dark:border-zinc-700">{checking ? <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />}다시 확인</button><button type="button" onClick={openCurrentMeals} className="rounded text-sm font-semibold text-mint-700 underline focus-visible:ring-2 focus-visible:ring-mint-500 dark:text-mint-300">급식에서 현재 학교 확인</button></div> : undefined} /></div>}
    {selected && <div className="mt-5 flex justify-end border-t border-zinc-200 pt-5 dark:border-zinc-800"><button type="submit" disabled={saving || recovery.unknown || !dirty} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-mint-500 px-5 text-sm font-extrabold text-white hover:bg-mint-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">{saving && <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />}{saving ? "저장 중" : "학교 저장"}</button></div>}
  </form>;
}
