# open-session-env-menu-item-not-found: 인계 열기(`tools/open_session.ps1 -Action send`)가 새 세션 화면의 폴더가 다른 저장소인 것을 보고 환경 버튼으로 고치려다 환경 메뉴에서 이 저장소의 항목을 찾지 못해 멈췄고, 인계하지 못한 세션이 그대로 이었다

**상태:** 닫힘 (.scratch/harness/issues/open-session-env-menu-and-button.md, 2027-01-01, 옛 코드가 찾던 라디오 항목이 `환경` 하위 메뉴 안으로 옮겨져 첫 메뉴에서 찾지 못했다. 이제 `폴더` 하위 메뉴에서 전체 경로가 같은 항목을 고른다. 늦게 그려진 것이 아니었다)
**어디로:** `tools/open_session.ps1`의 `Select-ComposerFolder`: 앱의 마지막 폴더가 다른 저장소일 때 환경 메뉴에 무엇이 보이는지 먼저 잰다(`.scratch/harness/probes/composer_env_menu.ps1`을 그 조건에서 돌린다). 그 뒤 고친다. 항목이 늦게 그려진 것이면 기다리는 시간을, 다른 저장소의 환경이 다른 자리에 있으면 찾는 자리를 고친다
**승인:** 자체 승인 2026-12-24, 0378의 11회차(닫힌 0378이 4회차였다), 일지 2026-12-22-1840-answer-eval-design.md, 2026-12-23-0519-portal-login-admin-screens.md, 2026-12-23-0121-answer-eval-screens.md, 2026-12-23-0825-portal-login-admin-spec.md, 2026-12-23-1443-answer-eval-spec.md, 2026-12-23-0003-portal-login-tickets.md, 2026-12-24-0840-answer-eval-tickets.md, 자체 승인 2026-12-24, 12회차, 일지 2026-12-24-1541-register-and-read-login-servers.md. ADR 불필요 자체 승인 2026-12-28, 13회차, 일지 2026-12-27-2118-login-cookies-and-token-answers.md. 자체 승인 2026-12-28, 14회차, 일지 2026-12-28-1207-worker-service-and-compared-models.md. 자체 승인 2026-12-30, 15회차, 일지 2026-12-29-1933-merge-md-split-release-path.md. 자체 승인 2026-12-30, 16회차, 일지 2026-12-29-1924-probe-measured-mark-hook.md.

answer-eval 설계 브랜치의 셋째 세션이 PR을 연 뒤 인계하려고 돌린 열기다(2026-12-22 23:54 KST). 출력은 `page=`까지였고, 오류문은 새 세션 화면의 폴더가 `C:\project\rag-engine`이며 5초 안에 환경 메뉴의 'agent' 항목을 찾지 못했다고 냈다. 그때 `list_sessions`에는 rag-engine 저장소의 세션 셋이 떠 있었고 그 가운데 둘이 턴을 돌고 있었다. 지시문은 보내지 않은 채 새 세션 화면에 남았다. 까닭은 재지 않았다.

0378의 고침은 "폴더가 다르면 멈춘다"였고, harness 티켓 `open-session-selects-repo-folder`가 그것을 "환경 버튼으로 고른다"로 바꿨다. 이 사건은 그 고르는 길이 듣지 않은 기록이다. 그 길의 주석은 이 PC에서 환경 이름이 폴더의 마지막 토막과 같았다고 적는다(`tools/open_session.ps1` 656~662줄을 읽었다). 마지막 폴더가 다른 저장소인 때를 그 프로브가 쟀는지는 프로브의 기록을 읽지 않아 모른다.

까닭의 실마리가 일지 2026-12-21-1922의 "사용자에게 넘기는 것"에 있다. 이 앱 판의 환경 메뉴에는 스크립트가 찾는 라디오가 없고, 폴더 선택은 `폴더` 하위 메뉴의 체크 상자라고 적었다. 항목이 늦게 그려진 것이 아니라 찾는 자리가 없어진 것일 수 있다.

7회차는 answer-eval 화면 디자인 세션이 셀프 리뷰 직전에 돌린 열기다(2026-12-23 06:06 KST). 오류문과 폴더가 5회차와 같았고, 바로 뒤의 `list_sessions`에는 rag-engine 저장소의 세션 넷이 떠 있었다. 까닭은 이번에도 재지 않았다.

9회차는 answer-eval 명세 세션이 커밋 뒤에 돌린 열기다(2026-12-23 22:57 KST). 오류문과 폴더가 앞과 같았고, 사람은 두 시간 넘게 자리를 비운 때였다(`idle=8544s`). 바로 앞의 `list_sessions`에는 rag-engine 저장소의 세션 일곱이 떠 있었고 턴을 도는 것은 없었다. 다른 세션이 같은 때 새 세션 화면을 쓴 탓으로는 보이지 않는다(어림이다). 까닭은 이번에도 재지 않았다.

10회차는 portal-login 티켓 세션이 커밋 뒤에 돌린 열기다(2026-12-24 08:49 KST, `idle=258s`). 오류문과 폴더가 앞과 같았고, 바로 앞의 `list_sessions`에는 rag-engine 저장소의 세션 여섯이 떠 있었고 그 가운데 둘이 턴을 돌고 있었다. 까닭은 이번에도 재지 않았다.
