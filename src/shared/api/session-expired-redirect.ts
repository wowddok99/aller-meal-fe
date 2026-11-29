export function getSessionExpiredLoginUrl({
  pathname,
  search,
  hash,
}: Pick<Location, "pathname" | "search" | "hash">) {
  const next = `${pathname}${search}${hash}`;
  return `/auth/login?next=${encodeURIComponent(next)}`;
}

/** Only internal paths may be passed to the router after authentication. */
export function getSafeLoginDestination(next: string | null | undefined, origin: string, fallback = "/children") {
  if (!next?.startsWith("/") || next.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(next)) return fallback;
  try {
    const url = new URL(next, origin);
    const path = decodeURIComponent(url.pathname);
    if (url.origin !== new URL(origin).origin || path.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(path)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
import type { LoginResponse } from "@/generated/api/public/models";
import type { AccountProfileResponse } from "@/generated/api/member/models";
import { getConfirmedAccountAccess, getPersonalMealNavigation } from "@/shared/account/account-access-policy";


/** Navigation only: protected APIs continue to enforce account status and ownership. */
export function getLoginSuccessDestination(response: Pick<LoginResponse, "userStatus">, next: string | null | undefined, origin: string, profile?: AccountProfileResponse) {
  if (response.userStatus === "WITHDRAWAL_PENDING" || profile?.userStatus === "WITHDRAWAL_PENDING") return "/account/withdrawal";
  if (!profile) throw new Error("Account profile must be confirmed before navigation.");
  getConfirmedAccountAccess(profile);
  const personal = getPersonalMealNavigation(true, profile);
  if (!personal) throw new Error("Account usage type must be confirmed before navigation.");
  return getSafeLoginDestination(next, origin, personal.href);
}
