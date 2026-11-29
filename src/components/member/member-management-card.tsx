import { Bell, ChevronRight, History, ShieldCheck, Utensils } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { GuardedLink } from "./guarded-link";

type MemberManagementCardProps = {
  label: string;
  name: string;
  context: string;
  menu: ReactNode;
  links: {
    meals: string;
    allergens: string;
    notificationSettings: string;
    notificationHistory: string;
  };
  mealLabel: string;
  mealDescription: string;
  guarded?: boolean;
};

export function MemberManagementCard({
  label, name, context, menu, links, mealLabel, mealDescription, guarded,
}: MemberManagementCardProps) {
  const RowLink = guarded ? GuardedLink : Link;
  const rows = [
    { href: links.meals, title: mealLabel, description: mealDescription, icon: Utensils },
    { href: links.allergens, title: "알레르기", description: "등록한 알레르기 항목을 관리합니다.", icon: ShieldCheck },
    { href: links.notificationSettings, title: "알림 설정", description: "급식 알림 수신 방식을 관리합니다.", icon: Bell },
    { href: links.notificationHistory, title: "알림 이력", description: "급식 알림 발송 결과를 확인합니다.", icon: History },
  ];

  return (
    <section aria-label={label} className="overflow-visible rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-[#101419]">
      <div className="flex items-center justify-between gap-4 border-b border-zinc-200 px-5 py-5 dark:border-zinc-800">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-extrabold">{name}</h2>
          <p className="mt-0.5 break-words text-sm font-semibold text-zinc-500 dark:text-zinc-400">{context}</p>
        </div>
        {menu}
      </div>
      <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {rows.map(({ href, title, description, icon: Icon }) => (
          <RowLink key={href} href={href} className="group flex min-h-20 items-center gap-3 px-5 py-4 transition-colors hover:bg-mint-50/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint-500 dark:hover:bg-mint-950/10">
            <Icon className="h-5 w-5 shrink-0 text-mint-600 dark:text-mint-300" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h3 className="font-extrabold">{title}</h3>
              <p className="mt-1 text-sm font-medium text-zinc-500 dark:text-zinc-400">{description}</p>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-mint-600 dark:group-hover:text-mint-300" aria-hidden="true" />
          </RowLink>
        ))}
      </div>
    </section>
  );
}
