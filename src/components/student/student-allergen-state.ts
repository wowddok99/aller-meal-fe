import type { StudentAllergenUpdateRequest } from "@/generated/api/member/models";

export type StudentAllergenDraft = StudentAllergenUpdateRequest;
export function toggleStudentAllergen(draft: StudentAllergenDraft, code: number): StudentAllergenDraft {
  return { status: "SET", allergenCodes: draft.allergenCodes.includes(code) ? draft.allergenCodes.filter((value) => value !== code) : [...draft.allergenCodes, code].sort((a, b) => a - b) };
}
export function sameStudentAllergens(left: StudentAllergenDraft, right: StudentAllergenDraft) {
  return left.status === right.status && left.allergenCodes.length === right.allergenCodes.length && left.allergenCodes.every((code) => right.allergenCodes.includes(code));
}
export function getStudentAllergenInput(draft: StudentAllergenDraft, availableCodes: number[]): StudentAllergenUpdateRequest | undefined {
  if (availableCodes.length === 0 || draft.status === "UNSET") return undefined;
  if (draft.status === "NONE") return draft.allergenCodes.length === 0 ? { status: "NONE", allergenCodes: [] } : undefined;
  if (draft.status !== "SET" || draft.allergenCodes.length === 0 || !draft.allergenCodes.every((code) => availableCodes.includes(code))) return undefined;
  return { status: "SET", allergenCodes: [...draft.allergenCodes].sort((a, b) => a - b) };
}
