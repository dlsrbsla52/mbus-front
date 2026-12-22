/** 금액 칸의 최대 자릿수. 서버는 `NUMERIC(15,2)`에 정수 원만 둔다(정수 부분 13자리). */
export const WON_AMOUNT_MAX_DIGITS = 13;

/**
 * 원 단위 금액 칸의 글자를 숫자로 읽는다. 확정의 단가와 등급별 단가가 함께 쓴다.
 * 앞뒤 공백을 뺀 값이 숫자로만 된 1~13자리이고 0보다 크면 그 수, 아니면 `null`이다.
 * 빈 값, 0(`0`, `000`), 음수, 소수(`1000.5`), 지수(`1e6`), 부호(`+1000`), 쉼표·공백이 낀 값, 14자리 이상은 `null`.
 * 앞에 붙은 0은 무시한다(`0100`은 100).
 */
export function parseWonAmount(text: string): number | null {
  const value = text.trim();
  if (!new RegExp(`^\\d{1,${WON_AMOUNT_MAX_DIGITS}}$`).test(value)) return null;
  const amount = Number(value);
  return amount > 0 ? amount : null;
}
