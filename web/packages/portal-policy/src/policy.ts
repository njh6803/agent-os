// 위젯 테스트 페이지의 서버(`apps/portal`)와 위젯 관리 화면(`apps/widget-admin-ui`)이 함께 쓰는 값(portal-admin 티켓 09).
// 익명 식별자 쿠키가 남는 날 수와, 그 수를 말하는 고지 전문의 처음 값이다. 두 앱이 수를 따로 들면 쿠키의 수명을 고쳤을 때 고지의
// 문장이 따라가지 않으므로 한 곳에 둔다. 값을 바꾸면 단독 배포 안내의 예시 SQL과 그 문장도 함께 고친다.

/** 쿠키는 마지막으로 질문한 뒤 이 일수 동안 남는다. */
export const COOKIE_LIFETIME_DAYS = 30;

/**
 * 위젯 테스트 페이지에 담는 사이트의 고지 전문의 처음 값. 세 문단이고 문단 사이는 빈 줄이다. 둘째 문단이 쿠키가 남는 날 수를
 * 말하므로 수를 받는다. 쓰는 쪽은 `COOKIE_LIFETIME_DAYS` 를 넘긴다. 이 패키지의 시험은 이 인자로 수를 바꿔 문장이 그 수를 따라가는지
 * 본다. 쓰는 쪽(위젯 관리 화면)의 시험은 인자를 바꾸지 못하므로 `COOKIE_LIFETIME_DAYS` 를 모듈 바꾸기(`vi.mock`)로 바꿔 본다.
 */
export function initialNoticeFull(cookieLifetimeDays: number): string {
  return [
    "이 위젯에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다.",
    `이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 ${String(cookieLifetimeDays)}일 동안 남습니다.`,
    "로그인하면 질문이 로그인한 계정과 함께 기록됩니다.",
  ].join("\n\n");
}
