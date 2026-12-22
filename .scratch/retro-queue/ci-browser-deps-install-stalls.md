# ci-browser-deps-install-stalls: **CI의 `playwright install-deps chromium`(apt) 단계가 14분 넘게 끝나지 않아, `e2e-widget-admin` 잡이 시험을 시작하기 전에 시간 제한으로 취소되고 `verify`가 빨갰다**

**상태:** 열림
**어디로:** 다섯 번째에 `.github/workflows/ci.yml`: 브라우저 의존 패키지 설치 단계에 따로 짧은 `timeout-minutes`와 한 번의 재시도를 두거나, 캐시가 맞으면 `install-deps`를 건너뛴다. 어느 길인지는 그 단계의 소요 시간 기록을 먼저 모아 고른다(만료된 0477의 처방과 같다)
**승인:** 자체 승인 2026-12-23, 0477의 3회차, 일지 2026-12-23-0121-answer-eval-screens.md. ADR 불필요

PR 751의 실행 51098021642 첫 시도(2026-12-22). 잡은 15:37:16Z에 시작해 15:52:32Z에 취소됐고, 끝나지 못한 단계는 `install-deps` 하나였다(GitHub API의 잡 기록을 읽었다). 그 PR은 문서만 바꿨고, 실패한 잡만 다시 돌려 지났다. 0477의 두 회차는 `e2e-widget` 잡(1회차)과 `web` 잡(2회차, 일지 2026-10-27-02)이었고 이번은 `e2e-widget-admin`이라, 잡이 아니라 설치 단계가 같은 까닭이다.
