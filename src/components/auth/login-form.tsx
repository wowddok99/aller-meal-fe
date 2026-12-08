"use client";

import {
  Check,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import { AuthApiError, getAuthErrorMessage, login, requestEmailVerification, type LoginResponse } from "@/lib/auth-api";
import { getAccountProfile } from "@/generated/api/member";
import { ApiNotice } from "@/components/api-notice";
import { PageHeading } from "@/components/page-heading";
import { getLoginSuccessDestination } from "@/shared/api/session-expired-redirect";
import { API_SESSION_CHANGED_EVENT } from "@/shared/api/orval-mutator";

type FieldErrors = { email?: string; password?: string };

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {};

  if (!email) {
    errors.email = "이메일을 입력해 주세요.";
  } else if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = "올바른 이메일 형식으로 입력해 주세요.";
  }
  if (!password) {
    errors.password = "비밀번호를 입력해 주세요.";
  }

  return errors;
}

function getLoginError(error: unknown) {
  if (!(error instanceof AuthApiError)) {
    return "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (error.code === "EMAIL_NOT_VERIFIED") {
    return "이메일 인증을 완료한 뒤 로그인해 주세요.";
  }
  if (error.status === 401) {
    return "이메일 또는 비밀번호를 확인해 주세요.";
  }
  if (error.code === "CSRF_VALIDATION_FAILED") {
    return "보안 확인에 실패했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요. 계속되면 사이트 쿠키를 삭제해 주세요.";
  }
  if (error.status === 429) {
    return "로그인 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (error.status === 0 || error.status >= 500) return "로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.";
  return error.message;
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [resendMessage, setResendMessage] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [loginCompleted, setLoginCompleted] = useState(false);
  const loginResult = useRef<LoginResponse | null>(null);
  const submitPending = useRef(false);
  const resendPending = useRef(false);
  const sessionGeneration = useRef(0);

  useEffect(() => {
    const onSessionChanged = () => {
      sessionGeneration.current += 1;
      loginResult.current = null;
      setLoginCompleted(false);
      setErrorMessage("");
    };
    window.addEventListener(API_SESSION_CHANGED_EVENT, onSessionChanged);
    return () => window.removeEventListener(API_SESSION_CHANGED_EVENT, onSessionChanged);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitPending.current) return;
    const normalizedEmail = email.trim().toLowerCase();
    const errors = loginResult.current ? {} : validate(normalizedEmail, password);

    setFieldErrors(errors);
    setErrorMessage("");
    setUnverifiedEmail("");
    setResendMessage("");
    if (Object.keys(errors).length > 0) return;

    submitPending.current = true;
    setIsSubmitting(true);
    const generation = sessionGeneration.current;
    try {
      if (!loginResult.current) {
        const result = await login({ email: normalizedEmail, password, rememberMe });
        if (generation !== sessionGeneration.current) return;
        loginResult.current = result;
        setLoginCompleted(true);
        setPassword("");
      }
      const response = loginResult.current;
      const profile = response.userStatus === "WITHDRAWAL_PENDING" ? undefined : await getAccountProfile({ cache: "no-store" });
      if (generation !== sessionGeneration.current) return;
      const next = new URLSearchParams(window.location.search).get("next");
      router.push(getLoginSuccessDestination(response, next, window.location.origin, profile));
      router.refresh();
    } catch (error) {
      if (generation !== sessionGeneration.current) return;
      if (loginResult.current) {
        if (error instanceof AuthApiError && (error.status === 401 || error.sessionExpired || ["SESSION_CHANGED", "SESSION_INACTIVE"].includes(error.code))) {
          loginResult.current = null;
          setLoginCompleted(false);
          setErrorMessage("로그인 상태가 변경되었습니다. 다시 로그인해 주세요.");
        } else {
          setErrorMessage("로그인은 완료했지만 계정 정보를 불러오지 못했습니다. 다시 확인해 주세요.");
        }
      } else {
        setErrorMessage(getLoginError(error));
        if (error instanceof AuthApiError && error.code === "EMAIL_NOT_VERIFIED") setUnverifiedEmail(normalizedEmail);
      }
    } finally {
      submitPending.current = false;
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!unverifiedEmail || email.trim().toLowerCase() !== unverifiedEmail || resendPending.current) return;
    resendPending.current = true;
    setIsResending(true);
    setResendMessage("");
    try {
      await requestEmailVerification(unverifiedEmail);
      setResendMessage("인증 메일 발송을 요청했습니다. 메일함을 확인해 주세요.");
    } catch (error) {
      setResendMessage(getAuthErrorMessage(error, "email-verification-request"));
    } finally {
      resendPending.current = false;
      setIsResending(false);
    }
  };

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#101419] md:p-8">
      <PageHeading title="로그인" description={loginCompleted ? "계정 정보를 확인해 주세요." : "이메일과 비밀번호를 입력해 주세요."} />
      <form
        className="mt-6 flex flex-col gap-5"
        noValidate
        onSubmit={handleSubmit}
      >
        <label className="flex flex-col gap-2" htmlFor="login-email">
          <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            이메일
          </span>
          <span
            className={`flex h-12 items-center gap-3 rounded-[10px] border bg-white px-4 transition focus-within:border-mint-500 focus-within:ring-2 focus-within:ring-mint-500/15 dark:bg-[#0b0f13] ${fieldErrors.email ? "border-red-500" : "border-zinc-200 dark:border-zinc-700"}`}
          >
            <Mail
              className="h-5 w-5 shrink-0 text-zinc-400"
              strokeWidth={1.8}
            />
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={320}
              disabled={isSubmitting || loginCompleted}
              value={email}
              onChange={(event) => { setEmail(event.target.value); setUnverifiedEmail(""); setResendMessage(""); }}
              placeholder="example@email.com"
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={
                fieldErrors.email ? "login-email-error" : undefined
              }
              className="auth-autofill h-full min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:text-zinc-400 disabled:opacity-70 dark:placeholder:text-zinc-600"
            />
          </span>
          {fieldErrors.email ? (
            <span
              id="login-email-error"
              className="text-[13px] font-semibold text-red-600 dark:text-red-400"
            >
              {fieldErrors.email}
            </span>
          ) : null}
        </label>

        <label className="flex flex-col gap-2" htmlFor="login-password">
          <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
            비밀번호
          </span>
          <span
            className={`flex h-12 items-center gap-3 rounded-[10px] border bg-white px-4 transition focus-within:border-mint-500 focus-within:ring-2 focus-within:ring-mint-500/15 dark:bg-[#0b0f13] ${fieldErrors.password ? "border-red-500" : "border-zinc-200 dark:border-zinc-700"}`}
          >
            <LockKeyhole
              className="h-5 w-5 shrink-0 text-zinc-400"
              strokeWidth={1.8}
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              disabled={isSubmitting || loginCompleted}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="비밀번호를 입력해 주세요"
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? "login-password-error" : undefined
              }
              className="auth-autofill h-full min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:text-zinc-400 disabled:opacity-70 dark:placeholder:text-zinc-600"
            />
            <button
              type="button"
              disabled={isSubmitting || loginCompleted}
              onClick={() => setShowPassword((value) => !value)}
              className="rounded-md p-1 text-zinc-400 hover:text-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 dark:hover:text-zinc-200"
              aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5" />
              ) : (
                <Eye className="h-5 w-5" />
              )}
            </button>
          </span>
          {fieldErrors.password ? (
            <span
              id="login-password-error"
              className="text-[13px] font-semibold text-red-600 dark:text-red-400"
            >
              {fieldErrors.password}
            </span>
          ) : null}
        </label>

        <div className="-mb-2 -mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            <input type="checkbox" checked={rememberMe} disabled={isSubmitting || loginCompleted} onChange={(event) => setRememberMe(event.target.checked)} className="peer sr-only" />
            <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-mint-500 bg-white text-mint-500 peer-checked:[&>svg]:block peer-focus-visible:ring-2 peer-focus-visible:ring-mint-500 peer-focus-visible:ring-offset-2 dark:bg-zinc-900 dark:peer-focus-visible:ring-offset-zinc-900">
              <Check className="hidden h-3 w-3" strokeWidth={4} />
            </span>
            로그인 상태 유지
          </label>
          <Link
            href="/auth/password-reset"
            className="text-sm font-bold text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
          >
            비밀번호를 잊으셨나요?
          </Link>
        </div>

        {errorMessage ? (
          <div className="rounded-[10px] bg-zinc-50 px-4 py-3 dark:bg-zinc-900/60">
            <ApiNotice title={errorMessage} />
            {unverifiedEmail && email.trim().toLowerCase() === unverifiedEmail ? <div className="ml-[26px] mt-2"><button type="button" onClick={() => void handleResend()} disabled={isResending || isSubmitting} className="text-sm font-bold text-mint-700 underline underline-offset-4 disabled:opacity-50 dark:text-mint-400">{isResending ? "요청 중" : "인증 메일 다시 요청"}</button><p role="status" className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">{resendMessage}</p></div> : null}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex h-12 items-center justify-center gap-2 rounded-[10px] bg-mint-500 px-6 text-base font-extrabold text-white transition hover:bg-mint-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-500 dark:disabled:bg-zinc-800"
        >
          {isSubmitting ? (
            <LoaderCircle className="h-5 w-5 animate-spin" />
          ) : null}
          {isSubmitting ? (loginCompleted ? "계정 확인 중" : "로그인 중") : loginCompleted ? "계정 다시 확인" : "로그인"}
        </button>
      </form>

      <div className="mt-5 flex items-center gap-4 text-sm font-medium text-zinc-500 dark:text-zinc-400">
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
        또는
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
      </div>
      <p className="mt-4 text-center text-sm font-medium text-zinc-500 dark:text-zinc-400">
        계정이 없나요?{" "}
        <Link
          href="/auth/signup"
          className="font-extrabold text-mint-600 hover:text-mint-500 dark:text-mint-400"
        >
          회원가입
        </Link>
      </p>
    </section>
  );
}
