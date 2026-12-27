# review-bot-bang-ignores-migration-rule: 리뷰 봇 claude-review가 위젯 쪽 마이그레이션 PR의 `feat!` 제목을 "변경과 맞지 않는다"고 Minor로 짚었지만, 노트 검사(`tools/check_notes.py`)가 그 PR에 느낌표와 올림 원고를 강제한다

**상태:** 열림
**어디로:** `.github/workflows/claude-code-review.yml`의 "느낌표의 기준" 줄에, 위젯 쪽이나 제품 쪽 마이그레이션을 더한 PR은 운영자가 따로 할 일이 없어도 노트 검사(`tools/check_notes.py`의 `PRODUCT_MIGRATIONS`, `WIDGET_MIGRATIONS`)가 느낌표와 `upgrade/` 원고를 강제하므로 그 접두를 어긋남으로 세지 않는다고 한 문장 더한다. 이 파일은 다른 파일과 함께 싣지 않으므로(`docs/constitution/operations.md` 48행) 같은 파일을 고치는 PR(대기열 `review-bot-bang-grep-two-lines`의 만료한 안내 고침)과 한 PR로 묶는다
**승인:** 자체 승인 2026-12-15, 1회차, 일지 2026-12-15-1448-site-save-routes.md. 자체 승인 2026-12-25, 2회차, 일지 2026-12-24-1541-register-and-read-login-servers.md. ADR 불필요

PR #723(portal-admin 05, 위젯 쪽 마이그레이션 `0002`)의 claude-review 첫 회차가 제목의 `feat!`를 Minor로 짚고 `feat:`로 고치라고 했다. 올림 원고가 "운영자가 따로 할 일은 없습니다"라고 적었기 때문이다. 그러나 `tools/check_notes.py`를 읽으면 마이그레이션 경로를 건드린 PR은 느낌표와 원고의 짝을 요구한다(명세 `portal-admin` 454줄도 같은 말이다). 제목을 바꿨다면 CI의 `ticket` 잡이 빨개졌을 것으로 본다(읽었을 뿐 돌려 보지는 않았다). 병합하는 세션이 지적을 물리쳐 손상은 없었다. 틀린 사실의 고침이라 사건 하나로 반영하는 종류이고(retro 4단계), 워크플로 파일은 다른 파일과 함께 싣지 못해 이 PR에서 반영하지 않았다. 앞의 항목 `review-bot-bang-grep-two-lines`는 같은 줄을 읽는 법(Grep)의 문제이고 이 항목은 그 줄에 든 판정 기준의 빈틈이라 서로 다른 일이다.

2회차: PR 771(portal-login-admin 02, 위젯 쪽 마이그레이션 `0003`)의 claude-review가 머리 `6eb09676`에서 같은 지적을 이번에는 Major로 냈다. 같은 PR의 앞 회차(머리 `8f122794`)는 "느낌표: 맞음"이었다. 제목을 `feat:`로 바꿔 `check_notes.py --title-only`를 돌리면 종료 1이고 그 마이그레이션 파일을 이유로 드는 것을 이 회차에 돌려 봤다(`feat!:`는 종료 0).
