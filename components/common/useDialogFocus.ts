'use client';

import { useEffect, useRef, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const visibleFocusables = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);

/** 열려 있는 대화상자(드로어·확인창). 맨 뒤가 맨 위다. 키 입력은 맨 위 대화상자만 처리한다(확인창의 Esc가 드로어까지 닫지 않게). */
const openDialogs: object[] = [];

/**
 * 대화상자 포커스 처리: 열리면 `[data-autofocus]`(없으면 `[data-dialog-title]`, 그것도 없으면 패널)로 포커스를 옮기고,
 * Tab 은 패널 안에서만 돌고, Esc 로 닫고(`busy` 면 무시), 닫히면 연 요소로 포커스를 돌린다. 겹쳐 열면 맨 위 것만 반응한다.
 */
export function useDialogFocus(
  panelRef: RefObject<HTMLElement | null>,
  { open, onClose, busy = false }: { open: boolean; onClose: () => void; busy?: boolean },
) {
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);

  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    if (!open) return;
    const token = {};
    openDialogs.push(token);
    const isTop = () => openDialogs[openDialogs.length - 1] === token;
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const initial =
      panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>('[data-dialog-title]');
    (initial ?? panel)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (!panel || !isTop()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = visibleFocusables(panel);
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !(active instanceof Node) || !panel.contains(active);
      if (event.shiftKey && (outside || active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
      const index = openDialogs.indexOf(token);
      if (index >= 0) openDialogs.splice(index, 1);
      if (returnTo?.isConnected) returnTo.focus();
    };
  }, [open, panelRef]);
}
