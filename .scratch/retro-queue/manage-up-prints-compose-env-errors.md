# manage-up-prints-compose-env-errors: 통합 배포의 켜기가 `.env`를 읽지 못한 Compose의 오류 글을 그대로 내, 비밀 값이 화면에 실릴 수 있다

**상태:** 열림
**어디로:** `deploy/reference/manage.sh`의 `cmd_up`. `cmd_down`처럼 `docker compose config -q`를 조용히 먼저 보고, 읽지 못하면 Compose의 글 대신 칠 명령을 적는다(고침이라 chore나 뒤 티켓에서)
**승인:** 자체 승인 2026-12-31, 1회차(고침, 사건 1), 일지 2026-12-31-0510-stop-and-status.md. ADR 불필요

닫지 않은 따옴표처럼 `.env`를 읽지 못하는 줄이 있으면 Compose 5.8.1의 오류 글에 그 값이 실렸다(deploy-package 07의 셀프 리뷰 두 축이 작은 프로젝트에서 봤다고 보고했다). 끄기와 상태 보기는 07에서 고쳤고, 켜기는 티켓 03의 코드라 그대로다.
