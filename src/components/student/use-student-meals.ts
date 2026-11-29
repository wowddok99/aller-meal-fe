"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PersonalizedMealMode } from "@/lib/member-api";
import { getStudentMeals, StudentApiError, type StudentMealQuery } from "@/lib/student-api";

type State = { status: "loading" } | { status: "error"; error: unknown } | { status: "ready"; data: StudentMealQuery };

export function useStudentMeals({ schoolId, version, mode, date }: { schoolId: string; version: number; mode: PersonalizedMealMode; date: string }) {
  const scope = `${schoolId}:${version}:${mode}:${date}`;
  const [result, setResult] = useState<{ scope: string; state: State }>({ scope, state: { status: "loading" } });
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    const current = ++generation.current;
    controller.current?.abort();
    controller.current = new AbortController();
    setResult({ scope, state: { status: "loading" } });
    try {
      const data = await getStudentMeals(mode, date, { signal: controller.current.signal });
      if (current !== generation.current) return;
      if (data.schoolId !== schoolId || data.profileVersion !== version) {
        throw new StudentApiError(0, "학교나 알레르기 설정이 변경되었습니다. 현재 설정을 다시 확인해 주세요.", "STUDENT_CONTEXT_CHANGED");
      }
      setResult({ scope, state: { status: "ready", data } });
    } catch (error) {
      if (current === generation.current) setResult({ scope, state: { status: "error", error } });
    }
  }, [schoolId, version, mode, date, scope]);
  useEffect(() => {
    void load();
    return () => { generation.current += 1; controller.current?.abort(); };
  }, [load]);
  return { state: result.scope === scope ? result.state : { status: "loading" } as State, load };
}
