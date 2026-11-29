import { LoaderCircle, School as SchoolIcon, Search } from "lucide-react";
import type { FormEvent, MouseEvent } from "react";
import { ApiNotice } from "@/components/api-notice";
import type { School } from "@/lib/member-api";

export function SchoolSearchField({ value, onChange, onSearch, searching, disabled, maxLength }: {
  value: string;
  onChange: (value: string) => void;
  onSearch: (event: FormEvent | MouseEvent<HTMLButtonElement>) => void;
  searching: boolean;
  disabled: boolean;
  maxLength?: number;
}) {
  return (
    <div className="flex gap-2">
      <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-zinc-300 bg-white px-4 transition focus-within:border-mint-500 focus-within:ring-2 focus-within:ring-mint-500/20 dark:border-zinc-700 dark:bg-[#0b0f13]">
        <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-400" />
        <span className="sr-only">학교명</span>
        <input
          type="search"
          maxLength={maxLength}
          value={value}
          disabled={disabled}
          placeholder="학교명을 입력해 주세요"
          className="h-full min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none disabled:opacity-50"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (!disabled && !searching && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) onSearch(event);
          }}
        />
      </label>
      <button type="button" onClick={onSearch} disabled={disabled || searching} className="h-12 w-16 shrink-0 rounded-[10px] bg-mint-500 px-3 text-sm font-bold text-white transition-colors hover:bg-mint-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-50">
        {searching ? "검색 중" : "검색"}
      </button>
    </div>
  );
}

export function SelectedSchoolField({ name, address, expanded, disabled, onChange }: {
  name: string;
  address?: string;
  expanded: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <div className="mt-2 flex items-center gap-3 rounded-[10px] border border-zinc-300 p-3 dark:border-zinc-700">
      <SchoolIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-400" />
      <div className="min-w-0 flex-1">
        <p className="break-words font-extrabold">{name}</p>
        {address && <p className="break-words text-xs font-medium text-zinc-500 dark:text-zinc-400">{address}</p>}
      </div>
      <button type="button" disabled={disabled} aria-expanded={expanded} onClick={onChange} className="h-10 shrink-0 rounded-[10px] border border-zinc-300 px-4 text-sm font-bold transition-colors hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900">학교 변경</button>
    </div>
  );
}

export function SchoolSearchResults({ schools, selection, selectedId, onSelect, searching, searched, error, disabled, showSchoolCodes }: {
  schools: School[];
  selection: { radioName: string } | "action";
  selectedId?: string;
  onSelect: (school: School) => void;
  searching: boolean;
  searched: boolean;
  error: string;
  disabled: boolean;
  showSchoolCodes?: boolean;
}) {
  if (error) return <div className="rounded-[10px] bg-zinc-50 px-4 py-3 dark:bg-zinc-900/60"><ApiNotice title={error} /></div>;
  if (searching) return <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-zinc-500"><LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />학교를 검색하고 있습니다.</p>;
  if (!schools.length) return searched ? <p role="status" className="py-6 text-center text-sm text-zinc-500">검색 결과가 없습니다. 학교명을 다시 확인해 주세요.</p> : null;

  function schoolDetails(school: School) {
    return (
      <span className="min-w-0 flex-1">
        <span className="block break-words font-extrabold">{school.name}</span>
        <span className="mt-1 block break-words text-sm text-zinc-500 dark:text-zinc-400">{school.address || school.region}</span>
        {showSchoolCodes && <span className="mt-1 block break-words text-xs text-zinc-500 dark:text-zinc-400">NEIS {school.neisSchoolCode} · 교육청 {school.educationOfficeCode}</span>}
      </span>
    );
  }

  if (selection !== "action") {
    return (
      <fieldset className="space-y-2">
        <legend className="sr-only">검색된 학교 선택</legend>
        {schools.map((school) => (
          <label key={school.id} className={`flex items-start gap-3 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-mint-500 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${selectedId === school.id ? "border-mint-500 bg-mint-50 dark:bg-mint-950/20" : "border-zinc-200 hover:border-mint-500 dark:border-zinc-700"}`}>
            <input type="radio" name={selection.radioName} value={school.id} checked={selectedId === school.id} disabled={disabled} onChange={() => onSelect(school)} className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-mint-600 disabled:cursor-not-allowed" />
            {schoolDetails(school)}
          </label>
        ))}
      </fieldset>
    );
  }

  return (
    <ul aria-label="학교 검색 결과" className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {schools.map((school) => (
        <li key={school.id} className="flex items-center gap-3 p-3">
          {schoolDetails(school)}
          <button type="button" aria-label={`${school.name} 선택`} aria-pressed={selectedId === undefined ? undefined : selectedId === school.id} disabled={disabled} onClick={() => onSelect(school)} className={`h-9 shrink-0 rounded-lg border px-4 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500 disabled:cursor-not-allowed disabled:opacity-50 ${selectedId === school.id ? "border-mint-500 bg-mint-50 text-mint-700 dark:bg-mint-950/30 dark:text-mint-300" : "border-zinc-300 text-mint-700 hover:border-mint-500 dark:border-zinc-700 dark:text-mint-300"}`}>
            {selectedId === school.id ? "선택됨" : "선택"}
          </button>
        </li>
      ))}
    </ul>
  );
}
