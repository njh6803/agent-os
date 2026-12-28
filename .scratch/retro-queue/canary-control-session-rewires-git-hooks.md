# canary-control-session-rewires-git-hooks: 클라우드 세션에서 `tools/canary.py --control-commit`을 돌리자 대조군 세션의 시작 훅이 저장소의 git 훅을 지워질 임시 워크트리의 파이썬으로 다시 깔아, 그 뒤 첫 커밋이 "`pre-commit` not found"로 막혔다

**상태:** 열림
**어디로:** 고침: `tools/hook_session_web_deps.py`가 루트가 연결된 워크트리이면 `pre-commit install`을 건너뛴다. 그 독스트링의 "클라우드 세션은 새 클론이라 워크트리에 서지 않는다"도 함께 고친다
**승인:** 자체 승인 2026-12-29, 1회차, 일지 2026-12-29-0327-ci-pytest-in-two-jobs.md. ADR 불필요

`.git/hooks`는 워크트리가 함께 쓴다. 카나리아가 끝난 뒤 `.git/hooks/pre-commit`의 `INSTALL_PYTHON`이 `/tmp/canary-control-…/aa215fa/.venv/bin/python3`이었고 그 폴더는 이미 지워져 있었다. 그때까지는 `uv run pre-commit install`을 다시 치면 풀린다.
