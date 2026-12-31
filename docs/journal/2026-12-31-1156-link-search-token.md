# 일지: 검색 토큰 잇기로 Agent OS가 문서 검색 서버를 부른다 (deploy-package 08)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/08-link-search-token.md
>
> 다음 작업: .scratch/deploy-package/issues/08-link-search-token.md. 검색 토큰 잇기로 Agent OS가 문서 검색 서버를 부른다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 2.
> 시작 프롬프트: /implement .scratch/deploy-package/issues/08-link-search-token.md
> 브랜치: feature/08-link-search-token
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-1407-setup-env-and-certificates.md 의 "다음". 나란히 도는 티켓 .scratch/deploy-package/issues/05-setup-portal-key-and-site-files.md, .scratch/deploy-package/issues/09-backup-and-diagnostics.md
> 이어받을 상태: deploy-package 05는 함께 연 클라우드 세션이, 09는 사용자의 PC 세션이 맡아 모두 `deploy/reference/manage.sh`와 `tests/tools/test_manage.py`를 고친다. 먼저 병합된 쪽을 뒤의 쪽이 합쳐 맞춘다. 09의 진단 모으기는 이 티켓이 토큰의 상태를 더하는 상태 보기의 글을 그대로 담는다. 다음 작업으로 열지 않는 것: 05, 09(이미 맡은 세션이 있다), 06(05와 `setup`의 같은 함수를 고쳐 05가 병합된 뒤에 연다), 대기열 run-checks-out-of-memory-with-parallel-sessions와 tools/run_checks.py를 고치는 다른 대기열 항목(앞 세션 deploy-package 04가 전한 사용자 지시. 그 일의 PR이 dev에 병합될 때까지)
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `deploy/reference/manage.sh`에 `link-search [--replace]`를 더하고 상태 보기에 검색 토큰 칸을 더했다. 토큰이 거부됐거나 확인하지 못하면 `status`가 1로 끝난다.
- 확인 프로그램은 `serve` 컨테이너의 python에서 돈다. 프록시 판정은 `serve`의 HTTP 클라이언트(httpx2)가 고르는 전송으로 본다.
- 시험은 `tests/tools/test_manage_search.py`에 새로 두고 `test_manage.py`의 가짜 docker를 넓혔다. 05·09와 함께 고치는 파일의 충돌을 줄이려는 것이다.
- 진짜 Docker 프로브 `.scratch/deploy-package/probes/link_search_real/`. 최종 실행은 27회차 모두 측정이다.

## 프로브가 알려 준 것

- `.env`에 `HTTP_PROXY`가 있고 `NO_PROXY`에 `127.0.0.1`이 없으면 `serve`의 상태 확인(`127.0.0.1:8000/health`)이 프록시로 가 `serve`가 건강해지지 않는다. 단독 배포의 구성 파일에서 오는 동작이다. 안내 글은 `rag-engine`과 `127.0.0.1`을 함께 적게 하고, 안내 티켓(12)에 넘겼다.
- `link-search`는 `up -d`만 치므로 바로 친 `status`는 `serve`가 `starting`이라 1일 수 있다. 통합 시험 티켓(13)에 넘겼다.
- 네트워크에서 `server`를 떼면 `status`는 닿지 못함이고 `up`이 다시 잇는다.

## 셀프 리뷰 (`code-review`)

범위는 base `ee689047`, 커밋 0개, 작업 트리 전체(미추적 파일 3개 포함)다. 표준 축은 sonnet·high, 명세 축은 본 세션 모델이다. 두 축이 심각도를 매기지 않았다.

