# 2026-12-28 (03:43 UTC) 클라우드 세션에서 커밋 전 검사가 돌게 하기 (cloud-session-runs-precommit)

브랜치 `chore/cloud-session-runs-precommit`, 클라우드 세션(워크트리 없음), 기준 `origin/dev` `edd2de47`. 모델 Sonnet 5.6 / high(지시문).

## 사용자 프롬프트

지시문으로 연 세션이다. 첫 메시지를 그대로 옮긴다.

> 사용자: 대기열 cloud-session-precommit-needs-node24-and-test-database를 티켓 .scratch/harness/issues/cloud-session-runs-precommit.md로 쓰고 한다
>
> 다음 작업: 받는 세션이 쓸 .scratch/harness/issues/cloud-session-runs-precommit.md. 클라우드 세션에서 커밋 전 검사(web-verify와 pytest)가 돌게 한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2. 클라우드 세션이라 새 클론에서 바로 시작하고 워크트리는 만들지 않는다. 고칠 문제가 클라우드 컨테이너에서만 나므로 클라우드에서 한다
> 시작 프롬프트: 대기열 cloud-session-precommit-needs-node24-and-test-database를 티켓 .scratch/harness/issues/cloud-session-runs-precommit.md로 쓰고 한다
> 브랜치: chore/cloud-session-runs-precommit
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md(harness 티켓의 서식·상태·이름), .scratch/retro-queue/cloud-session-precommit-needs-node24-and-test-database.md, .scratch/retro-queue/0138.md, .scratch/harness/cloud-setup.sh, tools/hook_session_web_deps.py
> 이어받을 상태: 사용자가 2026-12-28에 클라우드 세션 "클라우드 세션 작업 확인"에서 이 일을 새 세션에서 진행하라고 했다. 그 세션은 코드를 고치지 않았다. 형제 세션 docs/deploy-package-spec이 통합 배포의 명세를 쓴다. 대기열 wait-ci-graphql-403-in-cloud-session(tools/wait_ci.py)은 이번 일에 넣지 않는다
> 확인할 선행 조건: 2026-12-28에 본 컨테이너에는 /opt/node24가 있고, docker 명령은 있으나 데몬이 떠 있지 않으며, PostgreSQL 16이 깔려 있다. 이미지를 받을 수 있는지는 그날 재지 않았다(대기열 항목은 받지 못했다고 적었다). 새 컨테이너에서 다시 확인한다. 설정 스크립트를 저장한 클라우드 환경은 Default(개인)이고 rag-engine 저장소의 세션도 같은 환경을 쓴다. 이 세션의 환경 도구로 바꾸려면 get_environment의 안내대로 자리를 정하고, 사용자가 승인 창에서 허락한 것만 바꾼다. 비밀 값은 설정 스크립트에 넣지 않는다. 검사를 빼거나 시험을 건너뛰게 만드는 길은 고침이 아니며, 끝까지 초록이 되지 않는 시험이 남으면 무엇이 왜 남는지 적고 처리 방법을 사용자에게 묻는다. 검사를 건너뛰는 커밋의 승인은 아직 받지 않았다. 결정이 ADR에 닿으면 초안을 보여 승인을 받는다
> 이번 요청 범위: PR과 병합까지

## 새 컨테이너에서 본 것

아래는 이 컨테이너에서 명령을 쳐 손으로 본 것이다(탐침 파일은 없다).

- 기본 `node`는 22판이고 `/opt/node24`가 있다. Docker 데몬은 떠 있지 않다. `dockerd --registry-mirror=https://mirror.gcr.io`로 띄우면 `compose.test.yaml`의 고정 이미지(PostgreSQL 18)를 받았다(대기열 항목이 못 받았다고 적은 것과 다르다. 손으로 봤다).
- 고치기 전에 `PATH` 앞에 24판을 두고 데몬을 띄운 채 `run_checks`를 돌리니 남는 빨강은 둘이었다. web-verify의 스토리 시험 하나(5333개 가운데, `Contact Link Alone`)와 pytest의 root 권한 시험 셋(10839개 가운데).
- 스토리 시험의 까닭은 브라우저 판이었다. 이미지의 `chromium_headless_shell-1243`에 Chrome 159가 들어 있고 Playwright 1.63.0은 153을 기대한다. 감싸개의 스위치 `CHROMIUM_HEADLESS_SHELL=playwright`를 켜니 그 시험 파일 87개가 통과했다.

