'use client';

import { useId, useState, type ReactNode } from 'react';
import FormField, { Textarea } from '@/components/common/FormField';
import { decodeText, type ParseFailure } from '@/lib/stop-grade/parse';
import { FormError, secondaryButton } from '../sales/shared';

/** 붙여넣었거나 파일에서 읽은 글자. `fileName`이 없으면 붙여넣은 것이다. */
export interface Sheet {
  text: string;
  fileName?: string;
}

/** 입력 칸이 읽은 결과로 바뀌면 포커스를 그 결과로 옮긴다. 다시 그릴 때는 부르지 않도록 고정된 함수로 둔다. */
const focusOnMount = (element: HTMLElement | null) => element?.focus();

/**
 * 시트를 붙여넣거나 CSV·TSV 파일을 고르는 칸. 자료를 받으면 칸 대신 읽은 결과(`children`)를 보여 준다.
 * 수만 줄을 칸에 그대로 넣으면 화면이 느려져 글자는 보여 주지 않는다.
 */
export default function SheetInput({
  label,
  columns,
  sheet,
  onChange,
  failure,
  disabled = false,
  children,
}: {
  label: string;
  /** 필요한 제목. */
  columns: readonly string[];
  sheet: Sheet | null;
  onChange: (sheet: Sheet | null) => void;
  /** 제목 줄을 찾지 못했을 때. */
  failure: ParseFailure | null;
  /** 보내는 중에는 자료를 바꾸지 못한다. */
  disabled?: boolean;
  /** 읽은 줄 수 등. 제목 줄을 찾았을 때만 보인다. */
  children?: ReactNode;
}) {
  const id = useId();
  const [fileError, setFileError] = useState('');

  const receive = (next: Sheet | null) => {
    setFileError('');
    onChange(next);
  };

  const readFile = async (file: File) => {
    if (/\.xls[a-z]?$/i.test(file.name)) {
      setFileError('엑셀 파일은 바로 읽지 못합니다. 엑셀에서 칸을 복사해 붙여 넣거나 CSV로 저장해 올려 주세요.');
      return;
    }
    try {
      receive({ text: decodeText(new Uint8Array(await file.arrayBuffer())), fileName: file.name });
    } catch {
      setFileError('파일을 읽지 못했습니다. 다시 고르거나 내용을 복사해 붙여 넣어 주세요.');
    }
  };

  if (sheet) {
    return (
      <section
        ref={focusOnMount}
        tabIndex={-1}
        aria-label={`${label} 읽은 결과`}
        className="flex flex-col gap-3 rounded-lg border border-brand-gray-200 bg-brand-gray-50 p-4 focus:outline-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold break-all text-brand-black">
            {sheet.fileName ? `고른 파일: ${sheet.fileName}` : '붙여 넣은 자료'}
          </p>
          <button type="button" onClick={() => receive(null)} disabled={disabled} className={secondaryButton}>
            비우고 다시 넣기
          </button>
        </div>
        {failure ? <MissingColumns columns={columns} missing={failure.missingColumns} /> : children}
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <FormField
        label={label}
        htmlFor={`${id}-paste`}
        hint={`시트에서 제목 줄까지 함께 복사해 붙여 넣으세요. 필요한 제목: ${columns.join(', ')}. 다른 칸은 있어도 됩니다.`}
      >
        <Textarea
          id={`${id}-paste`}
          rows={4}
          value=""
          placeholder="여기를 누르고 붙여 넣기 (Ctrl+V, 맥은 ⌘V)"
          onPaste={(event) => {
            event.preventDefault();
            receive({ text: event.clipboardData.getData('text/plain') });
          }}
          onChange={(event) => receive({ text: event.target.value })}
        />
      </FormField>
      <FormField label="또는 파일 고르기" htmlFor={`${id}-file`} hint="CSV, TSV 파일을 읽습니다." error={fileError}>
        <input
          id={`${id}-file`}
          type="file"
          accept=".csv,.tsv,.txt"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void readFile(file);
          }}
          className="text-sm text-brand-gray-600 file:mr-3 file:rounded-md file:border file:border-solid file:border-brand-gray-200 file:bg-white file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
        />
      </FormField>
    </div>
  );
}

function MissingColumns({ columns, missing }: { columns: readonly string[]; missing: readonly string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <FormError message={`제목 줄에서 찾지 못한 칸이 있습니다: ${missing.join(', ')}`} />
      <p className="text-sm text-brand-gray-600">
        제목 줄까지 함께 복사했는지, 제목이 아래와 같은지 확인한 뒤 다시 넣어 주세요. 띄어쓰기와 대소문자는 달라도 됩니다.
      </p>
      <ul className="flex flex-wrap gap-1.5 text-xs">
        {columns.map((column) => (
          <li
            key={column}
            className={`rounded-full border px-2.5 py-0.5 font-semibold ${
              missing.includes(column)
                ? 'border-danger/30 bg-danger-soft text-danger'
                : 'border-success/30 bg-success-soft text-success-strong'
            }`}
          >
            {column} {missing.includes(column) ? '없음' : '있음'}
          </li>
        ))}
      </ul>
    </div>
  );
}
