'use client';

import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from './useDialogFocus';

interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  /** 확인할 내용. 지우기·취소처럼 되돌릴 수 없는 일은 그 사실을 적는다. */
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** 처리 중 확인 버튼 문구. */
  busyLabel?: string;
  /** 지우기·취소처럼 되돌릴 수 없는 일이면 `danger`(위험 버튼). */
  tone?: 'danger' | 'default';
  /** 처리 중이면 두 버튼과 Esc·바깥 누르기를 막는다. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * 앱 안의 확인 대화상자(`window.confirm` 대신). `role="alertdialog"` 에 제목·문구를 잇고, 열리면 덜 위험한 "취소"로
 * 포커스를 옮기며, Tab 은 안에서만 돌고, Esc 로 닫고, 닫히면 연 버튼으로 포커스를 돌린다. 드로어 위에 겹쳐 열 수 있다.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = '닫기',
  busyLabel = '처리 중…',
  tone = 'default',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const messageId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, { open, onClose: onCancel, busy });

  if (!open || typeof document === 'undefined') return null;

  const confirmClass =
    tone === 'danger'
      ? 'border border-danger bg-danger text-white hover:opacity-90'
      : 'bg-brand-black text-white hover:opacity-80';

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center px-4 py-6">
      <div className="absolute inset-0 bg-brand-black/40" aria-hidden="true" onClick={busy ? undefined : onCancel} />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        tabIndex={-1}
        className="relative w-full max-w-md rounded-lg bg-white shadow-2xl focus:outline-none"
      >
        <div className="px-5 pt-5">
          <h2 id={titleId} data-dialog-title tabIndex={-1} className="text-lg font-bold text-brand-black focus:outline-none">
            {title}
          </h2>
          <div id={messageId} className="mt-2 text-sm text-brand-gray-700">
            {message}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 rounded-b-lg border-t border-brand-gray-200 bg-brand-gray-50 px-5 py-3">
          <button
            type="button"
            data-autofocus
            onClick={onCancel}
            disabled={busy}
            className="whitespace-nowrap rounded-md border border-brand-gray-200 bg-white px-4 py-2 text-sm font-semibold text-brand-gray-700 hover:bg-brand-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:opacity-40"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-blue disabled:opacity-40 ${confirmClass}`}
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