## 한 것

- 티켓 `.scratch/harness/issues/cloud-session-runs-precommit.md`를 썼다.
- 시작 훅 `tools/hook_session_web_deps.py`에 단계 셋을 더했다(Node 24를 `PATH` 앞에, Docker 데몬, 브라우저 판 스위치). 등록 매처는 `startup|resume|clear|fork`가 됐다.
- root 권한에 기대던 시험 셋을, 실패를 직접 일으키는 모양으로 바꿨다. 건너뛰지 않는다. 백업 시험의 윈도 갈래(열어 둔 파일)는 그대로 뒀다.
- `.scratch/harness/cloud-setup.sh`에서 필요 없어진 브라우저 내려받기 단계를 지웠다. claude.ai에 붙여 넣은 옛 판을 바꾸지 않아도 되므로 환경 설정은 건드리지 않았다.

처음에는 153판을 `~/.cache/agent-os`에 따로 받는 방식을 지었다. 받은 사본은 이미지의 감싸개를 거치지 않는 것을 알고 버렸고, 감싸개의 스위치를 켜는 방식으로 바꿨다. 받았던 폴더는 지웠다.

## 셀프 리뷰 (`/code-review`, 기점 `edd2de47`)

표준 축은 Critical 0, Major 2. 명세 축은 Critical 0, Major 1, Minor 4, Nit 2.

고친 것:

- `/clear`와 fork 뒤에는 앞 세션의 환경 줄이 이어지지 않을 수 있다(Major). 매처와 `INSTALL_SOURCES`에 `clear`·`fork`를 더했다.
- 손으로 치라고 알리던 `export` 줄은 Bash 호출 사이에 남지 않는다(Major). 커밋·검증 명령과 한 호출에서 치는 모양으로 바꾸고, 명령이 없는 준비는 까닭만 알리게 했다.
- 새로 쓰고 고친 변이에 `expect_output`이 없었다(Major). 모두 더했고, 고른 문구는 변이를 넣어 본 실패 출력에서 골랐다.
- "감싸개가 보호 기능(샌드박스)을 켠다"는 설명은 틀렸다. 이미지의 기본값 `CHROMIUM_CONFINE=hide-only`는 토큰·로그인·로그 자리를 가리기만 한다. 독스트링과 티켓을 고쳤다. 티켓의 감싸개 위치와 설정 스크립트의 건너뛰기 조건(`INSTALLATION_COMPLETE`)도 고쳤다. 확인하지 않은 날짜(이미지가 바뀐 날)는 지웠다.
- 환경 줄 적기를 `_persist` 하나로 모았다. Docker 단계는 `dockerd`가 `PATH`에 없어도 데몬이 답하면 성공한다. 첫 `docker info`의 시간도 제한에 넣었다. "두 설치" 문구를 고쳤다. 빠진 시험(docker 없음, `PLAYWRIGHT_BROWSERS_PATH`)을 더했다.
- 백업 시험에서 지웠던 윈도 갈래를 되살렸다.

남긴 것:

- `/clear`·fork 뒤의 환경 이어짐은 재지 않았다. 다시 적어도 해가 없어(같은 줄이 한 번 더 적힌다) 재지 않고 둔다.
- pnpm 단계가 실패하면 브라우저 단계도 `browsers.json`을 못 읽었다고 알린다. 까닭 문장에 "web 의존성이 깔려야 읽는다"를 붙였고, 단계를 묶지는 않았다.
- Docker 단계가 pnpm보다 앞이라 훅의 시간 제한 240초 가운데 일부(길게는 60초)를 먼저 쓴다. 본 값은 훅 전체가 1.9초라 차례는 두었다.

