"use client";

import { ModalBodyText } from "@/components/modal-body-text";

import { SuccessToast, useSuccessToast } from "@/components/success-toast";

import { RefreshCw, ChevronLeft, ChevronRight, LoaderCircle, MoreVertical, Search, UsersRound } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildAdminUserActionPayload,
  createLatestAdminRequestTracker,
  isAdminAuthenticationError,
  isCurrentAdminUserSelection,
  isMissingAdminUserResource,
  normalizeAdminUserQuery,
  type AdminUserAction,
} from "@/components/admin/admin-user-management-utils";
import { runMutationDialogAction } from "@/components/mutation-dialog-action";
import { ApiNotice } from "@/components/api-notice";
import { ModalDialog } from "@/components/modal-dialog";
import { PageHeading } from "@/components/page-heading";
import { AdminSelectMenu } from "@/components/admin/admin-select-menu";
import type { AdminUserAccessHistoryItemResponse } from "@/generated/api/admin/models/adminUserAccessHistoryItemResponse";
import type { AdminUserDetailResponse } from "@/generated/api/admin/models/adminUserDetailResponse";
import type { AdminUserListItemResponse } from "@/generated/api/admin/models/adminUserListItemResponse";
import type { ListAdminUsersStatus } from "@/generated/api/admin/models/listAdminUsersStatus";
import {
  AdminApiError,
  changeUserSuspension,
  getAdminUserDetail,
  getAdminUserHistory,
  getAdminUsers,
  promoteUserToAdmin,
} from "@/lib/admin-api";

const PAGE_SIZES = [10, 20, 50];
const HISTORY_PAGE_SIZE = 10;
const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#101419]";
const panel =
  "rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#101419] dark:text-zinc-50";
const button = `inline-flex h-11 items-center justify-center gap-2 rounded-[10px] border border-zinc-300 bg-white px-4 text-sm font-extrabold text-zinc-700 transition-colors hover:border-mint-500 hover:bg-mint-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-[#101419] dark:text-zinc-200 dark:hover:bg-mint-500/10 ${focusRing}`;
type StatusFilter = "ALL" | ListAdminUsersStatus;
type UserListError = { status: number; message: string };

