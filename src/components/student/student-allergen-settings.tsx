"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { getAllergens, type Allergen } from "@/lib/member-api";
import { getStudentAllergens, replaceStudentAllergens, StudentApiError, type StudentAllergens } from "@/lib/student-api";
import { ApiNotice } from "@/components/api-notice";
import { useUnsavedChangesGuard } from "@/components/member/edit-navigation-guard";
import { useMutationRecovery } from "@/components/member/mutation-recovery";
import { AllergenNoneOption, AllergenOptions, AllergenSelectionHeading, AllergenSelectionSummary, AllergenUnsetNotice } from "@/components/member/allergen-selection";
import { MemberSettingsActions } from "@/components/member/member-settings-actions";
import { StudentSettingsFrame, confirmStudentContext, type StudentEditorProps } from "./student-settings-frame";
import { getStudentAllergenInput, sameStudentAllergens, toggleStudentAllergen, type StudentAllergenDraft } from "./student-allergen-state";

export function StudentAllergenSettings() {
  return <StudentSettingsFrame title="본인 알레르기 설정" description="알레르기가 있는 성분을 선택하거나 알레르기 없음을 명시적으로 선택해 주세요.">{(props) => <StudentAllergenEditor {...props} />}</StudentSettingsFrame>;
}

export function StudentAllergenEditor({ context, onSaved, onReload }: StudentEditorProps) {
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [saved, setSaved] = useState<StudentAllergens | null>(null);
  const [draft, setDraft] = useState<StudentAllergenDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [confirmed, setConfirmed] = useState<StudentAllergens | null>(null);
  const generation = useRef(0);
  const savingRef = useRef(false);
  const checkingRef = useRef(false);
  const recovery = useMutationRecovery(`student-allergens:${context.school.id}:${context.version}`);
  const dirty = Boolean(saved && draft && !sameStudentAllergens(saved, draft));
  const navigation = useUnsavedChangesGuard({ dirty: dirty || recovery.unknown, busy: saving });
  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true); setLoadError(null); setSaved(null); setDraft(null);
    try {
      const [catalog, settings] = await Promise.all([getAllergens(), getStudentAllergens()]);
      if (catalog.length === 0 || !settings.allergenCodes.every((code) => catalog.some((allergen) => allergen.code === code))) throw new StudentApiError(0, "성분 목록과 기존 설정을 확인하지 못했습니다. 설정을 바꾸지 않고 다시 불러와 주세요.", "ALLERGEN_CATALOG_UNAVAILABLE");
      await confirmStudentContext(context);
      if (current !== generation.current) return;
      setAllergens([...catalog].sort((a, b) => a.code - b.code)); setSaved(settings); setDraft({ status: settings.status, allergenCodes: [...settings.allergenCodes] });
    } catch (error) { if (current === generation.current) setLoadError(error); }
    finally { if (current === generation.current) setLoading(false); }
  }, [context]);
  useEffect(() => { void load(); return () => { generation.current += 1; }; }, [load]);

  function edit(next: StudentAllergenDraft) {
    if (savingRef.current || recovery.isBlocked()) return;
    setDraft(next); setSaveError("");
  }
  async function save() {
    const input = draft && getStudentAllergenInput(draft, allergens.map((allergen) => allergen.code));
    if (savingRef.current || recovery.isBlocked() || !dirty || !input) return;
    const current = generation.current; savingRef.current = true; setSaving(true); setSaveError("");
    try {
      await confirmStudentContext(context);
      if (current !== generation.current) return;
      const result = await replaceStudentAllergens(input, { mutationErrorDisplay: "local" });
      if (current !== generation.current) return;
      setSaved(result); setDraft({ status: result.status, allergenCodes: [...result.allergenCodes] }); onSaved("알레르기 설정을 저장했습니다.");
    } catch (error) {
      if (current !== generation.current) return;
      if (error instanceof StudentApiError && error.code === "MUTATION_RESULT_UNKNOWN") { recovery.markUnknown(); setSaveError("알레르기 설정 요청의 처리 여부를 확인하지 못했습니다. 현재 설정을 다시 확인해 주세요."); }
      else setSaveError(error instanceof StudentApiError ? error.message : "알레르기 설정 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally { if (current === generation.current) { savingRef.current = false; setSaving(false); } }
  }
  async function checkCurrent() {
    if (checkingRef.current || savingRef.current) return;
    const current = generation.current; checkingRef.current = true; setChecking(true);
    try { const result = await getStudentAllergens(); if (current === generation.current) setConfirmed(result); }
    catch { if (current === generation.current) setSaveError("처리 여부와 현재 알레르기 설정을 확인하지 못했습니다. 잠시 후 다시 확인해 주세요."); }
    finally { if (current === generation.current) { checkingRef.current = false; setChecking(false); } }
  }
  const disabled = saving || recovery.unknown;
  return <section className="rounded-2xl border border-zinc-200 bg-white p-5 md:p-7 dark:border-zinc-800 dark:bg-[#101419]">
    <AllergenSelectionHeading />
    {loading ? <p role="status" className="mt-6 flex items-center gap-2 text-sm text-zinc-500"><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />알레르기 설정을 불러오고 있습니다.</p> : loadError ?
      <div className="py-8"><ApiNotice centered title="알레르기 설정을 불러오지 못했습니다" action={<button type="button" onClick={() => void (loadError instanceof StudentApiError && loadError.code === "STUDENT_CONTEXT_CHANGED" ? onReload() : load())} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />다시 시도</button>}>{loadError instanceof StudentApiError ? loadError.message : "기존 설정을 확인하지 못했습니다. 다시 시도해 주세요."}</ApiNotice></div> : draft && <>
        {saved?.status === "UNSET" && <AllergenUnsetNotice />}
        <AllergenNoneOption checked={draft.status === "NONE"} disabled={disabled} onToggle={() => edit(draft.status === "NONE" ? { status: "SET", allergenCodes: [] } : { status: "NONE", allergenCodes: [] })} />
        <AllergenOptions allergens={allergens} selectedCodes={draft.allergenCodes} disabled={disabled} onToggle={(code) => edit(toggleStudentAllergen(draft, code))} />
        <AllergenSelectionSummary allergens={allergens} selectedCodes={draft.allergenCodes} confirmedNone={draft.status === "NONE"} disabled={disabled} onClear={() => edit({ status: "SET", allergenCodes: [] })} />
        {draft.status === "SET" && draft.allergenCodes.length === 0 && <p className="mt-3 text-sm text-amber-800 dark:text-amber-300">성분을 선택하거나 ‘알레르기 없음’을 선택해 주세요.</p>}
        {saveError && <div className="mt-4"><ApiNotice title={saveError} action={recovery.unknown ? <button type="button" onClick={() => void checkCurrent()} disabled={checking} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-zinc-700">{checking ? <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />}다시 확인</button> : <button type="button" onClick={() => navigation.requestLeave(onReload)} className="text-sm font-semibold text-mint-700 underline dark:text-mint-300">현재 설정 다시 불러오기</button>} /></div>}
        {confirmed && <p role="status" className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">현재 설정: {confirmed.status === "UNSET" ? "미설정" : confirmed.status === "NONE" ? "알레르기 없음" : confirmed.allergenCodes.map((code) => `${code}번 성분`).join(", ")}</p>}
        <MemberSettingsActions
          cancel={{ href: "/student" }}
          onSave={() => void save()}
          saving={saving}
          saveDisabled={disabled || !dirty || !getStudentAllergenInput(draft, allergens.map((allergen) => allergen.code))}
        />
      </>}
  </section>;
}
