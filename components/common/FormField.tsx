'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';

interface FormFieldProps {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactNode;
}

interface FieldContextValue {
  /** 칸 아래 오류(없으면 안내) 문구의 id. 입력 칸의 `aria-describedby` 로 쓴다. */
  describedBy?: string;
  invalid: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

/**
 * 이름·입력 칸·안내/오류 문구 한 묶음. 안의 `TextInput`·`Select`·`Textarea` 는 문구와 `aria-describedby` 로 이어지고,
 * 오류가 있으면 `aria-invalid` 가 붙는다(화면 읽기 프로그램이 칸에 들어갈 때 문구를 읽는다).
 */
export default function FormField({ label, htmlFor, hint, error, required, children }: FormFieldProps) {
  const id = useId();
  const messageId = error || hint ? `${id}-message` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={htmlFor} className="text-sm font-semibold text-brand-black">
          {label}
          {required && (
            <span className="ml-1 text-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <FieldContext.Provider value={{ describedBy: messageId, invalid: !!error }}>{children}</FieldContext.Provider>
      {error ? (
        <p id={messageId} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-xs text-brand-gray-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** 입력 칸이 감싼 `FormField` 의 문구 id 와 오류 여부. 직접 지정한 값이 먼저다. */
function useFieldA11y(invalid: boolean | undefined, describedBy: string | undefined) {
  const field = useContext(FieldContext);
  const isInvalid = invalid ?? field?.invalid ?? false;
  return {
    'aria-describedby': describedBy ?? field?.describedBy,
    'aria-invalid': isInvalid || undefined,
    isInvalid,
  };
}

const controlClass = (invalid: boolean, className: string) =>
  `w-full rounded-md border bg-white px-3 py-2 text-sm text-brand-black placeholder:text-brand-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-blue ${
    invalid ? 'border-danger' : 'border-brand-gray-200'
  } ${className}`;

interface TextInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  invalid?: boolean;
}

export function TextInput({ invalid, className = '', 'aria-describedby': describedBy, ...rest }: TextInputProps) {
  const { isInvalid, ...a11y } = useFieldA11y(invalid, describedBy);
  return <input {...rest} {...a11y} className={controlClass(isInvalid, className)} />;
}

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export function Textarea({ invalid, className = '', 'aria-describedby': describedBy, ...rest }: TextareaProps) {
  const { isInvalid, ...a11y } = useFieldA11y(invalid, describedBy);
  return <textarea {...rest} {...a11y} className={controlClass(isInvalid, className)} />;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export function Select({ invalid, className = '', children, 'aria-describedby': describedBy, ...rest }: SelectProps) {
  const { isInvalid, ...a11y } = useFieldA11y(invalid, describedBy);
  return (
    <select {...rest} {...a11y} className={controlClass(isInvalid, className)}>
      {children}
    </select>
  );
}
