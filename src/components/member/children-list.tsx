"use client";

import { ModalBodyText } from "@/components/modal-body-text";

import { LoginLink } from "@/components/auth/login-link";

import { SuccessToast, useSuccessToast } from "@/components/success-toast";

import { RefreshCw, LoaderCircle, Plus, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/modal-dialog";
import { runMutationDialogAction } from "@/components/mutation-dialog-action";
import { ApiNotice } from "@/components/api-notice";
import { PageHeading } from "@/components/page-heading";
import { ChildProfile, deleteChild, getChildren, getSchool, MemberApiError } from "@/lib/member-api";
import { MemberManagementCard } from "./member-management-card";
import { MemberManagementMenu } from "./member-management-menu";
import { consumeChildSaveNotice } from "./allergen-save-notice";

function ChildSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#101419]">
      <div className="h-14 bg-zinc-100 dark:bg-zinc-900" />
      <div className="space-y-3 p-5"><div className="h-5 w-36 rounded bg-zinc-200 dark:bg-zinc-800" /><div className="h-20 rounded bg-zinc-100 dark:bg-zinc-900" /><div className="h-20 rounded bg-zinc-100 dark:bg-zinc-900" /><div className="h-20 rounded bg-zinc-100 dark:bg-zinc-900" /></div>
    </div>
  );
}