## 확인

- 훅 시험, 백업 시험, 훅 러너 시험 180개 통과. 훅 페이로드 191건 어긋남 0.
- 변이 표 둘(`session_web_deps_mutations.toml`의 새로 쓰고 고친 24개, `root_permission_tests_mutations.toml`의 3개) 모두 기대대로 빨강.
- ruff, pyright, 타입 우회 검사, 지침 검사, 경계 검사 통과.
- 등록 모양으로 훅을 실제로 돌려(source `clear`) 0.9초에 끝나고 환경 파일에 `PATH` 줄과 스위치 줄이 적히는 것을 봤다.
- 고친 지침의 카나리아 `tools_rule_session_web_deps_hook.toml`: 통과 4.

## 커밋 첫 시도의 빨강

첫 커밋의 pre-commit에서 `web-verify`만 빨갰다. `ConversationPage.write.test.tsx`의 "에이전트를 고르고 보내면 ... 응답이 대화에 붙는다"가 `반가워`를 찾지 못했다(5333개 가운데 1개, 15955ms. 커밋 기록을 읽었다). pytest와 나머지 검사는 통과했다. 이 브랜치는 `web/`을 바꾸지 않았고, 그 파일만 따로 치면 52개가 8초에 통과했다. 부하에서 늦어진 것으로 보나 어림이다. 대기열 0306(ADR 0036)대로 다시 커밋하고 회차는 세지 않는다. 같은 파일의 알려진 흔들림(`continued-chat-test-reads-earlier-run-twice`)은 다른 시험이라 그 항목에 더하지 않았다.

## PR 직전 보안 리뷰 (`/security-review`, 커밋 `a069debb`)

CodeRabbit CLI가 이 컨테이너에 없어 대체 둘을 돌렸다(`which coderabbit`이 아무것도 내지 않았다). 보안 리뷰는 확신 0.8 이상의 HIGH·MEDIUM 지적이 없다. 서브에이전트가 코드와 이미지의 감싸개 스크립트를 읽어 낸 결과이고 명령은 돌리지 않았다.

참고로 낸 것 하나(지적 아님, 확신 약 0.3): 이제 `dockerd`가 세션마다 떠 있어, 브라우저가 먼저 뚫리면 `/var/run/docker.sock`으로 감싸개의 가리기를 돌아갈 수 있다. 클라우드 세션에서 Docker를 쓰는 것이 이 티켓의 목적이라 고치지 않고 PR의 남긴 위험에 적는다.

## PR 직전 버그·성능 리뷰 (`bug-perf-review`, 커밋 `a069debb`)

코드의 Critical·Major 지적은 없다. 유효 Minor 2건, 보류 Minor 1건이다.

- 고쳤다: 프로브 README의 변이 수가 41이었는데 표는 45개다(`grep -c`로 45, `origin/dev`는 29를 봤다).
- 고쳤다: 카나리아 명세의 일지 인용에 시각이 빠졌다.
- 남긴다(보류): `/clear`·fork 뒤 다시 적기는 훅 프로세스의 환경에 앞 세션의 환경 줄이 없을 때만 적는다. 그 환경에는 남고 새 세션의 Bash에는 이어지지 않는 동작이 있다면 아무것도 적지 않는다. 그런 동작의 근거는 없고 이 컨테이너에서는 `/clear`를 쳐 볼 수 없어 재지 않았다. PR의 남긴 위험에 적는다.

리뷰가 성립한다고 본 주장은 export 줄 중복, `dockerd` 없는 `PATH`, 감싸개 스위치, 시험 셋의 실패 주입이다. 시간 제한은 단계마다의 최소 1초 때문에 최악 약 247초라고 계산했다(등록 300초 안이라 고치지 않는다).

