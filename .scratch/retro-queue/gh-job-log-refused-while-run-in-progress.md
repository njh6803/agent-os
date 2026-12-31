# gh-job-log-refused-while-run-in-progress: 도는 CI의 끝난 잡 로그를 받으려다 두 번 거부당했다(`gh run view --job --log-failed`는 실행 전체가 끝나야 주고, `gh api …/logs`는 이스케이프 문자가 든 응답을 `--allow-escape-sequences` 없이 거부한다)

**상태:** 열림
**어디로:** `0280`의 것과 같다. `tools/gh_run_summary.py`와 그 테스트가 잡 id를 받으면 `gh api --allow-escape-sequences repos/{owner}/{repo}/actions/jobs/<id>/logs`로 그 잡의 로그만 받아 같은 요약을 낸다
**승인:** 자체 승인 2026-12-31, 0280의 4회차, 일지 2026-12-31-1800-end-to-end-check-and-guides.md. ADR 불필요
