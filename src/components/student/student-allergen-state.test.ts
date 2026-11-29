import { describe, expect, it } from "vitest";
import { getStudentAllergenInput, sameStudentAllergens, toggleStudentAllergen } from "./student-allergen-state";
const unset = { status: "UNSET", allergenCodes: [] } as const;
describe("explicit student allergy decisions", () => {
  it("keeps an untouched UNSET separate from explicit NONE", () => {
    expect(sameStudentAllergens({ ...unset, allergenCodes: [] }, { status: "NONE", allergenCodes: [] })).toBe(false);
    expect(getStudentAllergenInput({ ...unset, allergenCodes: [] }, [1, 7])).toBeUndefined();
    expect(getStudentAllergenInput({ status: "NONE", allergenCodes: [] }, [1, 7])).toEqual({ status: "NONE", allergenCodes: [] });
  });
  it("makes NONE and ingredient selection exclusive and never turns unchecked-all into NONE", () => {
    const selected = toggleStudentAllergen({ status: "NONE", allergenCodes: [] }, 7);
    expect(selected).toEqual({ status: "SET", allergenCodes: [7] });
    const empty = toggleStudentAllergen(selected, 7);
    expect(empty).toEqual({ status: "SET", allergenCodes: [] });
    expect(getStudentAllergenInput(empty, [1, 7])).toBeUndefined();
  });
  it("refuses unknown/lost codes and an unavailable public catalog", () => {
    expect(getStudentAllergenInput({ status: "SET", allergenCodes: [99] }, [1, 7])).toBeUndefined();
    expect(getStudentAllergenInput({ status: "NONE", allergenCodes: [] }, [])).toBeUndefined();
  });
  it("compares code sets without treating server order as an edit", () => {
    expect(sameStudentAllergens({ status: "SET", allergenCodes: [7, 1] }, { status: "SET", allergenCodes: [1, 7] })).toBe(true);
  });
});
