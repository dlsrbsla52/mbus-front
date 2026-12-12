'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Drawer from '@/components/common/Drawer';
import { FormError, errorText, primaryButton, secondaryButton } from '../shared';

/** 등록 두 단계(입력 → 확인)의 상태. `draft` 가 있으면 확인 단계다. */
export interface RegisterFlow<T> {
  draft: T | null;
  error: string;
  submitting: boolean;
  /** 검증을 통과한 입력으로 확인 단계로 간다. */
  next: (draft: T) => void;
  /** 입력 단계로 돌아간다(폼 값은 그대로다). */
  back: () => void;
  /**
   * 확인한 입력으로 등록한다. 실패하면 문구를 드로어 안에 보이고 `false` 를 돌려준다.
   * `handleError` 가 `true` 를 돌려주면(칸 오류로 보여 주고 입력 단계로 돌려보낸 경우 등) 문구를 따로 달지 않는다.
   */
  submit: (
    action: (draft: T) => Promise<void>,
    options: { fallback: string; handleError?: (error: unknown) => boolean },
  ) => Promise<boolean>;
}

export function useRegisterFlow<T>(): RegisterFlow<T> {
  const [draft, setDraft] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const next = useCallback((value: T) => {
    setError('');
    setDraft(value);
  }, []);
  const back = useCallback(() => {
    setError('');
    setDraft(null);
  }, []);
  const submit = useCallback<RegisterFlow<T>['submit']>(
    async (action, { fallback, handleError }) => {
      if (draft == null) return false;
      setSubmitting(true);
      setError('');
      try {
        await action(draft);
        return true;
      } catch (e) {
        if (!handleError?.(e)) setError(errorText(e, fallback));
        return false;
      } finally {
        setSubmitting(false);
      }
    },
    [draft],
  );
  return { draft, error, submitting, next, back, submit };
}

/**
 * 등록 드로어 본문. 입력 폼은 늘 그려 두고 확인 단계에서는 숨겨, "이전"으로 돌아오면 입력이 그대로다.
 * 단계가 바뀌면 포커스를 확인 제목(또는 폼 첫 칸)으로 옮긴다. 동작 오류는 본문 맨 위에 보인다.
 */
export function RegisterBody<T>({
  flow,
  form,
  confirm,
}: {
  flow: RegisterFlow<T>;
  form: ReactNode;
  confirm: (draft: T) => ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const confirming = flow.draft != null;
  const previous = useRef(confirming);

  useEffect(() => {
    if (previous.current === confirming) return;
    previous.current = confirming;
    const container = containerRef.current;
    const target = confirming
      ? container?.querySelector<HTMLElement>('[data-confirm-heading]')
      : container?.querySelector<HTMLElement>('form input:not([type="hidden"]), form select, form textarea');
    target?.focus();
  }, [confirming]);

  return (
    <div ref={containerRef} className="flex flex-col gap-4">
      <FormError message={flow.error} />
      <div hidden={confirming}>{form}</div>
      {flow.draft != null && confirm(flow.draft)}
    </div>
  );
}

/** 등록 드로어 실행 줄. 입력 단계: 취소·다음(폼 제출), 확인 단계: 이전·등록. */
export function RegisterFooter<T>({
  flow,
  formId,
  onCancel,
  onSubmit,
  blocked = false,
  nextDisabled = false,
  submitLabel = '등록',
}: {
  flow: RegisterFlow<T>;
  formId: string;
  onCancel: () => void;
  onSubmit: () => void;
  /** 확인 결과 등록할 수 없으면(같은 시작일 판매 조건 등) 등록 버튼을 막는다. */
  blocked?: boolean;
  /** 입력 단계에서 아직 다음으로 갈 수 없으면(등록할 영역을 하나도 켜지 않음 등) 다음 버튼을 막는다. */
  nextDisabled?: boolean;
  submitLabel?: string;
}) {
  if (flow.draft == null) {
    return (
      <>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          취소
        </button>
        <button type="submit" form={formId} disabled={nextDisabled} className={primaryButton}>
          다음: 확인
        </button>
      </>
    );
  }
  return (
    <>
      <button type="button" onClick={flow.back} disabled={flow.submitting} className={secondaryButton}>
        이전
      </button>
      <button type="button" onClick={onSubmit} disabled={flow.submitting || blocked} className={primaryButton}>
        {flow.submitting ? '등록 중…' : submitLabel}
      </button>
    </>
  );
}

/** 판 등록 드로어(입력 → 등록 전 확인 → 등록). 모든 판 등록이 이 패턴을 쓴다. */
export default function RegisterDrawer<T>({
  open,
  onClose,
  title,
  description,
  size = 'lg',
  flow,
  formId,
  form,
  confirm,
  onSubmit,
  blocked,
  nextDisabled,
  submitLabel,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  size?: 'md' | 'lg' | 'xl';
  flow: RegisterFlow<T>;
  formId: string;
  form: ReactNode;
  confirm: (draft: T) => ReactNode;
  onSubmit: () => void;
  blocked?: boolean;
  nextDisabled?: boolean;
  submitLabel?: string;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size={size}
      busy={flow.submitting}
      footer={
        <RegisterFooter
          flow={flow}
          formId={formId}
          onCancel={onClose}
          onSubmit={onSubmit}
          blocked={blocked}
          nextDisabled={nextDisabled}
          submitLabel={submitLabel}
        />
      }
    >
      <RegisterBody flow={flow} form={form} confirm={confirm} />
    </Drawer>
  );
}
