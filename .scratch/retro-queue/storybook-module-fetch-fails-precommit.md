# storybook-module-fetch-fails-precommit: **pre-commit의 web-verify에서 스토리북 브라우저 시험이 `Failed to fetch dynamically imported module`로 스위트를 불러오지 못해 커밋이 막혔고, 코드를 고치지 않고 다시 치자 지나갔다**

**상태:** 열림
**어디로:** 다섯 번째에 `diagnosing-bugs`로 원인을 먼저 가른 뒤 고칠 자리를 정한다. 후보는 `web/vitest.config.ts`, `web/packages/ui/.storybook/main.ts`(앱 셋의 같은 파일도), `tools/run_checks.py`
**승인:** 사용자 승인 2026-12-24, 4회차, 일지 2026-10-29-01-next-session-prune-check.md·2026-12-09-0939-backup-schedule-routes-and-preview.md·2026-12-24-1921-storybook-module-fetch-queue.md(3·4회차의 원문). ADR 불필요 5회차 2026-12-31, 일지 2026-12-31-1206-login-notice-resends-the-question.md.

| 회차 | 날짜 | 막힌 커밋 | 그때 적힌 것 |
|---|---|---|---|
| 1 | 2026-10-29 | next-session 점검 | `spawn UNKNOWN`과 iframe 60초 넘김이 함께 났고 pytest도 11개가 빨갰다. 그 열한 개를 다시 치던 때 CPU 사용률이 80%였다 |
| 2 | 2026-12-09 | dev를 합친 커밋 | 스위트 넷. 다른 검사와 함께 돌던 때였고, web-verify만 홀로 치니 통과했다 |
| 3 | 2026-12-15 | portal-admin 05 | 바꾼 것이 파이썬과 문서뿐이었다고 적었다(그 커밋 `8ce1d5bf9`에는 시험 픽스처 JSON 하나도 있다. `web/`의 변경은 없다) |
| 4 | 2026-12-15 | portal-admin 03 | 스위트 서른. 문서만 바꾼 커밋이었고 같은 코드의 CI `web`은 통과했다 |
| 5 | 2026-12-31 | step-up-login 07(커밋이 아니라 손으로 친 `web verify`) | 스위트 47. dev를 합친 직후의 첫 실행이었고 다시 치자 지나갔다. 합친 커밋에 `lucide-react`의 새 아이콘 import(`clipboard-check`)가 있었고 잠금 파일은 그대로였다. 출력을 잘라 받아 "Vite unexpectedly reloaded a test"가 찍혔는지는 확인하지 못했다. 원인을 가를 때 504의 길(도중의 의존성 최적화)부터 본다 |

원인은 가르지 않았다. 1·3·4회차의 기록은 부하를 탓하지만 어림이다. 대기열 150과 504(의존성을 도중에 다시 최적화해 난 실패)와 같은 원인인지도 모른다. 그 둘의 표지인 "Vite unexpectedly reloaded a test"가 이 네 번에도 찍혔는지는 기록에 없다. 그래서 그 둘의 회차를 잇지 않고 새로 셌다. 다음에 나면 그 줄이 있는지부터 보고, 있으면 504의 회차에 잇는다.

브라우저 연결이 끊겨 난 실패는 `storybook-browser-connection-drops-precommit`이 따로 센다.
