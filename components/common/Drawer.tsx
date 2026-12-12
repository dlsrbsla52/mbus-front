'use client';

import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useDialogFocus } from './useDialogFocus';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** 아래에 고정되는 실행 줄(취소·다음·등록 등). */
  footer?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
  /** 저장 중이면 Esc·바깥 누르기·닫기 버튼으로 닫지 않는다. */
  busy?: boolean;
}

/** 좁은 화면은 전체 폭, `sm` 이상은 오른쪽에서 이 폭까지. */
const SIZE_CLASS: Record<NonNullable<DrawerProps['size']>, string> = {
  md: 'sm:max-w-md',
  lg: 'sm:max-w-xl',
  xl: 'sm:max-w-3xl',
};

/**
 * 오른쪽 드로어. 등록·상세는 모두 이 패턴을 쓴다(모달·인라인 폼을 섞지 않는다).
 * - 열리면 제목으로 포큐스를 옮기고(`data-autofocus` 가 있으면 그 요소), Tab 은 드로어 안에서만 돈다.
 * - Esc·바깥·닫기 버튼으로 닫고, 닫히면 연 버튼으로 포큐스를 되돌린다.
 * - `role="dialog"` 와 제목(`aria-labelledby`)·설명(`aria-describedby`)을 잇는다.
 */
export default function Drawer({ open, onClose, title, description, children, footer, size = 'lg', busy }: DrawerProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, { open, onClose, busy });

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-brand-black/40" aria-hidden="true" onClick={busy ? undefined : onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`relative flex h-full w-full flex-col bg-white shadow-xl focus:outline-none ${SIZE_CLASS[size]}`}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-gray-200 px-5 py-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              tabIndex={-1}
              data-dialog-title
              className="text-lg font-bold text-brand-black focus:outline-none"
            >
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-brand-gray-500">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="닫기"
            className="shrink-0 rounded-md p-1.5 text-brand-gray-500 hover:bg-brand-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:opacity-40"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-brand-gray-200 bg-brand-gray-50 px-5 py-3">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
