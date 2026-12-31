// 페이지 시험의 가짜 라우터(answer-eval 티켓 27). jsdom 에는 앱 라우터가 없어 `useRouter` 가 던지므로 `setup.ts` 가 바꿔
// 둔다. 시험은 `pushed()` 로 어느 화면으로 옮겼는지 본다.

import { vi } from "vitest";

export const router = { push: vi.fn<(href: string) => void>() };

export function pushed(): string[] {
  return router.push.mock.calls.map(([href]) => href);
}
