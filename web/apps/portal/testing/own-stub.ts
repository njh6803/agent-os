// 시험 하나만 쓰는 대역.

import { onTestFinished } from "vitest";

/**
 * 대역을 새로 띄우고 시험이 끝나면 닫는다. 제한 시간을 일부러 넘기는 요청은 이리로 보낸다. 끊은 요청도 서버에는 나중에 닿을 수
 * 있어, 파일이 함께 쓰는 대역으로 보내면 다음 시험이 보는 받은 요청의 목록에 섞인다.
 */
export async function ownStub<T extends { readonly close: () => Promise<void> }>(
  start: () => Promise<T>,
): Promise<T> {
  const own = await start();
  onTestFinished(() => own.close());
  return own;
}
