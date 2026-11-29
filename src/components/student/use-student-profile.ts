"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getStudentProfile, type StudentProfile } from "@/lib/student-api";

type State = { status: "loading" } | { status: "error"; error: unknown } | { status: "ready"; profile: StudentProfile };

export function useStudentProfile() {
  const [state, setState] = useState<State>({ status: "loading" });
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    const current = ++generation.current;
    controller.current?.abort();
    controller.current = new AbortController();
    setState({ status: "loading" });
    try {
      const profile = await getStudentProfile({ signal: controller.current.signal });
      if (current === generation.current) setState({ status: "ready", profile });
    } catch (error) {
      if (current === generation.current) setState({ status: "error", error });
    }
  }, []);
  const commit = useCallback((profile: StudentProfile) => {
    generation.current += 1;
    controller.current?.abort();
    setState({ status: "ready", profile });
  }, []);
  useEffect(() => {
    void load();
    return () => { generation.current += 1; controller.current?.abort(); };
  }, [load]);
  return { state, load, commit };
}
