// 평가의 두 쓰기 훅(`index.ts`, `answers.ts`)이 함께 쓰는 다시 읽기.

/** 쓰기를 보낸 뒤 화면을 다시 읽고, 그것이 끝나야 돌아온다. 실패해도 다시 읽고 실패를 그대로 던진다. */
export function thenReload(
  reload: () => Promise<unknown>,
): (request: () => Promise<void>) => Promise<void> {
  return async (request) => {
    // mutate 는 다시 읽기의 실패를 던지지 않고 그 키의 error 로 둔다. 그래서 이 finally 가 try 의 실패를 덮지 않는다.
    try {
      await request();
    } finally {
      await reload();
    }
  };
}
