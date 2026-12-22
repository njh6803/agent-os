// 위젯이 단추를 누른 처리 안에서 새 창을 여는 두 일(로그인, 로그아웃 새 창으로 열기)이 함께 쓰는 것
// (widget-login-state 명세 "새 창 로그인과 돌아온 신호"). 두 훅(`apps/widget/components/pages/useLoginWindow`, `apps/widget/components/pages/useLogout`)이 같은 자리를 쓰므로 한 곳에 둔다.

/** 새 창을 연 뒤의 자리. 열었다, 브라우저가 막았다. 누르기 전이거나 걷었으면 `idle` 이다. */
export type NewWindow = "idle" | "opened" | "blocked";

/** 연 창을 닫았는지 보는 간격. */
export const WATCH_MS = 1_000;
