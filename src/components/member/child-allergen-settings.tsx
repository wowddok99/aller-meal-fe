"use client";

import { LoginLink } from "@/components/auth/login-link";

import { SuccessToast, useSuccessToast } from "@/components/success-toast";

import { ApiNotice } from "@/components/api-notice";
import { PageHeading } from "@/components/page-heading";

import {
  Info,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";
import { GuardedLink as Link } from "./guarded-link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AllergenNoneOption, AllergenOptions, AllergenSelectionHeading, AllergenSelectionSummary, AllergenUnsetNotice } from "./allergen-selection";
import { MemberSettingsActions } from "./member-settings-actions";
import { useMutationRecovery } from "./mutation-recovery";
import { useUnsavedChangesGuard } from "./edit-navigation-guard";
import { createAllergenSaveNotice, consumeChildRegistrationNotice } from "./allergen-save-notice";
import {
  Allergen,
  ChildAllergen,
  ChildProfile,
  School,
  getAllergens,
  getChildAllergens,
  getChild,
  getSchool,
  MemberApiError,
  replaceChildAllergens,
} from "@/lib/member-api";

function errorMessage(error: MemberApiError) {
  if (error.status === 401) return "로그인이 필요합니다.";
  if (error.status === 403) return "이메일 인증 또는 접근 권한을 확인해 주세요.";
  if (error.status === 404) return "자녀 정보를 찾을 수 없습니다.";
  if (error.status === 409) return "현재 상태에서는 요청을 처리할 수 없습니다.";
  if (error.status === 422) return "선택한 알레르기 코드를 확인해 주세요.";
  if (error.status === 429) return "요청이 많습니다. 잠시 후 다시 시도해 주세요.";
  return error.message;
}

function sameCodes(left: number[], right: number[]) {
  return left.length === right.length && left.every((code, index) => code === right[index]);
}

function normalizeCodes(codes: number[]) { return [...new Set(codes)].sort((a, b) => a - b); }

export function ChildAllergenSettings({ childId, registered }: { childId: string; registered?: string }) {
  const router = useRouter();
  const recovery = useMutationRecovery(childId);
  const generationRef = useRef(0);
  const savingRef = useRef(false);
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [school, setSchool] = useState<School | null>(null);
  const [allergens, setAllergens] = useState<Allergen[]>([]);
  const [selectedCodes, setSelectedCodes] = useState<number[]>([]);
  const [confirmedNone, setConfirmedNone] = useState(false);
  const [saved, setSaved] = useState<ChildAllergen | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<MemberApiError | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const { notice, notify } = useSuccessToast();

  useEffect(() => {
    if (!registered) return;
    if (consumeChildRegistrationNotice(childId, registered)) notify("자녀를 등록했습니다.");
    router.replace(`/children/${encodeURIComponent(childId)}/allergens`, { scroll: false });
  }, [childId, registered, router, notify]);

  const load = useCallback(async () => {
    const generation = ++generationRef.current;
    savingRef.current = false;
    setSaving(false); setChild(null); setSaved(null); setSaveError("");
    setLoading(true);
    setLoadError(null);
    try {
      const profile = await getChild(childId);
      const [allergenList, childAllergens, schoolInfo] = await Promise.all([
        getAllergens(),
        getChildAllergens(childId),
        getSchool(profile.schoolId).catch(() => null),
      ]);
      if (generation !== generationRef.current) return;
      if (childAllergens.childId !== childId || !childAllergens.allergenCodes.every((code) => allergenList.some((allergen) => allergen.code === code))) {
        throw new MemberApiError(0, "성분 목록과 기존 설정을 확인하지 못했습니다. 설정을 바꾸지 않고 다시 불러와 주세요.");
      }
      setChild(profile);
      setSchool(schoolInfo);
      setAllergens([...allergenList].sort((a, b) => a.code - b.code));
      const serverCodes = normalizeCodes(childAllergens.allergenCodes);
      setSelectedCodes(serverCodes);
      setConfirmedNone(childAllergens.status === "NONE");
      setSaved({ ...childAllergens, allergenCodes: serverCodes });
    } catch (reason) {
      if (generation !== generationRef.current) return;
      setLoadError(
        reason instanceof MemberApiError
          ? reason
          : new MemberApiError(0, "알레르기 설정 정보를 불러오지 못했습니다."),
      );
    } finally {
      if (generation === generationRef.current) setLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    void load();
    return () => { generationRef.current += 1; };
  }, [load]);

  const dirty = Boolean(!loading && child?.id === childId && saved && (
    confirmedNone !== (saved.status === "NONE") || !sameCodes(selectedCodes, saved.allergenCodes)
  ));
  const canSaveSelection = allergens.length > 0 && (confirmedNone || selectedCodes.length > 0);
  const disabled = saving || recovery.unknown;
  const navigation = useUnsavedChangesGuard({ dirty: dirty || recovery.unknown, busy: saving });

  function toggleCode(code: number) {
    if (savingRef.current || recovery.isBlocked()) return;
    setConfirmedNone(false);
    setSelectedCodes((current) =>
      current.includes(code)
        ? current.filter((item) => item !== code)
        : [...current, code].sort((a, b) => a - b),
    );
    setSaveError("");
  }

  function clearSelection() {
    if (savingRef.current || recovery.isBlocked()) return;
    setConfirmedNone(false);
    setSelectedCodes([]);
    setSaveError("");
  }

  function toggleNone() {
    if (savingRef.current || recovery.isBlocked()) return;
    setConfirmedNone(!confirmedNone);
    setSelectedCodes([]);
    setSaveError("");
  }

  async function save() {
    if (savingRef.current || recovery.isBlocked() || !dirty || !canSaveSelection || child?.id !== childId) return;
    savingRef.current = true;
    const generation = generationRef.current;
    setSaving(true);
    if (!recovery.isBlocked()) setSaveError("");
    try {
      const result = await replaceChildAllergens(childId, {
        status: confirmedNone ? "NONE" : "SET",
        allergenCodes: selectedCodes,
      }, { mutationErrorDisplay: "local" });
      if (generation !== generationRef.current) return;
      const normalizedCodes = normalizeCodes(result.allergenCodes);
      setSelectedCodes(normalizedCodes);
      setConfirmedNone(result.status === "NONE");
      setSaved({ ...result, allergenCodes: normalizedCodes });
      navigation.runTerminalExit(() => {
        const token = createAllergenSaveNotice(childId);
        router.push(`/children?${new URLSearchParams({ childId, allergenSaved: token })}`);
      });
    } catch (reason) {
      if (generation !== generationRef.current) return;
      if (reason instanceof MemberApiError && reason.code === "MUTATION_RESULT_UNKNOWN") {
        recovery.markUnknown();
        setSaveError("저장 결과를 확인하지 못했습니다. 자녀 목록으로 돌아가 설정을 확인해 주세요.");
      } else setSaveError(
        reason instanceof MemberApiError
          ? errorMessage(reason)
          : "알레르기 설정을 저장하지 못했습니다.",
      );
    } finally {
      if (generation === generationRef.current) { savingRef.current = false; setSaving(false); }
    }
  }


  const heading = <PageHeading title="알레르기 설정" description="자녀에게 해당하는 성분을 선택해 주세요. 해당하는 성분이 없다면 ‘알레르기 없음’을 선택해 주세요." parents={[{ label: "자녀 관리", href: "/children" }]} />;
  const registrationToast = <SuccessToast notice={notice} />;
  if (loading || (child && child.id !== childId)) {
    return (
      <div className="mx-auto w-full max-w-[1220px] px-5 pb-12 pt-5">{heading}{registrationToast}<div role="status" className="flex min-h-80 items-center justify-center text-sm font-bold text-zinc-500">
        <LoaderCircle aria-hidden="true" className="mr-2 h-5 w-5 animate-spin" />
        알레르기 설정을 불러오고 있습니다.
      </div></div>
    );
  }

  if (loadError) {
    const loginRequired = loadError.status === 401;
    return (
      <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">{heading}{registrationToast}
        <section className="rounded-2xl border border-zinc-200 bg-white px-5 py-8 sm:py-10 dark:border-zinc-800 dark:bg-[#101419]">
          <ApiNotice centered title={
            loadError.status === 404
              ? "자녀 정보를 찾을 수 없습니다"
              : loadError.status === 403
                ? "알레르기 설정에 접근할 수 없습니다"
              : loginRequired
                ? "로그인이 필요합니다"
                : "알레르기 설정을 불러오지 못했어요."
          } action={loginRequired ? (
            <LoginLink className="inline-flex h-11 items-center rounded-[10px] bg-mint-500 px-5 font-bold text-white">
              로그인
            </LoginLink>
          ) : loadError.status === 403 ? (
            <div className="flex flex-wrap justify-center gap-2">
              <Link href="/children" className="inline-flex h-11 items-center rounded-[10px] border border-zinc-300 px-5 font-bold dark:border-zinc-700">자녀 관리로 돌아가기</Link>
              <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold dark:border-zinc-700"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도</button>
            </div>
          ) : (
            <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold dark:border-zinc-700">
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도
            </button>
          )}>
            {errorMessage(loadError)}
          </ApiNotice>
        </section>
      </div>
    );
  }

  if (!child) return null;

  return (
    <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">
      {heading}
      {registrationToast}

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 md:px-7 dark:border-zinc-800 dark:bg-[#101419]">
        <div className="min-w-0">
          <h2 className="min-w-0 break-keep text-2xl font-extrabold tracking-[-0.02em] [overflow-wrap:anywhere]">{child.name}</h2>
          <p className="mt-1 truncate text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            {school ? `${school.name} · ` : ""}{child.grade}학년 {child.classNumber}반
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-5 md:p-7 dark:border-zinc-800 dark:bg-[#101419]">
        <AllergenSelectionHeading />
        {saved?.status === "UNSET" && <AllergenUnsetNotice />}
        {saved && !saved.status && <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">기존 알레르기 설정 상태를 확인하지 못했습니다.</p>}

        {allergens.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-zinc-300 px-5 py-10 text-center dark:border-zinc-700">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"><Info aria-hidden="true" className="h-6 w-6" /></span>
            <p className="text-base font-bold text-zinc-800 dark:text-zinc-100">선택할 수 있는 알레르기 코드가 없습니다</p>
            <p className="mt-2 text-sm font-medium text-zinc-500">잠시 후 다시 시도해 주세요.</p>
            <button type="button" onClick={() => void load()} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700 dark:text-zinc-200">
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도
            </button>
          </div>
        ) : (
          <>
            <AllergenNoneOption checked={confirmedNone} disabled={disabled} onToggle={toggleNone} />
            <AllergenOptions allergens={allergens} selectedCodes={selectedCodes} disabled={disabled} onToggle={toggleCode} />
          </>
        )}

        <AllergenSelectionSummary allergens={allergens} selectedCodes={selectedCodes} confirmedNone={confirmedNone} disabled={disabled} onClear={clearSelection} />
        {saveError && <div className="mt-4 rounded-[10px] bg-zinc-50 px-4 py-3 dark:bg-zinc-900/60"><ApiNotice title={saveError} /></div>}
        <MemberSettingsActions
          cancel={{ onClick: () => navigation.requestLeave(() => router.push(`/children?${new URLSearchParams({ childId })}`)) }}
          onSave={() => void save()}
          saving={saving}
          saveDisabled={disabled || !dirty || !canSaveSelection}
        />
      </section>
    </div>
  );
}