고친 것:
- 프로세스 목록 표지가 프로브 자신의 `revoke()`와 worker 확인의 명령줄만 보고도 참이 될 수 있었다(두 축). `manage.sh`를 부르는 동안에만 훑는다.
- 상태 확인이 프록시로 간 표지가 `URLError`라 다시 만든 직후의 접속 거부도 맞았다(표준 축). 이름 풀기 실패(`Errno -2`·`-3`)로 본다.
- 상태 보기가 컨테이너를 읽지 못한 것도 "떠 있지 않습니다"라고 했다(두 축).
- 토큰 명령이 1이 아닌 코드나 `--replace`로 실패하면 다음에 할 일이 없었다(명세 축).
- 서버가 답 없이 끊으면 "확인을 돌리지 못했습니다"가 됐다(명세 축). `broken`으로 따로 알린다.
- "`up`이 다시 잇습니다"는 확인하지 않은 말이었다(명세 축). 명세의 말로 바꾸고 프로브에 회차를 더해 봤다.
- 확인이 돌지 못했을 때의 안내가 `logs serve` 하나였다(명세 축). `ps -a serve`를 함께 적는다.
- "아무것도 바꾸지 않았습니다"는 네트워크를 만들었을 수 있어 틀렸다(표준 축). 토큰과 `.env`로 좁혔다.
- `NO_PROXY` 안내에 `127.0.0.1`이 없었다(두 축).
- 프로브 독스트링이 코드와 다른 곳, 시험의 실패 까닭 단언, 불리언 플래그(`_server`의 `endless`), `test_manage.py` 독스트링, 명세 문단의 토큰 꼴 서술(표준 축).

남긴 것과 까닭:
- `case $SEARCH_ANSWER`가 세 곳에 있다(냄새). 세 곳의 글과 종료 코드가 달라 둔다.
- 확인 프로그램이 `DOC_SEARCH_AUTHORIZATION`을 다시 적는다(냄새, Nit).
- 확인의 10초는 전체가 아니라 연결·읽기 단계마다의 한도다(명세 축, Nit). 컨테이너 안에서 전체 한도를 두려면 신호가 필요하고 윈도의 시험에는 그 신호가 없다.

## 검사

- `uv run pytest -q -n 4 tests/tools/test_manage.py tests/tools/test_manage_search.py tests/tools/test_manage_offline.py`: 276 passed.
- 변이 표 `link_search_mutations.toml`: 7개 모두 기대대로 빨강.
- `ruff`, `pyright`, `shellcheck`: 통과. 전체 검사는 커밋의 pre-commit이 판정한다.
- 첫 커밋 시도는 빨강 둘이었다. `web-verify`는 chromium이 죽었다는 오류였다(오류 글이 메모리 부족일 수 있다고 적는다. 같은 출력에서 시험 파일 312개, 시험 5987개는 통과했고 이 브랜치는 `web/`을 고치지 않았다). 변이 표 확인은 내 표의 표지 셋이 단언 풀이 줄이라는 것과, `link-search`가 `ensure_join_network` 호출을 더해 `manage_mutations.toml`의 원문 하나가 두 곳에 걸린다는 것이었다. 표지를 바꾸고 원문에 이어지는 줄을 더한 뒤 두 표를 다시 돌려 7개와 18개가 모두 기대대로였다.
- 둘째 커밋 시도는 pre-commit을 모두 지났다(`925021dc`).

## 인계 (커밋 뒤)

