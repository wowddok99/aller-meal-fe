import {
  getStudentProfile as requestProfile, saveStudentSchool as requestSchool,
  getStudentAllergens as requestAllergens, replaceStudentAllergens as requestReplaceAllergens,
  getStudentNotificationPreference as requestPreference, updateStudentNotificationPreference as requestUpdatePreference,
  getStudentTodayMeal as requestToday, getStudentDailyMeal as requestDaily, getStudentWeeklyMeals as requestWeekly,
  getStudentNotificationHistory as requestHistory,
  updateAccountProfile as requestAccountProfileUpdate,
} from "@/generated/api/member";
import type {
  StudentProfileResponse, StudentSchoolUpdateRequest, StudentAllergenResponse, StudentAllergenUpdateRequest,
  StudentNotificationPreferenceResponse, StudentNotificationPreferenceUpdateRequest,
  StudentMealQueryResponse, StudentMealResponse, StudentMealItemResponse,
  AccountProfileResponse,
} from "@/generated/api/member/models";
import { ApiClientError } from "@/shared/api/api-client-error";
import type { ApiRequestOptions } from "@/shared/api/orval-mutator";
import type { NotificationHistory, NotificationHistoryItem, PersonalizedMealMode } from "./member-api";

export type StudentProfile = StudentProfileResponse;
export type StudentAllergens = StudentAllergenResponse;
export type StudentNotificationPreference = StudentNotificationPreferenceResponse;
/** UI model preserves nullable metadata returned by the existing history serializer. */
export type StudentNotificationHistory = Omit<NotificationHistory, "notifications"> & {
  notifications: Array<Omit<NotificationHistoryItem, "sentAt" | "failureCode"> & { sentAt?: string | null; failureCode?: string | null }>;
};
export type StudentMealItem = Required<StudentMealItemResponse>;
export type StudentMeal = Required<Omit<StudentMealResponse, "items" | "origins">> & Pick<StudentMealResponse, "origins"> & { items: StudentMealItem[] };
/** UI model: no retry hint (absent/null) is distinct from a server-provided zero. */
export type StudentMealQuery = Required<Omit<StudentMealQueryResponse, "meals" | "pendingTargets" | "retryAfterSeconds">> & {
  retryAfterSeconds?: number | null;
  meals: StudentMeal[];
  pendingTargets: Array<{ mealDate: string; mealType: string }>;
};

export class StudentApiError extends ApiClientError {
  constructor(status: number, message: string, code: string, source?: ApiClientError) {
    super({ status, message, code, sessionExpired: source?.sessionExpired, traceId: source?.traceId, details: source?.details });
    this.name = "StudentApiError";
  }
}

const messages: Record<string, string> = {
  STUDENT_SCHOOL_NOT_SET: "학교가 설정되지 않았습니다. 학교를 선택해 주세요.",
  STUDENT_ACCESS_REQUIRED: "학생 계정에서 이용할 수 있습니다.",
  STUDENT_ALLERGEN_SETUP_REQUIRED: "먼저 알레르기 기준을 설정해 주세요.",
  ACCOUNT_WITHDRAWAL_PENDING: "회원 탈퇴가 예약되어 있습니다. 탈퇴 예약 상태를 확인해 주세요.",
  EMAIL_NOT_VERIFIED: "이메일 인증을 완료해 주세요.",
  ACCOUNT_SUSPENDED: "이용이 제한된 계정입니다.",
  UNAUTHORIZED: "로그인 상태를 확인할 수 없습니다. 다시 로그인해 주세요.",
  MUTATION_RESULT_UNKNOWN: "요청 결과를 확인하지 못했습니다. 현재 설정을 다시 확인해 주세요.",
};

function asStudentError(error: unknown, fallback: string, mutation: boolean): StudentApiError {
  if (error instanceof StudentApiError) return error;
  if (error instanceof ApiClientError) {
    // Session coordination and uncertain writes remain owned by the shared mutator.
    const sessionError = error.sessionExpired || error.code.startsWith("SESSION_") || error.code.startsWith("REFRESH_");
    const message = messages[error.code] ?? (sessionError ? error.message : fallback);
    return new StudentApiError(error.status, message, error.code, error);
  }
  return new StudentApiError(0, mutation ? messages.MUTATION_RESULT_UNKNOWN : fallback, mutation ? "MUTATION_RESULT_UNKNOWN" : "REQUEST_FAILED");
}

async function checked<T>(request: () => Promise<unknown>, valid: (response: unknown) => response is T, fallback: string, mutation = false): Promise<T> {
  try {
    const response = await request();
    if (!valid(response)) {
      throw new StudentApiError(0, mutation ? messages.MUTATION_RESULT_UNKNOWN : "응답 정보를 확인하지 못했습니다. 다시 시도해 주세요.", mutation ? "MUTATION_RESULT_UNKNOWN" : "INVALID_RESPONSE");
    }
    return response;
  } catch (error) { throw asStudentError(error, fallback, mutation); }
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const nullableText = (value: unknown) => value === null || text(value);
const integer = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const status = (value: unknown) => value === "UNSET" || value === "NONE" || value === "SET";
const codes = (value: unknown): value is number[] => Array.isArray(value) && value.every((code) => integer(code) && code > 0) && new Set(value).size === value.length;

function validProfile(value: unknown): value is StudentProfile {
  if (!record(value)) return false;
  if (value.school === null) return value.version === null;
  return record(value.school) && [value.school.id, value.school.name, value.school.region, value.school.address].every(text) && integer(value.version);
}

function validAllergens(value: unknown): value is StudentAllergens {
  return record(value) && status(value.status) && codes(value.allergenCodes) && nullableText(value.updatedAt) &&
    (value.status === "SET" ? value.allergenCodes.length > 0 : value.allergenCodes.length === 0);
}

function validPreference(value: unknown): value is StudentNotificationPreference {
  return record(value) && typeof value.emailEnabled === "boolean" && typeof value.notificationTime === "string" &&
    /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value.notificationTime) && value.timezone === "Asia/Seoul" && nullableText(value.updatedAt);
}

