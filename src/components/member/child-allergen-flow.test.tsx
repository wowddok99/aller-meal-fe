import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { MemberApiError, type ChildAllergenStatus, type PersonalizedMealQuery } from "@/lib/member-api";
import { AllergenNoneOption, AllergenOptions, AllergenSelectionSummary } from "./allergen-selection";
import { ChildAllergenSettings } from "./child-allergen-settings";
import { ChildNotificationPreferenceForm } from "./child-notification-preference-form";
import { ChildPersonalizedMeals } from "./child-personalized-meals";
import { MemberSettingsActions } from "./member-settings-actions";
import { NotificationAllergenRequirement, NotificationPreferenceFields, NotificationPreferenceFooter, NotificationPreferencePanel } from "./notification-preference-panel";

const test = vi.hoisted(() => ({
  query: "date=2026-11-28&mode=daily", index: 0, slots: [] as unknown[], effects: [] as Array<() => void | (() => void)>,
  getChild: vi.fn(), getSchool: vi.fn(), getAllergens: vi.fn(), getChildAllergens: vi.fn(),
  getPersonalizedMeals: vi.fn(), getPreference: vi.fn(), replaceAllergens: vi.fn(),
  updatePreference: vi.fn(), navigate: vi.fn(),
}));

vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useState: (initial: unknown) => {
    const index = test.index++;
    if (!(index in test.slots)) test.slots[index] = typeof initial === "function" ? initial() : initial;
    return [test.slots[index], (value: unknown) => {
      test.slots[index] = typeof value === "function" ? value(test.slots[index]) : value;
    }];
  },
  useRef: (initial: unknown) => {
    const index = test.index++;
    if (!(index in test.slots)) test.slots[index] = { current: initial };
    return test.slots[index];
  },
  useCallback: (callback: unknown) => callback,
  useMemo: (callback: () => unknown) => callback(),
  useEffect: (effect: () => void | (() => void)) => { test.effects.push(effect); },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: test.navigate, replace: vi.fn() }),
  usePathname: () => "/children/child-1/meals",
  useSearchParams: () => new URLSearchParams(test.query),
}));
vi.mock("@/lib/member-api", async (original) => ({
  ...await original<typeof import("@/lib/member-api")>(),
  getChild: test.getChild, getSchool: test.getSchool, getAllergens: test.getAllergens,
  getChildAllergens: test.getChildAllergens, getPersonalizedMeals: test.getPersonalizedMeals,
  getChildNotificationPreference: test.getPreference, replaceChildAllergens: test.replaceAllergens,
  updateChildNotificationPreference: test.updatePreference,
}));
vi.mock("@/components/success-toast", () => ({
  SuccessToast: () => null, useSuccessToast: () => ({ notice: null, notify: vi.fn() }),
}));
vi.mock("./mutation-recovery", () => ({
  useMutationRecovery: () => ({ unknown: false, isBlocked: () => false, markUnknown: vi.fn() }),
}));
vi.mock("./edit-navigation-guard", () => ({
  useUnsavedChangesGuard: () => ({ runTerminalExit: (callback: () => void) => callback() }),
  useEditNavigation: () => ({ isBlocked: () => false }),
}));

const childId = "child-1";
const preference = { childId, emailEnabled: false, notificationTime: "08:30:00", timezone: "Asia/Seoul", updatedAt: "2026-11-28T09:00:00Z" };
const expand = [AllergenNoneOption, AllergenOptions, AllergenSelectionSummary, MemberSettingsActions, NotificationAllergenRequirement, NotificationPreferenceFields, NotificationPreferenceFooter, NotificationPreferencePanel];
type Element = ReactElement<Record<string, unknown>>;
function nodes(node: ReactNode): Element[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  if (expand.some((component) => component === node.type)) return nodes((node.type as (props: unknown) => ReactNode)(node.props));
  return [node as Element, ...nodes(node.props.children)];
}

function render(component: () => ReactNode) { test.index = 0; return component(); }
function find(component: () => ReactNode, predicate: (node: Element) => boolean) {
  const result = nodes(render(component)).find(predicate);
  if (!result) throw new Error("Expected child form control");
  return result;
}
function fire(node: Element, event = "onClick", value?: unknown) {
  (node.props[event] as (value?: unknown) => void)(value);
}
async function settle() { for (let index = 0; index < 10; index++) await Promise.resolve(); }
async function load(component: () => ReactNode) {
  render(component);
  for (const effect of test.effects.splice(0)) effect();
  await settle();
}

const settings = () => ChildAllergenSettings({ childId });
const notifications = () => ChildNotificationPreferenceForm({ childId });
const saveButton = (component: () => ReactNode) => find(component, (node) => node.type === "button" && Array.isArray(node.props.children) && node.props.children.includes("저장"));
const emailSwitch = () => find(notifications, (node) => node.props.role === "switch");
const meals = () => {
  const view = ChildPersonalizedMeals({ childId });
  const content = view.props.children as ReactElement<{ childId: string }>;
  return (content.type as (props: { childId: string }) => ReactNode)(content.props);
};

