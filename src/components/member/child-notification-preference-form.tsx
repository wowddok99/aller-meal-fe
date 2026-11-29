"use client";

import { LoginLink } from "@/components/auth/login-link";

import { ApiNotice } from "@/components/api-notice";

import { NotificationAllergenRequirement, NotificationPreferenceFields, NotificationPreferencePanel, NotificationPreferenceFooter } from "./notification-preference-panel";
import { createChildSaveNotice } from "./allergen-save-notice";

import { PageHeading } from "@/components/page-heading";

import {
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { GuardedLink as Link } from "./guarded-link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChildNotificationPreference,
  ChildAllergenStatus,
  ChildProfile,
  getChild,
  getChildAllergens,
  getChildNotificationPreference,
  getSchool,
  MemberApiError,
  updateChildNotificationPreference,
} from "@/lib/member-api";
import { useMutationRecovery } from "./mutation-recovery";
import { useUnsavedChangesGuard } from "./edit-navigation-guard";

const DEFAULT_TIMEZONE = "Asia/Seoul";
const DEFAULT_TIME = "08:30";
const ALLERGEN_SETUP_REQUIRED = "CHILD_ALLERGEN_SETUP_REQUIRED";
const notificationTimePattern = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/;

type FormValue = { emailEnabled: boolean; notificationTime: string; timezone: string };

function normalizeTime(value: string) { return (value.length === 5 ? `${value}:00` : value).replace(/\.0+$/, ""); }

function errorMessage(error: MemberApiError) {
  if (error.code === ALLERGEN_SETUP_REQUIRED) return "먼저 자녀의 알레르기 기준을 설정해 주세요.";
  if (error.status === 401) return "로그인이 필요합니다.";
  if (error.status === 403) return "이메일 인증 또는 접근 권한을 확인해 주세요.";
  if (error.status === 404) return "자녀 정보를 찾을 수 없습니다.";
  if (error.status === 409) return "현재 상태에서는 알림 설정을 변경할 수 없습니다.";
  if (error.status === 422) return "알림 시간과 시간대 설정을 확인해 주세요.";
  if (error.status === 429) return "요청이 많습니다. 잠시 후 다시 시도해 주세요.";
  return error.message;
}

