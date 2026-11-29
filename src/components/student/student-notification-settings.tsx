"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { NotificationAllergenRequirement, NotificationPreferenceFields, NotificationPreferencePanel, NotificationPreferenceFooter } from "@/components/member/notification-preference-panel";
import { ApiNotice } from "@/components/api-notice";
import { useUnsavedChangesGuard } from "@/components/member/edit-navigation-guard";
import { useMutationRecovery } from "@/components/member/mutation-recovery";
import { getStudentAllergens, getStudentNotificationPreference, updateStudentNotificationPreference, StudentApiError, type StudentAllergens, type StudentNotificationPreference } from "@/lib/student-api";
import { StudentSettingsFrame, confirmStudentContext, type StudentEditorProps } from "./student-settings-frame";

type Draft = Pick<StudentNotificationPreference, "emailEnabled" | "notificationTime" | "timezone">;
export function toStudentNotificationInput(draft: Draft): Draft | undefined {
  if (!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(draft.notificationTime) || draft.timezone !== "Asia/Seoul") return undefined;
  return { emailEnabled: draft.emailEnabled, notificationTime: draft.notificationTime.length === 5 ? `${draft.notificationTime}:00` : draft.notificationTime, timezone: "Asia/Seoul" };
}

export function StudentNotificationSettings() {
  return <StudentSettingsFrame title="이메일 알림 설정" description="인증된 본인 계정 이메일로 급식과 알레르기 확인 상태를 받을 수 있습니다.">{(props) => <StudentNotificationEditor {...props} />}</StudentSettingsFrame>;
}

