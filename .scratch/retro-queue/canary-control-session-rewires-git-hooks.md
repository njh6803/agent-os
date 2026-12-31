# canary-control-session-rewires-git-hooks: 클라우드 세션에서 `tools/canary.py --control-commit`을 돌리자 대조군 세션의 시작 훅이 저장소의 git 훅을 지워질 임시 워크트리의 파이썬으로 다시 깔아, 그 뒤 첫 커밋이 "`pre-commit` not found"로 막혔다

**상태:** 열림
**어디로:** 고침: `tools/hook_session_web_deps.py`가 루트가 연결된 워크트리이면 `pre-commit install`을 건너뛴다. 그 독스트링의 "클라우드 세션은 새 클론이라 워크트리에 서지 않는다"도 함께 고친다
**승인:** 자체 승인 2026-12-29, 1회차, 일지 2026-12-29-0327-ci-pytest-in-two-jobs.md. 2회차 2026-12-29, 일지 2026-12-29-1237-upload-sends-token-copies.md(카나리아를 두 번 돌릴 때마다 바뀌었다. 커밋 전에 봐서 막히지는 않았다). 3회차 2026-12-29, 일지 2026-12-29-1916-cloud-opens-next-session.md. 4회차 2026-12-29, 일지 2026-12-29-2050-cloud-session-hands-off.md(두 번 모두 카나리아 뒤에 손으로 되돌렸다). ADR 불필요 5회차 2026-12-30, 일지 2026-12-30-0718-next-session-unshallow.md(첫 커밋이 막혔다). 6회차 2026-12-30, 일지 2026-12-30-1043-release-steps-check-record-and-approval.md(첫 커밋이 막혔다).

`.git/hooks`는 워크트리가 함께 쓴다. 카나리아가 끝난 뒤 `.git/hooks/pre-commit`의 `INSTALL_PYTHON`이 `/tmp/canary-control-…/aa215fa/.venv/bin/python3`이었고 그 폴더는 이미 지워져 있었다. 그때까지는 `uv run pre-commit install -f`를 다시 치면 풀린다(`-f`가 없으면 바뀐 훅이 `.legacy` 사본으로 남는다).

설치가 겹쳐 `.legacy`가 남는 것으로 보이는 다른 길은 `concurrent-hook-install-leaves-legacy-hook`이다.
