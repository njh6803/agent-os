# backtick-inside-double-quoted-code-runs-as-command: Bash에서 큰따옴표로 감싼 `python -c` 코드 안의 백틱이 명령 치환으로 풀려 일지에 쓰는 글자가 빠졌다

**상태:** 열림
**어디로:** PreToolUse Bash 훅(다섯 번째 반복에서): 큰따옴표 인자 안의 백틱을 알린다. 지금 지침은 `CLAUDE.md` 환경 함정의 "긴 스크립트는 파일로 쓰고 셸에는 경로만 넘긴다"이다.
**승인:** 자체 승인 2026-12-27, 1회차, 일지 2026-12-26-1714-login-server-e2e-and-deploy-guide.md. 자체 승인 2026-12-28, 2회차, 일지 2026-12-28-1207-worker-service-and-compared-models.md. 자체 승인 2026-12-31, 3회차, 일지 2026-12-31-1152-gemma4-gpu-rounds.md. ADR 불필요. 자체 승인 2026-12-31, 4회차, 일지 2026-12-31-1523-setup-model-server.md(`uv run python -c` 의 큰따옴표 코드에 든 백틱을 셸이 명령으로 풀어, 대기열 문장에서 낱말 셋이 빠진 채 저장됐다. 커밋 전에 오류 출력을 보고 고쳤다).