컨텍스트가 인계 문턱을 넘어 `925021dc` 뒤에 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/08-link-search-token`이었다. 사용자가 직접 친 말과 답을 기다리는 물음은 없다. 병합은 사용자에게 먼저 묻는다.

남은 단계:

1. `origin/dev`를 합친다. 커밋한 때의 dev(`f09b7886`)와는 함께 고친 파일이 없었다(`git diff --name-only HEAD...origin/dev`). 열린 PR #889가 `tests/tools/test_manage.py`를 고친다(`tools/sibling_overlap.py`의 출력).
2. PR 직전 리뷰(`docs/constitution/operations.md` 리뷰 파이프라인 2). `bug-perf-review`의 브리프에는 아래 "밀 주장"을 넣는다.
3. 티켓의 체크박스를 표시하고 `Status:`를 `done`으로 바꿔 `tools/plan_table.py`와 함께 커밋한다. 기능의 마지막 티켓이 아니다(12~14가 열려 있다. `.scratch/deploy-package/issues/`의 파일 이름을 본 것이다).
4. PR(base `dev`)을 열고 봇 회차를 거친 뒤 병합을 묻는다. 운영자가 올릴 때 손댈 것은 만들지 않는다고 판단해 제목에 느낌표를 붙이지 않는다(통합 배포의 묶음은 아직 판에 실리지 않는다. 명세 "티켓을 나눌 때 함께 둘 것"을 읽었다).

밀 주장(셀프 리뷰를 반영하며 새로 쓴 문장):

- `manage.sh`: "127.0.0.1 이 빠지면 serve 의 상태 확인(자기 /health)까지 프록시로 가 serve 가 건강해지지 않는다."
- `manage.sh`: "서버가 답 없이 연결을 끊으면 broken 이다."
- 명세 "검색 토큰 잇기"의 "티켓 08이 지으며 더 정한 것" 문단 전체.
- `probe.py` 독스트링의 "보는 것"과 "표지".

다음 작업으로 열지 않는 것(세션을 연 지시문에서 옮긴다): deploy-package 05와 09(이미 맡은 세션이 있다), 06(05가 병합된 뒤에 연다), 대기열 `run-checks-out-of-memory-with-parallel-sessions`와 `tools/run_checks.py`를 고치는 다른 대기열 항목(그 일의 PR이 `dev`에 병합될 때까지).

이 컨테이너에만 있는 것은 프로브가 지은 Docker 이미지와 Compose 2.20.2 실행 파일이다. 프로브를 다시 돌리면 `--skip-build` 없이 짓고, Compose 2.20.2는 `https://github.com/docker/compose/releases/download/v2.20.2/docker-compose-linux-x86_64`에서 받아 `<폴더>/cli-plugins/docker-compose`에 둔다. 바깥 통신을 가로채는 프록시 때문에 `--ca-bundle /root/.ccr/ca-bundle.crt`를 줬다.

## PR 직전 리뷰 (새 클라우드 세션)

`origin/dev`(`f09b7886`)를 합친 `bf33c2c1` 위에서 돌렸다. 함께 고친 파일은 없었다. `coderabbit` CLI가 이 컨테이너에 없어(`command -v coderabbit`가 아무것도 찍지 않았다) 리뷰 파이프라인 2의 대체 둘을 돌렸다.

### 보안 (`/security-review`)

지적 0건. HIGH·MEDIUM이 없어 거짓 양성을 거르는 단계는 돌릴 것이 없었다. 서브태스크가 읽기만 하고 본 것은 토큰이 새어 나갈 수 있는 자리(만들 때의 표준 출력, 명령 인자, `.env` 권한, 화면과 로그, 바깥 프록시, 새 명령의 입력)다. 서브태스크는 `create-reader-token`이 표준 오류에 토큰을 싣지 않는다는 것을 명세에 기댔고, 문서 검색 서버의 코드가 이 저장소에 없어 확인하지 못했다고 적었다.

### 버그·성능 (`bug-perf-review` 서브에이전트)

기준 `f09b7886`. Critical·Major 0건, Minor 5건(모두 유효), 오탐 3건. 다섯 건을 모두 고치기로 했다.

1. 서버가 연결을 리셋(RST)하면 "닿지 못했습니다"로 떴다. 서브에이전트가 확인 프로그램을 작은 소켓 서버에 불러 봤다(`fin → broken`, `rst → unreachable`). 이어진 뒤의 끊김이라 "잇는 네트워크가 끊겼다"는 안내가 틀리므로 프로그램을 고친다.
2. `manage.sh` 머리 주석의 `127.0.0.1` 문장에 `HTTP_PROXY`가 있을 때라는 전제가 빠졌다. 주석을 고친다.
3. 프로브 독스트링의 "못 보는 것"이 닿지 못함을 들었지만 프로브가 그 갈래를 잰다. 표지 문단은 종료 코드만 보는 회차 둘을 빠뜨렸다. 둘 다 고친다.
4. 명세의 "검색 요청을 보내는 것이 그 컨테이너" 문장이 `worker`를 빠뜨렸다. 문장을 고친다.
5. 상태 보기의 401 안내가 바로 `--replace`였다. `.env`에 새 토큰을 적고 `serve`를 다시 만들기 전에도 401이라, 그대로 치면 쓸 수 있는 토큰을 회수한다. `--replace` 없이 먼저 치게 고친다.

