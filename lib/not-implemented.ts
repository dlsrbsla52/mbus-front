/** 선언만 먼저 커밋할 때 쓰는 본문. 모든 함수를 구현하면 END에서 지운다. */
export function notImplemented(...args: readonly unknown[]): never {
  throw new Error(`아직 구현하지 않았습니다(인자 ${args.length}개).`);
}