function validMealItem(value: unknown, unset: boolean): value is StudentMealItem {
  return record(value) && text(value.name) && typeof value.rawText === "string" && integer(value.displayOrder) && text(value.labelingStatus) &&
    (unset ? value.riskLevel === null : text(value.riskLevel)) && codes(value.matchedAllergenCodes);
}

function validMeal(value: unknown, unset: boolean): value is StudentMeal {
  if (!record(value) || ![value.mealId, value.mealDate, value.mealType, value.sourceReceivedAt, value.labelingStatus].every(text) ||
    typeof value.nutritionInfo !== "string" || typeof value.originInfo !== "string" ||
    !(unset ? value.riskLevel === null && value.riskVersion === null : text(value.riskLevel) && text(value.riskVersion)) ||
    !Array.isArray(value.items) || !value.items.every((item) => validMealItem(item, unset))) return false;
  return value.origins === undefined || value.origins === null || (Array.isArray(value.origins) && value.origins.every((origin) =>
    record(origin) && typeof origin.origin === "string" && Array.isArray(origin.ingredients) && origin.ingredients.every((ingredient) => typeof ingredient === "string")));
}

function validMeals(value: unknown): value is StudentMealQuery {
  return record(value) && text(value.schoolId) && integer(value.profileVersion) && status(value.allergenStatus) &&
    [value.rangeStart, value.rangeEnd, value.collectionStatus].every(text) &&
    (value.retryAfterSeconds === undefined || value.retryAfterSeconds === null || integer(value.retryAfterSeconds)) &&
    Array.isArray(value.meals) && value.meals.every((meal) => validMeal(meal, value.allergenStatus === "UNSET")) &&
    Array.isArray(value.pendingTargets) && value.pendingTargets.every((target) => record(target) && text(target.mealDate) && text(target.mealType));
}

function validHistory(value: unknown): value is StudentNotificationHistory {
  return record(value) && integer(value.page) && value.page > 0 && integer(value.pageSize) && value.pageSize > 0 && integer(value.totalCount) &&
    Array.isArray(value.notifications) && value.notifications.every((item) => record(item) &&
      [item.notificationId, item.notificationDate, item.channel, item.reason, item.status, item.createdAt, item.updatedAt].every(text) &&
      integer(item.attemptCount) && (item.sentAt === undefined || nullableText(item.sentAt)) && (item.failureCode === undefined || nullableText(item.failureCode)));
}

export function getStudentProfile(options?: ApiRequestOptions): Promise<StudentProfile> {
  return checked(() => requestProfile(options), validProfile, "학교 설정을 불러오지 못했습니다.");
}
export function updateStudentDisplayName(displayName: string, options?: ApiRequestOptions): Promise<AccountProfileResponse> {
  return checked(() => requestAccountProfileUpdate({ displayName }, options), (value): value is AccountProfileResponse =>
    record(value) && value.displayName === displayName.trim() && text(value.email) &&
    (value.userStatus === "ACTIVE" || value.userStatus === "WITHDRAWAL_PENDING") && (value.role === "MEMBER" || value.role === "ADMIN") &&
    (value.usageType === null || value.usageType === "STUDENT" || value.usageType === "PARENT"), "닉네임 변경 요청을 처리하지 못했습니다.", true);
}
export function saveStudentSchool(input: StudentSchoolUpdateRequest, options?: ApiRequestOptions): Promise<StudentProfile> {
  return checked(() => requestSchool(input, options), (value): value is StudentProfile => validProfile(value) && value.school?.id === input.schoolId, "학교 설정 요청을 처리하지 못했습니다.", true);
}
export function getStudentAllergens(options?: ApiRequestOptions): Promise<StudentAllergens> {
  return checked(() => requestAllergens(options), validAllergens, "본인 알레르기 설정을 불러오지 못했습니다.");
}
export function replaceStudentAllergens(input: StudentAllergenUpdateRequest, options?: ApiRequestOptions): Promise<StudentAllergens> {
  return checked(() => requestReplaceAllergens(input, options), validAllergens, "본인 알레르기 설정 요청을 처리하지 못했습니다.", true);
}
export function getStudentNotificationPreference(options?: ApiRequestOptions): Promise<StudentNotificationPreference> {
  return checked(() => requestPreference(options), validPreference, "이메일 알림 설정을 불러오지 못했습니다.");
}
export function updateStudentNotificationPreference(input: StudentNotificationPreferenceUpdateRequest, options?: ApiRequestOptions): Promise<StudentNotificationPreference> {
  return checked(() => requestUpdatePreference(input, options), validPreference, "이메일 알림 설정 요청을 처리하지 못했습니다.", true);
}
export function getStudentMeals(mode: PersonalizedMealMode, date: string, options?: ApiRequestOptions): Promise<StudentMealQuery> {
  return checked(() => mode === "today" ? requestToday(options) : mode === "daily" ? requestDaily(date, options) : requestWeekly({ date }, options), validMeals, "우리 학교 급식을 불러오지 못했습니다.");
}
export function getStudentNotificationHistory(page = 1, pageSize = 20, options?: ApiRequestOptions): Promise<StudentNotificationHistory> {
  return checked(() => requestHistory({ page, pageSize }, options), validHistory, "본인 알림 이력을 불러오지 못했습니다.");
}