export function ChildNotificationPreferenceForm({ childId }: { childId: string }) {
  const router = useRouter();
  const recovery = useMutationRecovery(childId);
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [schoolName, setSchoolName] = useState("");
  const [preference, setPreference] = useState<ChildNotificationPreference | null>(null);
  const [allergenStatus, setAllergenStatus] = useState<ChildAllergenStatus | null>(null);
  const [form, setForm] = useState<FormValue>({ emailEnabled: false, notificationTime: DEFAULT_TIME, timezone: DEFAULT_TIMEZONE });
  const [saved, setSaved] = useState<FormValue>({ emailEnabled: false, notificationTime: DEFAULT_TIME, timezone: DEFAULT_TIMEZONE });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<MemberApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const generationRef = useRef(0);
  const savingRef = useRef(false);

  const load = useCallback(async () => {
    const generation = ++generationRef.current;
    savingRef.current = false;
    setSaving(false); setChild(null); setSaveError(""); setAllergenStatus(null);
    setLoading(true);
    setLoadError(null);
    try {
      const profile = await getChild(childId);
      const [school, result, allergens] = await Promise.all([
        getSchool(profile.schoolId).catch(() => null),
        getChildNotificationPreference(childId).catch((reason: unknown) => {
          if (reason instanceof MemberApiError && reason.status === 404) return null;
          throw reason;
        }),
        getChildAllergens(childId).catch(() => null),
      ]);
      if (generation !== generationRef.current) return;
      const next = result ? { emailEnabled: result.emailEnabled, notificationTime: normalizeTime(result.notificationTime), timezone: result.timezone } : { emailEnabled: false, notificationTime: DEFAULT_TIME, timezone: DEFAULT_TIMEZONE };
      setChild(profile); setSchoolName(school?.name ?? ""); setPreference(result); setForm(next); setSaved(next);
      setAllergenStatus(allergens?.childId === childId ? allergens.status ?? null : null);
    } catch (reason) {
      if (generation !== generationRef.current) return;
      setLoadError(
        reason instanceof MemberApiError
          ? reason
          : new MemberApiError(0, "알림 설정을 불러오지 못했습니다."),
      );
    } finally {
      if (generation === generationRef.current) setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    void load();
    return () => { generationRef.current += 1; };
  }, [load]);

  const dirty = useMemo(
    () => Boolean(!loading && child?.id === childId && (form.emailEnabled !== saved.emailEnabled || normalizeTime(form.notificationTime) !== normalizeTime(saved.notificationTime) || form.timezone !== saved.timezone)),
    [form, saved, loading, child, childId],
  );

  const navigation = useUnsavedChangesGuard({ dirty: dirty || recovery.unknown, busy: saving });
  const requiresAllergenSetup = allergenStatus === "UNSET" || allergenStatus === null;
  const cannotEnable = !saved.emailEnabled && requiresAllergenSetup;

  function updateForm(next: Partial<FormValue>) {
    if (savingRef.current || recovery.isBlocked() || (next.emailEnabled && cannotEnable)) return;
    setForm((current) => {
      const updated = { ...current, ...next };
      if (next.emailEnabled === false && !notificationTimePattern.test(updated.notificationTime)) {
        updated.notificationTime = saved.notificationTime;
      }
      return updated;
    });
    setSaveError("");
  }

  async function save() {
    if (savingRef.current || recovery.isBlocked() || !dirty || child?.id !== childId || (form.emailEnabled && cannotEnable)) return;
    if (!notificationTimePattern.test(form.notificationTime)) {
      setSaveError("알림 시간을 올바르게 입력해 주세요.");
      return;
    }
    savingRef.current = true;
    const generation = generationRef.current;
    setSaving(true);
    if (!recovery.isBlocked()) setSaveError("");
    let completed = false;
    try {
      const result = await updateChildNotificationPreference(childId, {
        ...form,
        notificationTime: normalizeTime(form.notificationTime),
      }, { mutationErrorDisplay: "local" });
      if (generation !== generationRef.current) return;
      const next = {
        emailEnabled: result.emailEnabled,
        notificationTime: normalizeTime(result.notificationTime),
        timezone: result.timezone,
      };
      setPreference(result);
      setForm(next);
      setSaved(next);
      navigation.runTerminalExit(() => {
        const settingsSaved = createChildSaveNotice("notification", childId);
        router.push(`/children?${new URLSearchParams({ childId, settingsSaved })}`);
      });
      completed = true;
    } catch (reason) {
      if (generation !== generationRef.current) return;
      if (reason instanceof MemberApiError && reason.code === ALLERGEN_SETUP_REQUIRED) {
        setAllergenStatus("UNSET");
        setSaved((current) => ({ ...current, emailEnabled: false }));
        setForm((current) => ({ ...current, emailEnabled: false }));
      }
      if (reason instanceof MemberApiError && reason.code === "MUTATION_RESULT_UNKNOWN") {
        recovery.markUnknown();
        setSaveError("저장 결과를 확인하지 못했습니다. 자녀 목록으로 돌아가 설정을 확인해 주세요.");
      } else setSaveError(
        reason instanceof MemberApiError
          ? errorMessage(reason)
          : "알림 설정을 저장하지 못했습니다.",
      );
    } finally {
      if (generation === generationRef.current && !completed) { savingRef.current = false; setSaving(false); }
    }
  }


  function requestLeave() {
    navigation.requestLeave(() => router.push(`/children?${new URLSearchParams({ childId })}`));
  }

  const heading = <PageHeading title="알림 설정" description="급식 알림을 받을 시간과 사용 여부를 설정하세요." parents={[{ label: "자녀 관리", href: "/children" }]} />;
  if (loading || (child && child.id !== childId)) {
    return (
      <div className="mx-auto w-full max-w-[1220px] px-5 pb-12 pt-5">{heading}<div role="status" className="flex min-h-80 items-center justify-center text-sm font-bold text-zinc-500">
        <LoaderCircle aria-hidden="true" className="mr-2 h-5 w-5 animate-spin" /> 알림 설정을 불러오고 있습니다.
      </div></div>
    );
  }

  if (loadError) {
    const loginRequired = loadError.status === 401;
    return (
      <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">{heading}
        <section className="rounded-2xl border border-zinc-200 bg-white px-5 py-8 sm:py-10 dark:border-zinc-800 dark:bg-[#101419]"><ApiNotice centered title={loadError.status === 404 ? "자녀 정보를 찾을 수 없습니다" : loadError.status === 403 ? "알림 설정에 접근할 수 없습니다" : loginRequired ? "로그인이 필요합니다" : "알림 설정을 불러오지 못했습니다"} action={loginRequired ? (
            <LoginLink className="inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 font-bold text-white">로그인</LoginLink>
          ) : loadError.status === 403 ? (
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/children" className="inline-flex h-11 items-center rounded-[10px] border border-zinc-300 px-5 font-bold dark:border-zinc-700">자녀 관리로 돌아가기</Link>
              <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도</button>
            </div>
          ) : (
            <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도</button>
          )}>{loadError.status === 0 ? "잠시 후 다시 시도해 주세요." : errorMessage(loadError)}</ApiNotice></section>
      </div>
    );
  }

  if (!child) return null;

  return (
    <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">
      {heading}

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 md:p-6 dark:border-zinc-800 dark:bg-[#101419]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="min-w-0 break-keep text-2xl font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]">{child.name}</h2>
            <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-bold text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">{child.grade}학년 {child.classNumber}반</span>
          </div>
          {schoolName && <p className="mt-1.5 text-sm font-medium text-zinc-500 dark:text-zinc-400">{schoolName}</p>}
        </div>
      </section>

      <NotificationPreferencePanel historyHref={`/children/${childId}/notifications`}>
        <NotificationPreferenceFields
          value={form}
          onChange={updateForm}
          disabled={saving || recovery.unknown}
          emailSwitchDisabled={cannotEnable && !form.emailEnabled}
          requirement={requiresAllergenSetup && (
            <NotificationAllergenRequirement href={`/children/${childId}/allergens`} status={allergenStatus} keepEnabled={saved.emailEnabled} />
          )}
        />
        <NotificationPreferenceFooter
          dirty={dirty}
          updatedAt={preference?.updatedAt}
          saveError={saveError ? <ApiNotice title={saveError} /> : undefined}
          actions={{ cancel: { onClick: requestLeave }, onSave: () => void save(), saving, saveDisabled: recovery.unknown || !dirty || (form.emailEnabled && cannotEnable) }}
        />
      </NotificationPreferencePanel>
    </div>
  );
}
