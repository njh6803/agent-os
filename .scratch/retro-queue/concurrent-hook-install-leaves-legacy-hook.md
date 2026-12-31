# concurrent-hook-install-leaves-legacy-hook: 클라우드 세션에서 git 훅이 `pre-commit`과 똑같은 `pre-commit.legacy`와 함께 깔려, 검사가 모두 통과한 커밋이 `installed in migration mode`로 실패했다

**상태:** 열림
**어디로:** 고침: `tools/hook_session_web_deps.py`의 `pre-commit install`이 겹쳐 돌아도 `.legacy`가 남지 않게 한다. 고치기 전에 원인부터 다시 만들어 본다
**승인:** 자체 승인 2026-12-29, 1회차(고침), 일지 2026-12-29-1613-login-names-in-events-and-tokens.md. ADR 불필요 2회차 2026-12-30, 일지 2026-12-29-2246-settings-changed-while-running.md. 3회차 2026-12-30, 일지 2026-12-29-2246-settings-changed-while-running.md. 4회차 2026-12-30, 일지 2026-12-30-0718-next-session-unshallow.md. 5회차 2026-12-29, 일지 2026-12-30-0526-pre-approved-tools.md. 6회차 2026-12-31, 일지 2026-12-31-0122-evals-menu-and-home-screen.md. 7회차 2026-12-31, 일지 2026-12-31-0233-compare-two-evaluations.md. 8회차 2026-12-31, 일지 2026-12-31-1407-setup-env-and-certificates.md.

`commit-msg`도 `commit-msg.legacy`와 함께 깔려 있었다. 네 파일의 시각은 카나리아가 `claude -p` 여럿을 동시에 띄운 직후다. 세션마다 도는 시작 훅의 설치가 겹친 것으로 본다(어림, 다시 만들어 보지 않았다). `uv run pre-commit install -f --hook-type pre-commit --hook-type commit-msg`로 풀었다. 같은 훅이 git 훅을 바꾸는 다른 길(연결된 워크트리의 파이썬으로 다시 깐다)은 `canary-control-session-rewires-git-hooks`다.