export function StudentNotificationEditor({ context, onSaved, onReload }: StudentEditorProps) {
  const [saved, setSaved] = useState<StudentNotificationPreference | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [allergenStatus, setAllergenStatus] = useState<StudentAllergens["status"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [confirmed, setConfirmed] = useState<StudentNotificationPreference | null>(null);
  const generation = useRef(0);
  const savingRef = useRef(false);
  const checkingRef = useRef(false);
  const recovery = useMutationRecovery(`student-notifications:${context.school.id}:${context.version}`);
  const normalized = draft && toStudentNotificationInput(draft);
  const dirty = Boolean(saved && draft && (saved.emailEnabled !== draft.emailEnabled || saved.notificationTime !== (normalized?.notificationTime ?? draft.notificationTime) || saved.timezone !== draft.timezone));
  const navigation = useUnsavedChangesGuard({ dirty: dirty || recovery.unknown, busy: saving });
  const cannotEnable = saved !== null && !saved.emailEnabled && (allergenStatus === "UNSET" || allergenStatus === null);
  const load = useCallback(async () => {
    const current = ++generation.current;
    setLoading(true); setLoadError(null); setSaved(null); setDraft(null);
    try {
      const [preference, allergens] = await Promise.all([getStudentNotificationPreference(), getStudentAllergens().catch(() => null)]);
      await confirmStudentContext(context);
      if (current !== generation.current) return;
      setSaved(preference); setDraft({ emailEnabled: preference.emailEnabled, notificationTime: preference.notificationTime, timezone: preference.timezone }); setAllergenStatus(allergens?.status ?? null);
    } catch (error) { if (current === generation.current) setLoadError(error); }
    finally { if (current === generation.current) setLoading(false); }
  }, [context]);
  useEffect(() => { void load(); return () => { generation.current += 1; }; }, [load]);
  function edit(next: Draft) {
    if (savingRef.current || recovery.isBlocked() || (next.emailEnabled && cannotEnable)) return;
    const restored = !next.emailEnabled && !toStudentNotificationInput(next) && saved ? { ...next, notificationTime: saved.notificationTime } : next;
    setDraft(restored); setSaveError("");
  }
  async function save() {
    if (savingRef.current || recovery.isBlocked() || !dirty || !normalized || (normalized.emailEnabled && cannotEnable)) return;
    const current = generation.current; savingRef.current = true; setSaving(true); setSaveError("");
    try {
      await confirmStudentContext(context); if (current !== generation.current) return;
      const result = await updateStudentNotificationPreference(normalized, { mutationErrorDisplay: "local" });
      if (current !== generation.current) return;
      setSaved(result); setDraft({ emailEnabled: result.emailEnabled, notificationTime: result.notificationTime, timezone: result.timezone }); onSaved("이메일 알림 설정을 저장했습니다.");
    } catch (error) {
      if (current !== generation.current) return;
      if (error instanceof StudentApiError && error.code === "STUDENT_ALLERGEN_SETUP_REQUIRED") {
        setAllergenStatus("UNSET");
        setSaved((value) => value && { ...value, emailEnabled: false });
        setDraft((value) => value && { ...value, emailEnabled: false });
      }
      if (error instanceof StudentApiError && error.code === "MUTATION_RESULT_UNKNOWN") { recovery.markUnknown(); setSaveError("알림 설정 요청의 처리 여부를 확인하지 못했습니다. 현재 설정을 다시 확인해 주세요."); }
      else setSaveError(error instanceof StudentApiError ? error.message : "알림 설정 요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally { if (current === generation.current) { savingRef.current = false; setSaving(false); } }
  }
  async function checkCurrent() {
    if (checkingRef.current || savingRef.current) return;
    const current = generation.current; checkingRef.current = true; setChecking(true);
    try { const result = await getStudentNotificationPreference(); if (current === generation.current) setConfirmed(result); }
    catch { if (current === generation.current) setSaveError("처리 여부와 현재 알림 설정을 확인하지 못했습니다. 잠시 후 다시 확인해 주세요."); }
    finally { if (current === generation.current) { checkingRef.current = false; setChecking(false); } }
  }
  const disabled = saving || recovery.unknown;
  return <NotificationPreferencePanel historyHref="/student/notifications">
    {loading ? <p role="status" className="mt-6 flex items-center gap-2 text-sm text-zinc-500"><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />알림 설정을 불러오고 있습니다.</p> : loadError ?
      <div className="py-8"><ApiNotice centered title="알림 설정을 불러오지 못했습니다" action={<button type="button" onClick={() => void (loadError instanceof StudentApiError && loadError.code === "STUDENT_CONTEXT_CHANGED" ? onReload() : load())} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />다시 시도</button>}>{loadError instanceof StudentApiError ? loadError.message : "현재 설정을 확인하지 못했습니다. 다시 시도해 주세요."}</ApiNotice></div> : draft && <>
        <NotificationPreferenceFields
          value={draft}
          onChange={(changes) => edit({ ...draft, ...changes })}
          disabled={disabled}
          emailSwitchDisabled={cannotEnable && !draft.emailEnabled}
          timeInvalid={!normalized}
          requirement={(allergenStatus === "UNSET" || allergenStatus === null) && (
            <NotificationAllergenRequirement href="/student/settings/allergens" status={allergenStatus} keepEnabled={saved?.emailEnabled} />
          )}
        />
        <NotificationPreferenceFooter
          dirty={dirty}
          updatedAt={saved?.updatedAt}
          saveError={saveError ? <ApiNotice title={saveError} action={recovery.unknown ? <button type="button" onClick={() => void checkCurrent()} disabled={checking} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-zinc-700">{checking ? <LoaderCircle aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />}다시 확인</button> : <button type="button" onClick={() => navigation.requestLeave(onReload)} className="text-sm font-semibold text-mint-700 underline dark:text-mint-300">현재 설정 다시 불러오기</button>} /> : undefined}
          actions={{ cancel: { href: "/student" }, onSave: () => void save(), saving, saveDisabled: disabled || !dirty || !normalized || Boolean(normalized.emailEnabled && cannotEnable) }}
        >
          {!normalized && <p className="mt-3 text-sm text-red-600 dark:text-red-400">올바른 알림 발송 시간을 입력해 주세요.</p>}
          {confirmed && <p role="status" className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">현재 알림: {confirmed.emailEnabled ? "켜짐" : "꺼짐"} · {confirmed.notificationTime} · {confirmed.timezone}</p>}
        </NotificationPreferenceFooter>
      </>}
  </NotificationPreferencePanel>;
}
