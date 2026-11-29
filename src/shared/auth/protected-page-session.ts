import { getSafeLoginDestination } from "@/shared/api/session-expired-redirect";

export function isProtectedDataPagePath(pathname: string) {
  return ["/children", "/admin", "/student"].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isProtectedPagePath(pathname: string) {
  return isProtectedDataPagePath(pathname) || pathname === "/account" || pathname.startsWith("/account/");
}

export function keepProtectedPageOnExpiry(pathname: string, event: Event) {
  return isProtectedDataPagePath(pathname) && event instanceof CustomEvent && event.detail === "protected-request";
}

export function getProtectedRestoreDestination(value: string | string[] | undefined) {
  const destination = getSafeLoginDestination(typeof value === "string" ? value : undefined, "http://localhost");
  return isProtectedDataPagePath(new URL(destination, "http://localhost").pathname) ? destination : "/children";
}