beforeEach(() => {
  test.query = "date=2026-11-28&mode=daily"; test.index = 0; test.slots = []; test.effects = []; vi.resetAllMocks();
  test.getChild.mockResolvedValue({ id: childId, name: "자녀", grade: 3, classNumber: 1, schoolId: "school-1", version: 1 });
  test.getSchool.mockResolvedValue({ name: "학교" });
  test.getAllergens.mockResolvedValue([{ code: 1, name: "난류" }]);
  test.getChildAllergens.mockResolvedValue({ childId, status: "UNSET", allergenCodes: [] });
  test.getPreference.mockResolvedValue(preference);
});

it("requires an explicit none selection to save an empty list", async () => {
  test.replaceAllergens.mockResolvedValue({ childId, status: "NONE", allergenCodes: [] });
  await load(settings);
  const option = (label: string) => find(settings, (node) => node.type === "input" && node.props["aria-label"] === label);
  fire(option("난류"), "onChange");
  fire(find(settings, (node) => node.type === "button" && node.props.children === "선택 해제"));
  expect(saveButton(settings).props.disabled).toBe(true);
  fire(saveButton(settings));
  expect(test.replaceAllergens).not.toHaveBeenCalled();

  fire(option("알레르기 없음"), "onChange");
  expect(saveButton(settings).props.disabled).toBe(false);
  fire(saveButton(settings));
  await settle();
  expect(test.replaceAllergens).toHaveBeenCalledWith(childId, { status: "NONE", allergenCodes: [] }, { mutationErrorDisplay: "local" });
});

it.each([
  ["UNSET", "알레르기 기준을 설정하면 메뉴별 위험 여부를 확인할 수 있습니다.", false],
  [undefined, "알레르기 기준을 확인하지 못했습니다.", false],
  ["NONE", "알레르기 기준 수정", true],
] as const)("renders menus and collection progress with status %s", async (allergenStatus, message, showRisk) => {
  const query: PersonalizedMealQuery = {
    childId, schoolId: "school-1", profileVersion: 1, rangeStart: "2026-11-28", rangeEnd: "2026-11-28",
    allergenStatus, collectionStatus: "COLLECTING", retryAfterSeconds: 3, pendingTargets: [],
    meals: [{ mealId: "meal-1", mealDate: "2026-11-28", mealType: "LUNCH", sourceReceivedAt: "", labelingStatus: "READY", nutritionInfo: "", originInfo: "", riskLevel: "SAFE", riskVersion: "", items: [{ name: "자녀 급식 메뉴", rawText: "", displayOrder: 1, labelingStatus: "READY", riskLevel: "SAFE", matchedAllergenCodes: [] }] }],
  };
  test.getPersonalizedMeals.mockResolvedValue(query);
  await load(meals);
  const markup = renderToStaticMarkup(render(meals));
  expect(markup).toContain(message);
  expect(markup).toContain("자녀 급식 메뉴");
  expect(markup).toContain("급식 정보를 준비 중입니다.");
  expect(markup.includes("알레르기 위험")).toBe(showRisk);
  expect(markup.includes("md:grid-cols-3")).toBe(showRisk);
});

it("keeps an unknown collection state distinct from an empty result", async () => {
  test.getPersonalizedMeals.mockResolvedValue({
    childId, schoolId: "school-1", profileVersion: 1, rangeStart: "2026-11-28", rangeEnd: "2026-11-28",
    allergenStatus: "NONE", collectionStatus: "UNKNOWN", retryAfterSeconds: 0, pendingTargets: [], meals: [],
  });
  await load(meals);
  const markup = renderToStaticMarkup(render(meals));
  expect(markup).toContain("급식 수집 상태를 확인하지 못했습니다.");
  expect(markup).toContain("다시 확인");
  expect(markup).not.toContain("조회된 급식이 없습니다");
  expect(markup).toContain("조회 전");
});

it.each([false, true])("blocks new enabling with unset or unverifiable criteria (failed = %s)", async (failed) => {
  if (failed) test.getChildAllergens.mockRejectedValue(new Error("unavailable"));
  await load(notifications);
  expect(emailSwitch().props.disabled).toBe(true);
  fire(emailSwitch());
  fire(saveButton(notifications));
  expect(test.updatePreference).not.toHaveBeenCalled();
  expect(renderToStaticMarkup(render(notifications))).toContain(failed ? "알레르기 기준을 확인하지 못했습니다." : "알레르기 기준을 설정한 뒤 알림을 받을 수 있습니다.");
});

