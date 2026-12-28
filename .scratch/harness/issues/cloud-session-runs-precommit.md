# cloud-session-runs-precommit: 클라우드 세션에서 커밋 전 검사가 돌게 한다

**What to build:** claude.ai 의 클라우드 세션에서는 문서 한 줄만 고친 커밋도 pre-commit 의 `pytest` 와 `web-verify` 에서 막혔다. 새 세션이 손을 대지 않고도 두 검사를 초록으로 돌리게 한다. 2026-12-28 의 클라우드 컨테이너에서 원인 넷을 손으로 봤다.

1. **Node 판.** 명령이 쓰는 `node` 가 22판(`/opt/node22`)인데 `web/package.json` 은 24판을 요구한다. 24판은 `/opt/node24` 에 이미 있다. 시작 훅(`tools/hook_session_web_deps.py`)이 `CLAUDE_ENV_FILE` 에 `PATH` 를 적어 뒤의 명령이 24판을 먼저 찾게 한다.
2. **테스트 데이터베이스.** Docker 데몬이 떠 있지 않아 테스트 컨테이너를 띄우지 못한다. 시작 훅이 데몬을 띄운다. Docker Hub 는 여러 사용자가 주소를 나눠 써 `429`(요청이 너무 많다는 거절)를 낸 적이 있어, 우회 저장소 `mirror.gcr.io` 를 함께 건다. 이미지는 내용의 지문(digest)으로 고정돼 있어 어디서 받아도 같은 것이다.
3. **web 시험의 브라우저.** 클라우드 이미지가 `chromium_headless_shell-1243` 폴더에 Chrome 159 를 담아, 저장소의 Playwright 1.63.0 이 기대하는 153 이 아니다(설정 스크립트는 그 폴더의 `INSTALLATION_COMPLETE` 파일이 있으면 건너뛴다). 159 에서는 스토리 시험 `Contact Link Alone` 이 실패한다. 이미지는 Playwright 가 원래 받았던 153 판을 옆 폴더(`headless_shell_as_downloaded`)에 남겨 두었다. `chromium_headless_shell-1243` 폴더의 실행 파일은 감싸개(브라우저를 띄우기 전에 root 의 브라우저에게서 토큰·로그인·로그 자리를 가리는 스크립트. 이 이미지의 기본값은 가리기만 하고 샌드박스까지 켜지는 않는다)이고, 원래 판으로 띄우는 스위치 `CHROMIUM_HEADLESS_SHELL=playwright` 가 있다. 시작 훅이 판이 다를 때 이 스위치를 뒤의 명령에 켠다. 아무것도 내려받지 않고, 가리기도 그대로다. (처음에는 기대하는 판을 따로 받는 방식을 지었으나, 받은 사본은 감싸개를 거치지 않아 버렸다.)
4. **root 권한.** 세션이 root(관리자)로 돌아 "쓰기 권한을 빼면 막힌다"에 기댄 시험 셋이 실패한다. 선례(대기열 80, `tests/tools/test_mutate.py`)대로 권한 대신 실패를 직접 일으켜, 누구로 돌려도 같은 것을 보게 한다. 시험을 빼거나 건너뛰지 않는다.

환경 설정 스크립트(claude.ai 에 붙여 넣는 원본 `.scratch/harness/cloud-setup.sh`)를 바꾸지 않아도 이 넷이 풀린다. 원본의 브라우저 내려받기 단계는 3번으로 필요 없어져 지운다. claude.ai 에 이미 붙여 넣은 옛 판을 그대로 두어도 해가 없다(설치 완료 파일이 있으면 건너뛴다).

시작 훅은 시작·이어 하기·`/clear`·fork 때 돈다(`/clear` 와 fork 뒤에는 앞 세션의 환경 줄이 이어지지 않는다고 보고 다시 적는다. 재지 않은 어림이다).

Playwright 를 올려 이미지에 기대하는 판이 없으면 훅은 받아 오지 않고 세션 시작에 알리기만 한다. 그때 web 시험이 실패할 수 있다.

범위 밖이다. `tools/wait_ci.py` 의 GraphQL 403(대기열 `wait-ci-graphql-403-in-cloud-session`). e2e, 사진 비교, `-m llm` 시험이 클라우드에서 도는지는 이 티켓이 보지 않는다.

**대기열:** cloud-session-precommit-needs-node24-and-test-database

**Status:** done

## 수용 기준

- [x] 새 클라우드 세션에서 손으로 아무것도 치지 않고 `node --version` 이 24판이고 `docker info` 가 성공한다
- [x] 새 클라우드 세션에서 `uv run python tools/run_checks.py` 가 초록이다(실패하는 검사가 남으면 무엇이 왜 남는지 적는다)
- [x] 로컬 세션에서는 시작 훅이 아무것도 하지 않는다
- [x] 시작 훅의 새 단계마다 성공·실패 시험이 `tests/tools/test_hook_session_web_deps.py` 에 있고, 판정을 깨는 변이가 빨강이다(`.scratch/harness/probes/session_web_deps_mutations.toml`)
- [x] root 권한에 기대던 시험 셋이 root 와 일반 계정에서 모두 지나고, 지키던 코드를 깨면 빨강이다
- [x] 회고 반영: 대기열 `cloud-session-precommit-needs-node24-and-test-database` 를 이 티켓으로 닫았다
- [x] 검증 명령이 모두 초록이다

## 확인한 것 (2026-12-28)

- 새 클라우드 세션(이 브랜치의 `a069debb`)에서 `node --version` `v24.24.0`, `CHROMIUM_HEADLESS_SHELL` `playwright`, Docker 29.10.2 였고 준비 실패 알림이 없었다. `uv run python tools/run_checks.py` 의 검사가 모두 통과했다. 그 세션이 명령의 출력을 보고 보낸 결과다.
- 로컬에서는 `CLAUDE_CODE_REMOTE` 가 `true` 가 아니면 아무것도 적지 않는다(훅 시험과 훅 페이로드 사례, 손으로도 봤다). 윈도 PC 에서는 돌리지 않았다.
- 시험 셋의 파일은 root 와 `nobody` 계정 모두에서 202개가 통과했다. 지키던 코드를 깨면 빨강인지는 root 에서만 변이로 봤다.