const statusLabels: Record<string, string> = {
  ACTIVE: "활성",
  WITHDRAWAL_PENDING: "탈퇴 예정",
  SUSPENDED: "이용 제한",
};
const roleLabels: Record<string, string> = {
  MEMBER: "일반 사용자",
  ADMIN: "관리자",
};
const verificationLabels: Record<string, string> = {
  VERIFIED: "인증 완료",
  UNVERIFIED: "미인증",
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("ko-KR", {
        dateStyle: "medium",
        timeStyle: "short",
        hour12: false,
      }).format(date);
}
function errorText(cause: unknown, fallback: string) {
  return cause instanceof Error && cause.message.trim()
    ? cause.message
    : fallback;
}
function StatusBadge({ status }: { status: string }) {
  const color =
    status === "SUSPENDED"
      ? "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"
      : status === "WITHDRAWAL_PENDING"
        ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
        : "border-mint-300 bg-mint-50 text-mint-800 dark:border-mint-800 dark:bg-mint-500/10 dark:text-mint-300";
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${color}`}
    >
      {statusLabels[status] ?? status}
    </span>
  );
}
function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-extrabold whitespace-nowrap ${role === "ADMIN" ? "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200" : "border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"}`}
    >
      {roleLabels[role] ?? role}
    </span>
  );
}
function ErrorPanel({ error, retry, title = "사용자 정보를 불러오지 못했어요." }: { error: string; retry: () => void; title?: string }) {
  return (
    <div className="border-t border-zinc-100 px-5 py-8 sm:py-10 dark:border-zinc-800">
      <ApiNotice centered title={title} action={<button type="button" onClick={retry} className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-[10px] border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-[#101419] dark:text-zinc-200 dark:hover:bg-zinc-900 ${focusRing}`}><RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> 다시 시도</button>}>
        {error.includes("네트워크") ? "잠시 후 다시 시도해 주세요." : error}
      </ApiNotice>
    </div>
  );
}

function ActionDialog({
  action,
  target,
  pending,
  requestError,
  resultUnknown,
  onClose,
  onSubmit,
}: {
  action: AdminUserAction;
  target: AdminUserDetailResponse;
  pending: boolean;
  requestError: string;
  resultUnknown: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const title =
    action === "promote"
      ? "관리자 권한 부여"
      : action === "suspend"
        ? "이용 제한"
        : "이용 제한 해제";
  return (
    <ModalDialog open busy={pending} onClose={onClose} initialFocusRef={cancelButtonRef} labelledBy="admin-user-action-title">
      <div key={requestError ? "result" : "confirmation"} className="p-6">
        <div className="-mx-6 border-b border-zinc-200 px-6 pb-4 dark:border-zinc-800">
          <h2 id="admin-user-action-title" className="break-keep text-xl font-extrabold">
            {requestError ? `${title} 안내` : title}
          </h2>
        </div>
        {requestError ? <>
          <div className="mt-5"><ApiNotice modal continuation={resultUnknown} title={resultUnknown ? "변경 결과를 확인하지 못했습니다." : "변경 요청을 완료하지 못했습니다."}>{resultUnknown ? "확인을 누르면 현재 사용자 상태를 다시 확인합니다." : requestError}</ApiNotice></div>
          <div className="-mx-6 -mb-6 mt-5 flex justify-end border-t border-zinc-200 px-6 py-4 dark:border-zinc-800"><button ref={cancelButtonRef} autoFocus type="button" onClick={onClose} className={`inline-flex h-11 min-w-16 items-center justify-center gap-1.5 rounded-[10px] bg-mint-500 px-4 text-sm font-extrabold text-white hover:bg-mint-600 ${focusRing}`}>확인</button></div>
        </> : <>
        <div className="mt-5">
          <ModalBodyText className="text-sm text-zinc-600 dark:text-zinc-300">
            {title} 사유를 입력해 주세요.
          </ModalBodyText>
        </div>
        <label
          htmlFor="admin-user-action-reason"
          className="mt-5 block text-sm font-bold"
        >
          변경 사유
        </label>
        <textarea
          id="admin-user-action-reason"
          value={reason}
          disabled={pending || resultUnknown}
          onChange={(event) => {
            if (pending) return;
            setReason(event.target.value);
            setError("");
          }}
          maxLength={500}
          aria-invalid={Boolean(error)}
          aria-describedby="admin-user-action-reason-help"
          className={`mt-2 min-h-24 w-full rounded-[10px] border px-3 py-2 dark:bg-zinc-900 ${error ? "border-red-400" : "border-zinc-300 dark:border-zinc-700"} ${focusRing}`}
        />
        <p
          id="admin-user-action-reason-help"
          className={`mt-2 text-right text-xs ${error ? "text-red-600" : "text-zinc-500"}`}
        >
          {error || `${reason.length}/500`}
        </p>
        <div className="-mx-6 -mb-6 mt-5 flex justify-end gap-3 border-t border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={pending}
            onClick={onClose}
            className={`${button} w-16 ${focusRing}`}
          >
            취소
          </button>
          <button
            type="button"
            disabled={pending}
            aria-label={pending ? "처리 중" : "확인"}
            onClick={() => {
              if (pending) return;
              const result = buildAdminUserActionPayload(
                action,
                target.availableActions,
                target.version,
                reason,
              );
              if (!result.valid) {
                setError(result.message);
                return;
              }
              onSubmit(result.value.reason);
            }}
            className={`inline-flex h-11 w-16 items-center justify-center gap-1.5 rounded-[10px] px-4 text-sm font-extrabold disabled:opacity-50 ${resultUnknown ? "border border-zinc-300 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-[#101419] dark:text-zinc-200" : action === "suspend" ? "bg-red-600 text-white" : "bg-mint-500 text-white"} ${focusRing}`}
          >
            {pending ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : "확인"}
          </button>
        </div>
        </>}
      </div>
    </ModalDialog>
  );
}
function History({
  items,
  totalCount,
  page,
  loading,
  error,
  onPage,
  retry,
}: {
  items: AdminUserAccessHistoryItemResponse[];
  totalCount: number;
  page: number;
  loading: boolean;
  error: string;
  onPage: (page: number) => void;
  retry: () => void;
}) {
  const maxPage = Math.max(1, Math.ceil(totalCount / HISTORY_PAGE_SIZE));
  return (
    <section
      aria-labelledby="admin-user-history-title"
      className={panel}
      aria-busy={loading}
    >
      <div className="flex items-center justify-between gap-3 px-5 py-5 md:px-6">
        <div>
          <h3 id="admin-user-history-title" className="text-lg font-extrabold">
            계정 변경 이력
          </h3>
          <p className="mt-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">
            계정 관리 작업의 변경 기록입니다.
          </p>
        </div>
        <span className="text-sm font-bold text-zinc-500">
          {error ? "—" : `총 ${totalCount}건`}
        </span>
      </div>
      {error ? (
        <ErrorPanel error={error} retry={retry} title="변경 이력을 불러오지 못했어요." />
      ) : loading && !items.length ? (
        <p className="border-t border-zinc-100 px-5 py-10 text-center text-sm text-zinc-500 dark:border-zinc-800">
          이력을 불러오는 중입니다.
        </p>
      ) : !items.length ? (
        <p className="border-t border-zinc-100 px-5 py-10 text-center text-sm text-zinc-500 dark:border-zinc-800">
          표시할 계정 변경 이력이 없습니다.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-zinc-100 border-t border-zinc-100 dark:divide-zinc-800 dark:border-zinc-800">
            {items.map((item) => (
              <li key={item.eventId} className="px-5 py-4 text-sm md:px-6">
                <p className="font-extrabold">{item.action}</p>
                <dl className="mt-2 grid gap-2 text-zinc-600 dark:text-zinc-300 sm:grid-cols-2">
                  <div>
                    <dt className="sr-only">변경 시각</dt>
                    <dd>변경 일시: {formatDateTime(item.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">변경 사유</dt>
                    <dd>사유: {item.reason ?? "-"}</dd>
                  </div>
                  <div>
                    <dt className="sr-only">권한 변경</dt>
                    <dd>
                      권한: {item.beforeRole ?? "-"} → {item.afterRole ?? "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="sr-only">상태 변경</dt>
                    <dd>
                      상태: {item.beforeStatus ?? "-"} →{" "}
                      {item.afterStatus ?? "-"}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-center gap-3 border-t border-zinc-100 p-4 dark:border-zinc-800">
            <button
              type="button"
              aria-label="이전 이력 페이지"
              disabled={page <= 1}
              onClick={() => onPage(page - 1)}
              className={button}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-16 text-center text-sm font-bold">
              {page} / {maxPage}
            </span>
            <button
              type="button"
              aria-label="다음 이력 페이지"
              disabled={page >= maxPage}
              onClick={() => onPage(page + 1)}
              className={button}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
export function AdminUserManagement() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [list, setList] = useState<{
    items: AdminUserListItemResponse[];
    totalCount: number;
    page: number;
    pageSize: number;
  }>();
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<UserListError | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [detail, setDetail] = useState<AdminUserDetailResponse>();
  const [detailError, setDetailError] = useState("");
  const [history, setHistory] = useState<{
    items: AdminUserAccessHistoryItemResponse[];
    totalCount: number;
  }>();
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [action, setAction] = useState<AdminUserAction>();
  const [actionMenuOpen, setActionMenuOpen] = useState(false);
  const [mutationPending, setMutationPending] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionOutcomeUnknown, setActionOutcomeUnknown] = useState(false);
  const mutationPendingRef = useRef(false);
  const [notice, setNotice] = useState("");
  const { notice: successNotice, notify } = useSuccessToast();
  const listRequestId = useRef(0);
  const selectionRequests = useRef(createLatestAdminRequestTracker());
  const selectedUserIdRef = useRef("");
  const actionMenuRef = useRef<HTMLDivElement>(null);
  const promoteListAuthError = useCallback((apiError: AdminApiError) => {
    selectionRequests.current.invalidate();
    selectedUserIdRef.current = "";
    setList(undefined);
    setListError({ status: apiError.status, message: apiError.message });
    setSelectedUserId("");
    setDetail(undefined);
    setHistory(undefined);
    setDetailError("");
    setHistoryError("");
    setHistoryLoading(false);
    setAction(undefined);
  }, []);
  const loadList = useCallback(
    async (preserveSelection = false) => {
      const requestId = ++listRequestId.current;
      setListLoading(true);
      setListError(null);
      if (!preserveSelection) {
        selectionRequests.current.invalidate();
        selectedUserIdRef.current = "";
        setSelectedUserId("");
        setDetail(undefined);
        setHistory(undefined);
        setHistoryLoading(false);
      }
      try {
        const result = await getAdminUsers({
          query: query || undefined,
          status: status === "ALL" ? undefined : status,
          page,
          pageSize,
        });
        if (requestId !== listRequestId.current) return false;
        setList(result);
        return true;
      } catch (cause) {
        if (requestId !== listRequestId.current) return false;
        const apiError =
          cause instanceof AdminApiError
            ? cause
            : new AdminApiError(
                0,
                errorText(cause, "사용자 목록을 불러오지 못했습니다."),
              );
        if (isAdminAuthenticationError(apiError.status))
          promoteListAuthError(apiError);
        else if (apiError.status === 400 && query) {
          setList({ items: [], totalCount: 0, page, pageSize });
        }
        else
          setListError({ status: apiError.status, message: apiError.message });
        return false;
      } finally {
        if (requestId === listRequestId.current) setListLoading(false);
      }
    },
    [page, pageSize, promoteListAuthError, query, status],
  );
  useEffect(() => {
    void loadList();
  }, [loadList]);
  const loadSelected = useCallback(
    async (userId: string, nextHistoryPage: number) => {
      if (!isCurrentAdminUserSelection(selectedUserIdRef.current, userId))
        return false;
      const requestId = selectionRequests.current.begin();
      setHistoryLoading(true);
      setDetailError("");
      setHistoryError("");
      const [detailResult, historyResult] = await Promise.allSettled([
        getAdminUserDetail(userId),
        getAdminUserHistory(userId, nextHistoryPage, HISTORY_PAGE_SIZE),
      ]);
      if (
        !selectionRequests.current.isCurrent(requestId) ||
        !isCurrentAdminUserSelection(selectedUserIdRef.current, userId)
      )
        return false;
      const detailStatus =
        detailResult.status === "rejected" &&
        detailResult.reason instanceof AdminApiError
          ? detailResult.reason.status
          : undefined;
      const historyStatus =
        historyResult.status === "rejected" &&
        historyResult.reason instanceof AdminApiError
          ? historyResult.reason.status
          : undefined;
      const authError = [detailResult, historyResult].find(
        (result) =>
          result.status === "rejected" &&
          result.reason instanceof AdminApiError &&
          isAdminAuthenticationError(result.reason.status),
      );
      if (
        authError?.status === "rejected" &&
        authError.reason instanceof AdminApiError
      ) {
        promoteListAuthError(authError.reason);
        return false;
      }
      const userMissing = isMissingAdminUserResource(
        detailStatus,
        historyStatus,
      );
      if (userMissing) {
        selectionRequests.current.invalidate();
        selectedUserIdRef.current = "";
        setNotice("선택한 사용자가 더 이상 존재하지 않습니다.");
        setSelectedUserId("");
        setDetail(undefined);
        setHistory(undefined);
        setDetailError("");
        setHistoryError("");
        setHistoryLoading(false);
        return false;
      }
      if (detailResult.status === "fulfilled") setDetail(detailResult.value);
      else
        setDetailError(
          errorText(detailResult.reason, "사용자 정보를 불러오지 못했습니다."),
        );
      if (historyResult.status === "fulfilled") {
        setHistory({
          items: historyResult.value.items,
          totalCount: historyResult.value.totalCount,
        });
        setHistoryPage(historyResult.value.page);
      } else
        setHistoryError(
          errorText(
            historyResult.reason,
            "사용자 접근 이력을 불러오지 못했습니다.",
          ),
        );
      setHistoryLoading(false);
      return (
        detailResult.status === "fulfilled" &&
        historyResult.status === "fulfilled"
      );
    },
    [promoteListAuthError],
  );
  useEffect(() => {
    if (selectedUserId) void loadSelected(selectedUserId, 1);
  }, [selectedUserId, loadSelected]);
  const chooseUser = (userId: string) => {
    setActionMenuOpen(false);
    selectionRequests.current.invalidate();
    selectedUserIdRef.current = userId;
    setHistoryPage(1);
    setSelectedUserId(userId);
    setDetail(undefined);
    setHistory(undefined);
    setDetailError("");
    setHistoryError("");
    setHistoryLoading(true);
    setNotice(""); notify("");
  };
  useEffect(() => {
    if (!actionMenuOpen) return;
    const closeMenu = (event: PointerEvent) => {
      if (!actionMenuRef.current?.contains(event.target as Node))
        setActionMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActionMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeMenu);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenu);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [actionMenuOpen]);
  const search = () => {
    const normalized = normalizeAdminUserQuery(input);
    setQuery(normalized);
    setPage(1);
  };
  const refreshSelected = useCallback(async () => {
    const targetUserId = selectedUserIdRef.current;
    if (!targetUserId) return false;
    const selectionEpoch = selectionRequests.current.begin();
    const listLoaded = await loadList(true);
    if (
      !listLoaded ||
      !selectionRequests.current.isCurrent(selectionEpoch) ||
      !isCurrentAdminUserSelection(selectedUserIdRef.current, targetUserId)
    )
      return false;
    return loadSelected(targetUserId, historyPage);
  }, [historyPage, loadList, loadSelected]);
  const submitAction = async (reason: string) => {
    if (!detail || !action || mutationPendingRef.current) return;
    if (actionError) return;
    mutationPendingRef.current = true;
    setActionError(""); setActionOutcomeUnknown(false);
    setMutationPending(true);
    try {
      if (action === "promote")
        await promoteUserToAdmin(detail.userId, {
          reason,
          expectedVersion: detail.version,
        }, { mutationErrorDisplay: "local" });
      else
        await changeUserSuspension(detail.userId, {
          reason,
          expectedVersion: detail.version,
          action: action === "suspend" ? "SUSPEND" : "UNSUSPEND",
        }, { mutationErrorDisplay: "local" });
      setAction(undefined);
      const refreshed = await refreshSelected();
      notify("변경 결과를 저장했습니다.");
      if (!refreshed) setNotice("변경은 완료됐지만 최신 상태를 불러오지 못했습니다. 다시 시도해 주세요.");
    } catch (cause) {
      if (
        cause instanceof AdminApiError &&
        isAdminAuthenticationError(cause.status)
      ) {
        promoteListAuthError(cause);
      } else {
        setActionOutcomeUnknown(cause instanceof AdminApiError && cause.code === "MUTATION_RESULT_UNKNOWN");
        setActionError(errorText(cause, "사용자 상태를 변경하지 못했습니다."));
      }
    } finally {
      mutationPendingRef.current = false;
      setMutationPending(false);
    }
  };
  const maxPage = Math.max(
    1,
    Math.ceil((list?.totalCount ?? 0) / (list?.pageSize ?? pageSize)),
  );
  const listUnauthenticated = listError?.status === 401;
  const listForbidden = listError?.status === 403;
  return (
    <>
      <div className="mx-auto flex w-full max-w-[1220px] flex-col gap-4 px-5 pb-12 pt-5">
        <SuccessToast notice={successNotice} />
        <PageHeading title="사용자 관리" description="사용자 계정 정보와 권한을 조회하고 관리합니다." parents={[{ label: "서비스 관리", href: "/admin" }]} />
        {notice ? (
          <p
            role="status"
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm font-medium leading-6 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300"
          >
            {notice}
          </p>
        ) : null}
        <section
          aria-label="사용자 목록"
          aria-busy={listLoading}
          className={panel}
        >
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-5 md:px-6">
            <p className="text-sm font-bold text-zinc-500 dark:text-zinc-400">
              총 {list?.totalCount?.toLocaleString() ?? "-"}명
            </p>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">목록 표시 수</span>
              <AdminSelectMenu
                label="목록 표시 수"
                value={String(pageSize)}
                options={PAGE_SIZES.map((size) => ({
                  value: String(size),
                  label: `${size}개`,
                }))}
                onChange={(value) => {
                  setPage(1);
                  setPageSize(Number(value));
                }}
                compact
              />
            </div>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              search();
            }}
            className="border-y border-zinc-100 p-5 dark:border-zinc-800 md:px-6"
          >
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <p className="text-sm font-bold">상태</p>
                <div className="mt-2">
                  <AdminSelectMenu
                    label="계정 상태"
                    value={status}
                    options={[
                      { value: "ALL", label: "전체" },
                      { value: "ACTIVE", label: "활성" },
                      { value: "WITHDRAWAL_PENDING", label: "탈퇴 예정" },
                      { value: "SUSPENDED", label: "이용 제한" },
                    ]}
                    onChange={(value) => {
                      setStatus(value as StatusFilter);
                      setPage(1);
                    }}
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="admin-user-search"
                  className="block text-sm font-bold"
                >
                  사용자
                </label>
                <div className="relative mt-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="admin-user-search"
                    type="search"
                    enterKeyHint="search"
                    value={input}
                    onChange={(event) => setInput(event.target.value)}
                    placeholder="이메일 또는 사용자 ID"
                    className={`h-11 w-full rounded-[10px] border border-zinc-300 bg-white pl-9 pr-3 text-sm font-medium placeholder:text-zinc-400 dark:border-zinc-700 dark:bg-[#101419] ${focusRing}`}
                  />
                </div>
              </div>
            </div>
          </form>
          {listError || !list?.items.length ? <div className="hidden overflow-x-auto border-t border-zinc-100 min-[940px]:block dark:border-zinc-800"><table className="w-full min-w-[900px] table-fixed"><colgroup><col /><col className="w-[104px]" /><col className="w-[96px]" /><col className="w-[96px]" /><col className="w-[164px]" /></colgroup><thead className="bg-zinc-50 text-left text-xs text-zinc-500 dark:bg-zinc-900/50"><tr>{["이메일", "역할", "상태", "인증", "가입 시각"].map((label, index) => <th key={label} scope="col" className={index === 0 || index === 4 ? "px-5 py-3" : "px-3 py-3"}>{label}</th>)}</tr></thead><tbody /></table></div> : null}
          {listError ? (
            listUnauthenticated ? (
              <div className="border-t border-zinc-200 px-5 py-8 sm:py-10 dark:border-zinc-800"><ApiNotice centered title="로그인이 필요합니다" action={<Link href="/auth/login?next=/admin/users" className={button}>로그인</Link>}>로그인한 후 사용자 목록을 확인해 주세요.</ApiNotice></div>
            ) : listForbidden ? (
              <div className="border-t border-zinc-200 px-5 py-8 sm:py-10 dark:border-zinc-800"><ApiNotice centered title="관리자 권한이 필요합니다">관리자만 사용자 목록을 확인할 수 있습니다.</ApiNotice></div>
            ) : (
              <ErrorPanel
                error={listError.message}
                retry={() => void loadList()}
              />
            )
          ) : listLoading && !list ? (
            <p className="px-5 py-12 text-center text-sm text-zinc-500">
              사용자 목록을 불러오는 중입니다.
            </p>
          ) : !list?.items.length ? (
            <div className="px-5 py-12 text-center">
              <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400"><UsersRound aria-hidden="true" className="h-6 w-6" /></span>
              <h2 className="text-base font-bold text-zinc-800 dark:text-zinc-100">조건에 맞는 사용자가 없습니다</h2>
              <p className="mt-2 text-sm text-zinc-500">
                다른 검색어 또는 상태를 선택해 보세요.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto border-t border-zinc-100 min-[940px]:block dark:border-zinc-800">
                <table className="w-full min-w-[900px] table-fixed">
                  <colgroup>
                    <col />
                    <col className="w-[104px]" />
                    <col className="w-[96px]" />
                    <col className="w-[96px]" />
                    <col className="w-[164px]" />
                  </colgroup>
                  <thead className="bg-zinc-50 text-left text-xs text-zinc-500 dark:bg-zinc-900/50">
                    <tr>
                      <th className="px-5 py-3">이메일</th>
                      <th className="px-3 py-3">역할</th>
                      <th className="px-3 py-3">상태</th>
                      <th className="px-3 py-3">인증</th>
                      <th className="px-5 py-3">가입 시각</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.items.map((item) => (
                      <tr
                        key={item.userId}
                        className="border-t border-zinc-100 dark:border-zinc-800"
                      >
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={() => chooseUser(item.userId)}
                            className={`block w-full truncate text-left font-bold hover:text-mint-700 ${focusRing}`}
                          >
                            {item.email}
                          </button>
                        </td>
                        <td className="px-3 py-4">
                          <RoleBadge role={item.role} />
                        </td>
                        <td className="px-3 py-4">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-3 py-4 text-sm whitespace-nowrap">
                          {verificationLabels[item.emailVerificationStatus] ??
                            item.emailVerificationStatus}
                        </td>
                        <td className="px-5 py-4 text-sm">
                          {formatDateTime(item.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-zinc-100 border-t border-zinc-100 min-[940px]:hidden dark:divide-zinc-800 dark:border-zinc-800">
                {list.items.map((item) => (
                  <button
                    key={item.userId}
                    type="button"
                    onClick={() => chooseUser(item.userId)}
                    className={`w-full p-5 text-left ${focusRing}`}
                  >
                    <p className="truncate font-extrabold">{item.email}</p>
                    <div className="mt-3 flex gap-2">
                      <RoleBadge role={item.role} />
                      <StatusBadge status={item.status} />
                    </div>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-center gap-3 border-t border-zinc-100 p-4 dark:border-zinc-800">
                <button
                  type="button"
                  aria-label="이전 사용자 페이지"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                  className={button}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-16 text-center text-sm font-bold">
                  {list.page} / {maxPage}
                </span>
                <button
                  type="button"
                  aria-label="다음 사용자 페이지"
                  disabled={page >= maxPage}
                  onClick={() => setPage(page + 1)}
                  className={button}
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </section>
        {!selectedUserId ? (
          <section
            className={`${panel} px-5 py-10 text-center text-sm text-zinc-500`}
          >
            사용자 행을 선택하면 상세 정보와 접근 이력을 표시합니다.
          </section>
        ) : detailError ? (
          <section className={panel}>
            <ErrorPanel
              error={detailError}
              retry={() => void loadSelected(selectedUserId, historyPage)}
            />
          </section>
        ) : !detail ? (
          <section
            aria-busy="true"
            className={`${panel} px-5 py-10 text-center text-sm text-zinc-500`}
          >
            사용자 상세 정보를 불러오는 중입니다.
          </section>
        ) : (
          <>
            <section
              aria-labelledby="admin-user-detail-title"
              className={panel}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-5">
                <div>
                  <p className="text-sm text-zinc-500">선택한 계정</p>
                  <h2
                    id="admin-user-detail-title"
                    className="mt-1 break-all text-xl font-extrabold"
                  >
                    {detail.email}
                  </h2>
                </div>
                <div ref={actionMenuRef} className="relative -mr-2">
                  {detail.availableActions.canPromoteToAdmin ||
                  detail.availableActions.canSuspend ||
                  detail.availableActions.canUnsuspend ? (
                    <>
                      <button
                        type="button"
                        aria-label="계정 관리 메뉴"
                        aria-expanded={actionMenuOpen}
                        onClick={() => setActionMenuOpen((open) => !open)}
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-950 ${focusRing} dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white`}
                      >
                        <MoreVertical className="h-5 w-5" aria-hidden="true" />
                      </button>
                      {actionMenuOpen ? (
                        <div
                          role="menu"
                          className="absolute right-0 top-full z-20 mt-2 w-40 rounded-xl border border-zinc-200 bg-white p-1.5 text-left shadow-lg dark:border-zinc-700 dark:bg-[#151b22]"
                        >
                          {detail.availableActions.canPromoteToAdmin ? (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setActionMenuOpen(false);
                                setActionError(""); setActionOutcomeUnknown(false);
                                setAction("promote");
                              }}
                              className="flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-bold text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >
                              관리자 권한 부여
                            </button>
                          ) : null}
                          {detail.availableActions.canSuspend ? (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setActionMenuOpen(false);
                                setActionError(""); setActionOutcomeUnknown(false);
                                setAction("suspend");
                              }}
                              className="flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-bold text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/20"
                            >
                              이용 제한
                            </button>
                          ) : null}
                          {detail.availableActions.canUnsuspend ? (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setActionMenuOpen(false);
                                setActionError(""); setActionOutcomeUnknown(false);
                                setAction("unsuspend");
                              }}
                              className="flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-bold text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >
                              이용 제한 해제
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </div>
              <dl className="grid gap-5 border-t border-zinc-100 px-5 py-5 text-sm md:grid-cols-2 dark:border-zinc-800">
                <div>
                  <dt className="text-zinc-500">역할</dt>
                  <dd className="mt-2">
                    <RoleBadge role={detail.role} />
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">상태</dt>
                  <dd className="mt-2">
                    <StatusBadge status={detail.status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">이메일 인증</dt>
                  <dd className="mt-1 font-bold">
                    {verificationLabels[detail.emailVerificationStatus] ??
                      detail.emailVerificationStatus}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">사용자 ID</dt>
                  <dd className="mt-1 break-all font-mono text-xs font-bold">
                    {detail.userId}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">가입 시각</dt>
                  <dd className="mt-1 font-bold">
                    {formatDateTime(detail.createdAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">탈퇴 예정 시각</dt>
                  <dd className="mt-1 font-bold">
                    {formatDateTime(detail.withdrawalDueAt)}
                  </dd>
                </div>
              </dl>
            </section>
            <History
              items={history?.items ?? []}
              totalCount={history?.totalCount ?? 0}
              page={historyPage}
              loading={historyLoading}
              error={historyError}
              onPage={(next) => {
                setHistoryPage(next);
                void loadSelected(selectedUserId, next);
              }}
              retry={() => void loadSelected(selectedUserId, historyPage)}
            />
          </>
        )}
      </div>
      {action && detail ? (
        <ActionDialog
          action={action}
          target={detail}
          pending={mutationPending}
          requestError={actionError}
          resultUnknown={actionOutcomeUnknown}
          onClose={() => {
            if (mutationPendingRef.current) return;
            if (actionError) void runMutationDialogAction({ busy: false, hasResult: true }, async () => {}, () => setAction(undefined), refreshSelected);
            else setAction(undefined);
          }}
          onSubmit={(reason) => void submitAction(reason)}
        />
      ) : null}
    </>
  );
}
