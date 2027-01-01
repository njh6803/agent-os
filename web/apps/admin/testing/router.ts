// 페이지 시험의 가짜 라우터. jsdom 에는 Next 의 앱 라우터가 없어 `useRouter` 가 던진다. `setup.ts` 가 `useRouter` 를 이 값으로
// 바꾸고, 시험은 `router.push` 로 어디로 옮겼는지 본다.

import { vi } from "vitest";

export const router = {
  push: vi.fn<(href: string) => void>(),
};

/** 옮긴 주소들. */
export function pushed(): string[] {
  return router.push.mock.calls.map(([href]) => href);
}