export function ChildrenList({ requestedChildId, allergenSaved, settingsSaved }: { requestedChildId?: string; allergenSaved?: string; settingsSaved?: string }) {
  const router = useRouter();
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MemberApiError | null>(null);
  const [target, setTarget] = useState<ChildProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteOutcomeUnknown, setDeleteOutcomeUnknown] = useState(false);
  const { notice, notify: showNotice } = useSuccessToast();
  const [selectedChildId, setSelectedChildId] = useState<string | null>(requestedChildId ?? null);
  const pendingSaveRef = useRef<{ childId: string; message: string } | undefined>(undefined);
  const [schoolNames, setSchoolNames] = useState<Record<string, string>>({});
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const deletingRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const nextChildren = await getChildren();
      setChildren(nextChildren);
      return nextChildren;
    } catch (reason) {
      setError(reason instanceof MemberApiError ? reason : new MemberApiError(0, "자녀 목록을 불러오지 못했습니다."));
      return [];
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    setSelectedChildId(requestedChildId ?? null);
    const token = settingsSaved ?? allergenSaved;
    if (!token) return;
    const message = consumeChildSaveNotice(requestedChildId, token);
    if (message && requestedChildId) pendingSaveRef.current = { childId: requestedChildId, message };
    router.replace(`/children${requestedChildId ? `?${new URLSearchParams({ childId: requestedChildId })}` : ""}`, { scroll: false });
  }, [requestedChildId, allergenSaved, settingsSaved, router]);

  useEffect(() => {
    if (loading || !pendingSaveRef.current) return;
    const saved = pendingSaveRef.current;
    pendingSaveRef.current = undefined;
    if (!error && children.some(child => child.id === saved.childId)) showNotice(saved.message);
  }, [loading, error, children, showNotice]);

  async function confirmDelete() {
    if (!target || deletingRef.current || deleteError) return;
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteChild(target.id, { mutationErrorDisplay: "local" });
      const nextChildren = await load();
      if (selectedChildId === target.id) setSelectedChildId(nextChildren[0]?.id ?? null);
      showNotice("자녀 정보를 삭제했습니다.");
      setTarget(null);
      router.refresh();
    } catch (reason) {
      setDeleteOutcomeUnknown(reason instanceof MemberApiError && reason.code === "MUTATION_RESULT_UNKNOWN");
      setDeleteError(reason instanceof Error ? reason.message : "삭제하지 못했습니다.");
    } finally { deletingRef.current = false; setDeleting(false); }
  }

  const confirmDeleteDialog = () => runMutationDialogAction(
    { busy: deletingRef.current, hasResult: Boolean(deleteError) },
    confirmDelete,
    () => setTarget(null),
    load,
  );
  const closeDeleteDialog = () => {
    if (deletingRef.current) return;
    if (deleteError) void confirmDeleteDialog();
    else setTarget(null);
  };

  const loginRequired = error?.status === 401;
  const selectedChild = children.find((child) => child.id === selectedChildId) ?? children[0] ?? null;

  useEffect(() => {
    if (!selectedChild || schoolNames[selectedChild.schoolId]) return;
    let active = true;
    void getSchool(selectedChild.schoolId).then((school) => {
      if (active) setSchoolNames((current) => ({ ...current, [selectedChild.schoolId]: school.name }));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [selectedChild, schoolNames]);

  return (
    <div className="mx-auto flex min-w-0 w-full max-w-[1220px] flex-col gap-5 px-5 pb-12 pt-5">
      <PageHeading title="자녀 관리" description="등록한 자녀의 급식과 알레르기 설정을 관리하세요." />
      <section className="flex min-w-0 flex-col gap-4">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2">
          <Link href="/children/new" className="col-start-2 row-start-1 inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-[10px] bg-mint-500 px-4 text-sm font-bold text-white transition-colors hover:bg-mint-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#101419]"><Plus className="h-4 w-4" />자녀 등록</Link>
          {!loading && !error && selectedChild && (
            <div aria-label="관리할 자녀 선택" className="col-start-1 row-start-1 flex min-w-0 gap-2 overflow-x-auto py-1">
              {children.map((child) => {
                const selected = child.id === selectedChild.id;
                return <button key={child.id} type="button" aria-pressed={selected} onClick={() => setSelectedChildId(child.id)} className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-[10px] border px-3 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 ${selected ? "border-mint-500 bg-mint-500/10 text-mint-700 dark:bg-mint-950/30 dark:text-mint-300" : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-700 dark:bg-[#101419] dark:text-zinc-300 dark:hover:text-white"}`}>{child.name}<span className="text-xs font-semibold opacity-70">{child.grade}-{child.classNumber}</span></button>;
              })}
            </div>
          )}
        </div>

        {loading && <><ChildSkeleton /><ChildSkeleton /></>}
        {!loading && error && (
          <div className="rounded-2xl border border-zinc-200 bg-white px-5 py-8 sm:py-10 dark:border-zinc-800 dark:bg-[#101419]">
            <ApiNotice centered title={error.status === 403 ? "자녀 목록에 접근할 수 없습니다" : loginRequired ? "로그인이 필요합니다" : "자녀 목록을 불러오지 못했어요."} action={loginRequired ? <LoginLink className="inline-flex h-10 items-center rounded-[10px] bg-mint-500 px-4 text-sm font-semibold text-white">로그인</LoginLink> : <button type="button" onClick={() => void load()} className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[10px] border border-zinc-300 px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도</button>}>
              {error.status === 403 ? "이메일 인증 또는 접근 권한을 확인한 뒤 다시 시도해 주세요." : error.status === 0 ? "잠시 후 다시 시도해 주세요." : error.message}
            </ApiNotice>
          </div>
        )}
        {!loading && !error && children.length === 0 && (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center dark:border-zinc-700 dark:bg-[#101419]"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"><UsersRound aria-hidden="true" className="h-6 w-6" /></span><h2 className="mt-3 text-base font-bold text-zinc-800 dark:text-zinc-100">등록된 자녀가 없어요</h2><p className="mt-2 text-sm font-medium text-zinc-500 dark:text-zinc-400">자녀를 등록하고 자녀 급식과 알레르기 설정을 관리해 보세요.</p><Link href="/children/new" className="mt-5 inline-flex h-11 items-center rounded-[10px] border border-mint-500 px-5 font-bold text-mint-600 transition-colors hover:bg-mint-50 dark:text-mint-400 dark:hover:bg-mint-950/20">자녀 등록하기</Link></div>
        )}
        {!loading && !error && selectedChild && (
          <MemberManagementCard
            label={`${selectedChild.name} 자녀 관리`}
            name={selectedChild.name}
            context={`${schoolNames[selectedChild.schoolId] ? `${schoolNames[selectedChild.schoolId]} · ` : ""}${selectedChild.grade}학년 ${selectedChild.classNumber}반`}
            links={{
              meals: `/children/${selectedChild.id}/meals`,
              allergens: `/children/${selectedChild.id}/allergens`,
              notificationSettings: `/children/${selectedChild.id}/notification-preference`,
              notificationHistory: `/children/${selectedChild.id}/notifications`,
            }}
            mealLabel="자녀 급식"
            mealDescription="자녀의 알레르기 기준으로 급식 위험 여부를 확인합니다."
            menu={
              <MemberManagementMenu
                key={selectedChild.id}
                label={`${selectedChild.name} 자녀 관리 메뉴`}
                editHref={`/children/${selectedChild.id}`}
                onDelete={() => { setTarget(selectedChild); setDeleteError(""); setDeleteOutcomeUnknown(false); }}
              />
            }
          />
        )}
      </section>

      <SuccessToast notice={notice} />

      <ModalDialog open={Boolean(target)} busy={deleting} onClose={closeDeleteDialog} initialFocusRef={deleteCancelRef} labelledBy="delete-title" describedBy="delete-description">
        <div className="border-b border-zinc-200 px-6 pb-4 pt-6 dark:border-zinc-800">
          <h2 id="delete-title" className="break-keep text-xl font-extrabold">{deleteError ? "자녀 정보 삭제 안내" : "자녀 정보 삭제"}</h2>
        </div>
        <div key={deleteError ? "result" : "confirmation"} className="px-6 pb-6 pt-5">
          {deleteError ? <>
            <div id="delete-description"><ApiNotice modal continuation={deleteOutcomeUnknown} title={deleteOutcomeUnknown ? "삭제 결과를 확인하지 못했습니다." : "자녀 정보를 삭제하지 못했습니다."}>{deleteOutcomeUnknown ? "변경 사항을 확인한 뒤 다시 시도해 주세요." : deleteError}</ApiNotice></div>
            <div className="-mx-6 -mb-6 mt-5 flex justify-end border-t border-zinc-200 px-6 py-4 dark:border-zinc-800"><button ref={deleteCancelRef} autoFocus type="button" onClick={() => void confirmDeleteDialog()} className="inline-flex h-11 min-w-16 items-center justify-center rounded-[10px] bg-mint-500 px-4 text-sm font-extrabold text-white hover:bg-mint-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 focus-visible:ring-offset-2">확인</button></div>
          </> : <>
            <ModalBodyText id="delete-description" className="text-sm text-zinc-900 dark:text-zinc-100">자녀 정보를 삭제하시겠습니까?<br />알레르기 및 알림 설정도 함께 삭제됩니다.</ModalBodyText>
            <div className="-mx-6 -mb-6 mt-5 flex flex-wrap justify-end gap-3 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
              <button ref={deleteCancelRef} type="button" disabled={deleting} onClick={closeDeleteDialog} className="h-11 min-w-16 rounded-[10px] border border-zinc-300 px-4 text-sm font-bold transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900">취소</button>
              <button type="button" disabled={deleting} onClick={() => void confirmDeleteDialog()} className="inline-flex h-11 min-w-16 items-center justify-center rounded-[10px] bg-red-600 px-4 text-sm font-extrabold text-white transition-colors hover:bg-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:opacity-50">{deleting ? <><LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /><span className="sr-only">삭제 중</span></> : "확인"}</button>
            </div>
          </>}
        </div>
      </ModalDialog>
    </div>
  );
}