### 반영분의 셀프 리뷰 (`code-review`, 기준 `bf33c2c1`의 미커밋 변경)

명세 축(본 세션 모델): Critical·Major 0건, Minor 1건, Nit 3건. 모두 고쳤다.
- 명세의 401 안내가 두 곳에서 달랐다. 401 항목에 "검색 토큰 잇기는"을 붙이고 상태 보기는 티켓 08의 문단을 가리키게 했다.
- 상태 보기의 "확인하지 못했다" 까닭 목록에 연결 끊김을 더했다.
- 위의 3번 줄에서 빠뜨린 회차의 수를 둘로 고쳤다.
- 프로브의 "못 보는 것"에 500과 끊김을 더했다.

표준 축(sonnet·high): Critical·Major 0건, Minor 2건, Nit 2건. Minor 둘(명세의 401 항목, 회차의 수)과 Nit 하나(프로브의 "못 보는 것")는 위의 명세 축 반영이 이미 덮었다. 남은 Nit은 상태 보기 시험의 이름이 새 안내를 담지 않는 것이라 `…_1_이고_다시_치라고_먼저_알린다`로 바꿨다.

반영 뒤에 `origin/dev`(`e3105b94`, #889)를 한 번 더 합쳤다(충돌 없음). 관리 명령 시험 파일 셋은 277 passed다. 진짜 Docker 프로브는 이 반영(확인 프로그램의 예외 갈래, 상태 보기의 안내 글) 뒤에 다시 돌리지 않았다.

### 커밋과 마무리

- 반영분의 첫 커밋은 `web-verify`가 빨갰다. `DeleteScheduleDialog.stories.tsx`를 돌리던 브라우저의 연결이 끊겼다(`VITEST_BROWSER_CONNECTION_CLOSED`, 실행된 시험 6038개는 통과). 이 브랜치는 `web/`을 고치지 않았다. 그 시험 파일만 손으로 돌리면 통과해 코드를 고치지 않고 다시 커밋했고, pre-commit이 모두 지났다(`bb6626de`). 함께 도는 검사의 부하로 브라우저가 죽었다고 보는 것은 어림이다.
- 그 커밋 뒤 인계 계기가 왔지만 넘기지 않았다. 이 세션이 `인계: 커밋 뒤`로 열려 같은 경계에 다시 온 것이다(`handoff.md` 1).
- `origin/dev`를 한 번 더 합쳤다(`9bb63557`, #892. 함께 고친 파일 없음).

## 인계 (PR 연 뒤)

PR #894(base `dev`)를 연 뒤 컨텍스트가 인계 문턱을 넘어 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/08-link-search-token`이었다. 이 세션에서 사용자가 직접 친 말과 답을 기다리는 물음은 없다. 병합은 사용자에게 먼저 묻는다.

이 세션을 연 메시지(앱은 "사용자 입력이 아니다"라고 표시했다)는 위 "인계 (커밋 뒤)"를 받아 연 next-session 지시문이고, "이어받을 상태"가 `인계: 커밋 뒤`, "이번 요청 범위"가 `PR과 병합까지. 병합은 사용자에게 먼저 묻는다`였다.

남은 단계는 `merge.md` 2(봇 회차)부터다. 첫 `@coderabbitai review` 코멘트도 아직 남기지 않았다.

## 봇 회차 (새 클라우드 세션)

이 세션을 연 메시지(next-session 지시문, 앱은 "사용자 입력이 아니다"라고 표시했다). 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/08-link-search-token.md
>
> 다음 작업: .scratch/deploy-package/issues/08-link-search-token.md. 검색 토큰 잇기의 PR #894가 열려 있고 봇 리뷰 회차와 병합이 남았다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/08-link-search-token, git switch feature/08-link-search-token, git merge --ff-only origin/feature/08-link-search-token를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/08-link-search-token.md
> 브랜치: feature/08-link-search-token
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1156-link-search-token.md 의 "인계 (PR 연 뒤)"
> 이어받을 상태: 인계: PR 연 뒤. 구현, 리뷰 반영, 티켓 done 커밋까지 끝났고 PR #894(base dev)를 열었다. 남은 것은 next-session merge.md 2(봇 회차)부터다. 첫 @coderabbitai review 코멘트는 아직 남기지 않았다. 일지: docs/journal/2026-12-31-1156-link-search-token.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- `@coderabbitai review`를 남기고 `tools/wait_ci.py`로 기다렸다. `7f7d9233`의 검사는 모두 통과했다(`llm`은 base가 `dev`라 건너뜀). CodeRabbit은 `Review rate limited`라 리뷰가 없다.
- claude-review의 첫 회차(`5baf28fa`)는 지적 없음이고, 둘째 회차(`7f7d9233`)는 Minor 2건과 Nit 1건이다. 보류 까닭을 PR 코멘트에 남겼다. 뒤의 작업으로 넘긴 것은 없다.
- 로컬 모델 시험은 돌리지 않았다. 이 PR은 `docs/constitution/operations.md` LLM 테스트의 범위 경로를 고치지 않는다.

## 회고

후보 12건: 승인 7건(모두 이미 있는 대기열 항목의 회차), 기각 5건, 넘김 0건. 새 항목은 없고 이 세션에서 반영한 것도 없다. 새 훅이나 검사를 내지 않아 `tools/hook_report.py`는 돌리지 않았다.

승인(회차로 세는 것. 사건은 위의 "검사", "셀프 리뷰", "PR 직전 리뷰", "커밋과 마무리"와 이 세션의 일이다):

1. 커밋의 `web-verify`에서 `DeleteScheduleDialog.stories.tsx`의 브라우저 연결이 끊겼다 → `storybook-browser-connection-drops-precommit` 5회차. 다섯 번째라 그 항목의 처방(원인부터 가른다)이 chore 차례를 기다린다.
2. 커밋의 `web-verify`에서 chromium이 죽었다 → `vitest-chromium-page-crashes-in-run-checks` 2회차.
3. 변이 표의 표지와 원문 문제를 커밋 시도의 끝에서야 알았다 → `mutation-table-checked-late` 17회차.
4. 프로브의 표지가 느슨했다 → `probe-measured-mark-too-loose` 25회차.
5. 셀프 리뷰를 반영하며 쓴 문장이 PR 직전 리뷰에서 틀렸다 → `0347` 17회차.
6. 401 안내를 고치며 명세의 다른 한 곳을 남겼다 → `review-fix-missed-copied-predicate` 2회차.
7. 클라우드에서 `gh pr` 명령이 막혀 `gh api`로 새로 지었다 → `skills-call-gh-pr-blocked-in-cloud` 21회차.

기각:

- 지시문의 `git merge --ff-only`가 179개 파일의 요약(약 1만9천 자)을 찍었다: `hook_large_result`가 알렸다.
- 판정 도구를 파이프 뒤에 `tail`을 붙여 쳤다: 훅이 알렸다.
- `cd`로 하위 폴더에 들어가려 했다: 훅이 막았다.
- 셀프 리뷰와 PR 직전 리뷰가 잡은 나머지(상태 보기의 글, 401에 `--replace`를 바로 권한 안내): 리뷰가 제 몫을 했다.
- 컨테이너에 `coderabbit` CLI가 없었다: 규정된 대체 둘을 돌렸다.

## 다음

- PR #894의 병합. 사용자에게 먼저 묻는다.
- 병합 뒤의 deploy-package: `dev` `46c6f9db`에서 05는 `done`(#893)이고 06, 09, 12~16이 `ready-for-agent`다. 06은 05가 병합돼 열 수 있다. 09는 이 티켓을 시작할 때 다른 세션이 맡고 있었고 지금도 도는지는 보지 않았다. 12는 06과 09의 병합을 기다린다.
- 뒤로 넘긴 봇 지적: 없음.
- 위젯 관리 시험 `test_login_servers.py`의 0.3초 시험도 요청이 대역에 닿아야 지난다(아래 "CI의 시간 제한 시험"). 다시 빨개지면 기한을 넉넉히 늘린다.

## 인계 (봇 회차 뒤)

커밋 `b17888aa`(봇 회차와 회고의 일지, 대기열 회차) 뒤에 컨텍스트가 인계 문턱을 넘은 것을 훅이 알려 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/08-link-search-token`이었다. 이 세션에서 사용자가 직접 친 말과 답을 기다리는 물음은 없다. 병합은 사용자에게 먼저 묻는다.

남은 단계:

1. 이 커밋의 푸시가 부르는 검사를 `merge.md` 2의 대기대로 기다린다. claude-review는 셋째 회차라 Critical·Major만 고친다. 고친 것이 없으면 일지를 더 푸시하지 않는다.
2. 병합할지 사용자에게 묻는다(`merge.md` 5의 길). 물을 때 PR 본문 "남긴 위험"의 첫 줄(진짜 Docker 프로브는 PR 직전 리뷰를 반영하기 전의 판에서 돌았다)을 함께 알린다. 병합 방법은 squash다.
3. 병합 뒤의 뒷정리와 다음 작업은 `next-session`을 따른다.

회고(`retro`)는 위 "회고" 절로 끝났다. 열린 PR 가운데 #893(deploy-package 05)이 `deploy/reference/manage.sh`, `tests/tools/test_manage.py`, 변이 표, 명세, 프로브 README와 대기열 `mutation-table-checked-late`를 함께 고치고, #886이 대기열 항목 둘을 함께 고친다(`tools/sibling_overlap.py`의 출력). 먼저 병합된 쪽을 뒤의 쪽이 합쳐 맞춘다.

## 병합 대기 (새 클라우드 세션)

이 세션을 연 메시지(next-session 지시문, 앱은 "사용자 입력이 아니다"라고 표시했다). 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/08-link-search-token.md
>
> 다음 작업: .scratch/deploy-package/issues/08-link-search-token.md. 검색 토큰 잇기의 PR #894가 봇 회차를 마쳤고, 마지막 푸시의 검사 확인과 병합이 남았다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/08-link-search-token, git switch feature/08-link-search-token, git merge --ff-only origin/feature/08-link-search-token를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/08-link-search-token.md
> 브랜치: feature/08-link-search-token
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1156-link-search-token.md 의 "인계 (봇 회차 뒤)"
> 이어받을 상태: 인계: 커밋 뒤. 봇 회차, 회고, 일지의 "다음"까지 끝냈고 푸시했다. 남은 것은 마지막 푸시(4fe86286)의 검사 대기(merge.md 2의 대기. claude-review는 셋째 회차라 Critical·Major만 고친다)와 그 뒤 merge.md 5의 병합 길이다. CodeRabbit은 시간당 한도로 리뷰가 없었다. 일지: docs/journal/2026-12-31-1156-link-search-token.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- `4fe86286`의 검사는 모두 통과했다(`llm`은 건너뜀). claude-review 셋째 회차는 Minor 2건과 Nit 1건이라 보류 까닭을 PR 코멘트에 남겼다.
- `@coderabbitai review`를 다시 남기고 기다리는 사이 `dev`가 `46c6f9db`로 앞서(#891, #893) 충돌이 나 합쳤다. 푼 곳은 둘이다. `probes/README.md`는 `dev`가 고친 `setup_real`·`setup_mutations` 두 줄에 이 브랜치의 `link_search` 두 줄을 더했다. 대기열 `mutation-table-checked-late`는 `dev`가 17회차를 먼저 써서 이 브랜치의 것을 18회차로 옮겼다(위 "회고" 3의 "17회차"는 적은 때의 번호다).
- 합친 트리에서 관리 명령 시험 파일 셋이 315 passed이고, 변이 표 셋(`link_search`, `manage`, `setup`)의 원문이 한 번씩 있다(`tools/mutate.py --check`). 전체 검사는 병합 커밋의 pre-commit이 판정한다.

## CI의 시간 제한 시험 (같은 세션)

`e3d21dcc`의 `python-tools-widget-admin`이 두 번(첫 실행과 실패한 잡만 다시 돌린 것) 같은 시험 하나로 빨갰다. `test_operator_login.py`의 제한 시간 시험이고 증상은 둘째 요청이 대역에 닿은 기록이 없는 것이다. 이 PR은 `widget-admin/`과 그 시험을 고치지 않았고 같은 `dev` 커밋 `acb6456a`의 CI는 통과였다. 원칙 II대로 시험을 고치지 않고 사용자에게 물었고, 사용자가 `이 PR에서 시험 고치기`를 골랐다.

진단(`diagnosing-bugs`). 아래의 진단 플러그인은 세션 스크래치패드의 것이라 커밋하지 않았고, 수는 손으로 본 것이다.

- CI와 같은 명령(`pytest tests/tools tests/widget_admin`, 한 프로세스)을 로컬에서 돌리며 GC 시간을 찍었다. 위젯 관리 시험 구간의 전체 GC(2세대)가 0.4~0.9초 걸렸다. 이 실행에서는 대상 시험은 통과하고 `test_portal_openness.py`의 제한 시간 시험이 빨갰고, 그 시험이 도는 동안 0.6초짜리 GC가 찍혔다.
- 갱신 요청을 보내기 직전에 0.5초 멈춤을 넣으면 CI와 같은 단언 실패가 났고, 빼면 통과했다.
- CI에는 GC 기록이 없어 CI의 원인이 이것이라는 것은 어림이다. 이 PR의 머리에서만 난 까닭도 시험 수가 늘어 GC 시점이 밀렸다고 보는 어림이다.

고친 것. 두 시험의 제한 시간을 0.3초에서 3초로 늘렸고, `test_portal_openness.py`의 대역 지연은 3초에서 30초로 늘렸다(`tests.md`의 "기한 전에 끝나야 할 일이 있는 사례만 넉넉한 기한"). 1초 멈춤을 넣고 고치기 전에는 둘 다 빨갰고, 고친 뒤에는 멈춤이 있어도 없어도 둘 다 통과했다. 이어서 `dev`(#896, #898)를 충돌 없이 합쳤다.

뒤로 넘긴 일: `test_login_servers.py`의 "상태를 묻지 못하면" 시험도 0.3초 안에 요청 넷이 대역에 닿아야 지나는 같은 모양이다(코드를 읽은 것). 빨개진 적은 보지 않아 이 PR에서는 고치지 않는다.

`dev`가 다시 앞서(#899, deploy-package 06) 합쳤다. 충돌은 `probes/README.md`(양쪽 줄을 모두 남겼다)와 대기열 넷이다. `dev`가 같은 회차를 먼저 써서 이 브랜치의 것을 `mutation-table-checked-late` 19회차, `probe-measured-mark-too-loose` 26회차, `skills-call-gh-pr-blocked-in-cloud` 22회차, `storybook-browser-connection-drops-precommit` 7회차로 옮겼다(위 글의 번호는 적은 때의 것이다). 사용자가 이 세션에 `병합은 묻지 말고 진행해줘.`라고 말해, 위 "병합은 사용자에게 먼저 묻는다"는 이 말로 갈음한다.

글자 충돌 없이 합쳐진 곳에서 뜻의 충돌이 하나 났다. `tests/tools/test_manage.py`의 가짜 docker에 `compose run` 갈래가 둘(이 브랜치의 프록시 판정, 06의 모델 매니페스트) 생겨 bash가 먼저 것만 타면서 관리 명령 시험 97개가 빨갰다. 두 갈래를 하나로 합쳐 넘어온 작업 이름(`judge`)으로 가르자 관리 명령 시험 셋과 가짜 모델 서버 시험이 384 passed였다. `manage.sh`에는 같은 이름의 함수나 맨 위 변수가 겹치지 않았다(이름만 뽑아 겹침을 손으로 봤다).