it("allows enabling after explicit none but prevents replay if the server reports unset", async () => {
  test.getChildAllergens.mockResolvedValue({ childId, status: "NONE" satisfies ChildAllergenStatus, allergenCodes: [] });
  test.updatePreference.mockRejectedValue(new MemberApiError(409, "설정이 필요합니다.", "CHILD_ALLERGEN_SETUP_REQUIRED"));
  await load(notifications);
  expect(emailSwitch().props.disabled).toBe(false);
  fire(emailSwitch());
  fire(saveButton(notifications));
  await settle();
  const markup = renderToStaticMarkup(render(notifications));
  expect(markup).toContain("먼저 자녀의 알레르기 기준을 설정해 주세요.");
  expect(emailSwitch().props["aria-checked"]).toBe(false);
  expect(emailSwitch().props.disabled).toBe(true);
  expect(saveButton(notifications).props.disabled).toBe(true);
  fire(saveButton(notifications));
  expect(test.updatePreference).toHaveBeenCalledOnce();
});

it.each([true, false])("preserves the ability to change or turn off an enabled legacy preference (%s)", async (emailEnabled) => {
  test.getPreference.mockResolvedValue({ ...preference, emailEnabled: true });
  test.updatePreference.mockResolvedValue({ ...preference, emailEnabled, notificationTime: "09:00:00" });
  await load(notifications);
  expect(renderToStaticMarkup(render(notifications))).toContain("알레르기 기준을 설정하면 켜둔 알림을 받을 수 있습니다.");
  expect(emailSwitch().props.disabled).toBe(false);
  fire(find(notifications, (node) => node.type === "input" && node.props.type === "time"), "onChange", { target: { value: "09:00" } });
  if (!emailEnabled) fire(emailSwitch());
  fire(saveButton(notifications));
  await settle();
  expect(test.updatePreference).toHaveBeenCalledWith(childId, { emailEnabled, notificationTime: "09:00:00", timezone: "Asia/Seoul" }, { mutationErrorDisplay: "local" });
});

it("retries once when the child profile and meal versions differ", async () => {
  const result = { childId, schoolId: "school-1", profileVersion: 2, rangeStart: "2026-11-28", rangeEnd: "2026-11-28", allergenStatus: "NONE", collectionStatus: "READY", retryAfterSeconds: 0, pendingTargets: [], meals: [] };
  test.getPersonalizedMeals.mockResolvedValue(result);
  test.getChild.mockResolvedValueOnce({ id: childId, name: "자녀", grade: 3, classNumber: 1, schoolId: "school-1", version: 1 }).mockResolvedValue({ id: childId, name: "자녀", grade: 3, classNumber: 1, schoolId: "school-1", version: 2 });
  await load(meals);
  expect(test.getPersonalizedMeals).toHaveBeenCalledTimes(2);
  expect(renderToStaticMarkup(render(meals))).toContain("조회된 급식이 없습니다");
});

it("shows a retry when matching child context cannot be established", async () => {
  test.getPersonalizedMeals.mockResolvedValue({ childId, schoolId: "school-1", profileVersion: 2, rangeStart: "2026-11-28", rangeEnd: "2026-11-28", allergenStatus: "NONE", collectionStatus: "READY", retryAfterSeconds: 0, pendingTargets: [], meals: [] });
  await load(meals);
  const markup = renderToStaticMarkup(render(meals));
  expect(test.getPersonalizedMeals).toHaveBeenCalledTimes(2);
  expect(markup).toContain("학교나 알레르기 설정을 확인하지 못했습니다.");
  expect(markup).toContain("다시 시도");
});

it("hides the previous result immediately when the date changes", async () => {
  test.getPersonalizedMeals.mockResolvedValue({ childId, schoolId: "school-1", profileVersion: 1, rangeStart: "2026-11-28", rangeEnd: "2026-11-28", allergenStatus: "NONE", collectionStatus: "READY", retryAfterSeconds: 0, pendingTargets: [], meals: [] });
  await load(meals);
  expect(renderToStaticMarkup(render(meals))).toContain("조회된 급식이 없습니다");
  test.query = "date=2026-11-29&mode=daily";
  const markup = renderToStaticMarkup(render(meals));
  expect(markup).not.toContain("조회된 급식이 없습니다");
  expect(markup).toContain("자녀 급식을 불러오고 있습니다.");
});

it("hides previously displayed results during a same-date recheck", async () => {
  const query = { childId, schoolId: "school-1", profileVersion: 1, rangeStart: "2026-11-28", rangeEnd: "2026-11-28", allergenStatus: "NONE", collectionStatus: "READY", retryAfterSeconds: 0, pendingTargets: [], meals: [] };
  test.getPersonalizedMeals.mockResolvedValue(query);
  await load(meals);
  expect(renderToStaticMarkup(render(meals))).toContain("조회된 급식이 없습니다");
  test.effects = [];
  test.getPersonalizedMeals.mockImplementation(() => new Promise(() => {}));
  render(meals);
  test.effects.splice(0).forEach((effect) => effect());
  const markup = renderToStaticMarkup(render(meals));
  expect(markup).not.toContain("조회된 급식이 없습니다");
  expect(markup).toContain("자녀 급식을 불러오고 있습니다.");
});
