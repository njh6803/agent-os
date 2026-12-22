# open-session-env-menu-item-not-found: 인계 열기(`tools/open_session.ps1 -Action send`)가 새 세션 화면의 폴더가 다른 저장소인 것을 보고 환경 버튼으로 고치려다 환경 메뉴에서 이 저장소의 항목을 찾지 못해 멈췄고, 인계하지 못한 세션이 그대로 이었다

**상태:** 열림
**어디로:** `tools/open_session.ps1`의 `Select-ComposerFolder`: 앱의 마지막 폴더가 다른 저장소일 때 환경 메뉴에 무엇이 보이는지 먼저 잰다(`.scratch/harness/probes/composer_env_menu.ps1`을 그 조건에서 돌린다). 그 뒤 고친다. 항목이 늦게 그려진 것이면 기다리는 시간을, 다른 저장소의 환경이 다른 자리에 있으면 찾는 자리를 고친다
**승인:** 자체 승인 2026-12-23, 0378의 5회차(닫힌 0378이 4회차였다), 일지 2026-12-22-1840-answer-eval-design.md. ADR 불필요

answer-eval 설계 브랜치의 셋째 세션이 PR을 연 뒤 인계하려고 돌린 열기다(2026-12-22 23:54 KST). 출력은 `page=`까지였고, 오류문은 새 세션 화면의 폴더가 `C:\project\rag-engine`이며 5초 안에 환경 메뉴의 'agent' 항목을 찾지 못했다고 냈다. 그때 `list_sessions`에는 rag-engine 저장소의 세션 셋이 떠 있었고 그 가운데 둘이 턴을 돌고 있었다. 지시문은 보내지 않은 채 새 세션 화면에 남았다. 까닭은 재지 않았다.

0378의 고침은 "폴더가 다르면 멈춘다"였고, harness 티켓 `open-session-selects-repo-folder`가 그것을 "환경 버튼으로 고른다"로 바꿨다. 이 사건은 그 고르는 길이 듣지 않은 기록이다. 그 길의 주석은 이 PC에서 환경 이름이 폴더의 마지막 토막과 같았다고 적는다(`tools/open_session.ps1` 656~662줄을 읽었다). 마지막 폴더가 다른 저장소인 때를 그 프로브가 쟀는지는 프로브의 기록을 읽지 않아 모른다.
