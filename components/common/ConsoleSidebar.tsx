'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { NAV_ICONS } from '@/components/common/nav-icons';
import type { ManagerNavGroup } from '@/constants/navigation';

interface ConsoleSidebarProps {
  /** 로고가 여는 첫 화면. */
  homeHref: string;
  /** 로고 옆 이름표. */
  badge: string;
  /** 보일 메뉴. 권한은 넘기는 쪽에서 거른다. */
  groups: readonly ManagerNavGroup[];
  /** 메뉴를 눌렀을 때(좁은 화면에서 서랍을 닫을 때) 호출. */
  onNavigate?: () => void;
  footer?: ReactNode;
}

/** 관리자와 파트너 화면이 함께 쓰는 왼쪽 메뉴. */
export default function ConsoleSidebar({ homeHref, badge, groups, onNavigate, footer }: ConsoleSidebarProps) {
  const pathname = usePathname();

  return (
    <nav className="flex h-full w-60 flex-col gap-6 bg-brand-black px-4 py-6 text-brand-gray-100">
      <div className="px-2">
        <Link href={homeHref} className="block font-noto text-lg font-black tracking-tight text-white">
          MEDIA BUS
          <span className="ml-2 rounded-md bg-brand-blue px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
            {badge}
          </span>
        </Link>
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-2 pb-2 text-[11px] font-bold uppercase tracking-wider text-brand-gray-500">
              {group.title}
            </p>
            <ul className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const active =
                  item.exact || item.href === '/manager'
                    ? pathname === item.href
                    : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      className={
                        active
                          ? 'flex items-center gap-2.5 rounded-md bg-brand-blue/15 px-2.5 py-2 text-sm font-semibold text-white'
                          : 'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-brand-gray-300 hover:bg-white/5 hover:text-white'
                      }
                    >
                      {Icon && <Icon className="h-4 w-4" />}
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {footer}
    </nav>
  );
}
