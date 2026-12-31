# 일지: 처음 채우기 돕기가 모델 서버를 잇는다 (deploy-package 06)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 `create_session`으로 보낸 것이고 앱은 "사용자 입력이 아니다"라고 표시했다. 이 절을 쓸 때까지 사용자가 직접 친 말은 없다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/06-setup-model-server.md
>
> 다음 작업: .scratch/deploy-package/issues/06-setup-model-server.md. 처음 채우기 돕기가 모델 서버를 잇는다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/deploy-package/issues/06-setup-model-server.md
> 브랜치: feature/06-setup-model-server
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-1138-setup-portal-key-and-site-files.md 의 "다음"
> 이어받을 상태: deploy-package 05(PR #893)는 dev에 병합됐다. 08(PR #894, 클라우드 세션)과 09(사용자의 PC 세션)는 이미 맡은 세션이 있고 deploy/reference/manage.sh와 tests/tools/test_manage.py를 함께 고친다. 먼저 병합된 쪽을 뒤의 쪽이 합쳐 맞춘다. 출시 후보 PR(dev에서 main으로)은 2026-12-31 사용자가 PC 세션에서 "이번엔 안 냄"이라고 답해 열지 않았다. 다음 작업으로 열지 않는 것(사용자 지시): 08, 09, 대기열 run-checks-out-of-memory-with-parallel-sessions와 tools/run_checks.py를 고치는 다른 대기열 항목(그 일의 PR이 dev에 병합될 때까지)
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

커밋 뒤 인계로 연 세션의 첫 메시지(next-session 지시문). 이것도 사용자가 직접 친 말이 아니다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/06-setup-model-server.md
>
> 다음 작업: .scratch/deploy-package/issues/06-setup-model-server.md. 처음 채우기 돕기가 모델 서버를 잇는다(남은 것은 변이 실행, 티켓 done, PR, 병합)
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/06-setup-model-server, git switch feature/06-setup-model-server, git merge --ff-only origin/feature/06-setup-model-server를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/06-setup-model-server.md
> 브랜치: feature/06-setup-model-server
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1523-setup-model-server.md
> 이어받을 상태: 인계: 커밋 뒤. 구현과 셀프 리뷰 반영은 커밋 5857df10에 끝났으니 다시 구현하거나 셀프 리뷰를 다시 돌리지 않는다. PR은 아직 없다. 일지의 "인계 (커밋 뒤)" 절에 적은 남은 일(변이 표, 프로브 README의 행, 티켓 done과 전체 계획, origin/dev 합치기, PR과 merge.md)부터 한다. 병합은 사용자에게 먼저 묻는다. 다음 작업으로 열지 않는 것(사용자 지시): deploy-package 08(PR #894, 이미 맡은 세션이 있다), 09(사용자의 PC 세션), 대기열 run-checks-out-of-memory-with-parallel-sessions와 tools/run_checks.py를 고치는 다른 대기열 항목(그 일의 PR이 dev에 병합될 때까지). 일지: docs/journal/2026-12-31-1523-setup-model-server.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

PR을 연 뒤의 인계로 연 세션의 첫 메시지(next-session 지시문). 앱이 "사용자 입력이 아니다"라고 표시했다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/deploy-package/issues/06-setup-model-server.md
>
> 다음 작업: .scratch/deploy-package/issues/06-setup-model-server.md. PR #899의 봇 회차를 돌고 회고와 "다음"을 적은 뒤 사용자에게 물어 병합한다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/06-setup-model-server, git switch feature/06-setup-model-server, git merge --ff-only origin/feature/06-setup-model-server를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/deploy-package/issues/06-setup-model-server.md
> 브랜치: feature/06-setup-model-server
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-31-1523-setup-model-server.md
> 이어받을 상태: 인계: PR 연 뒤. PR #899(base dev)를 열었고 @coderabbitai review 코멘트는 아직 남기지 않았다. 구현, 셀프 리뷰, PR 직전 리뷰, 변이 실행, 티켓 done은 끝났으니 다시 하지 않고 .claude/skills/next-session/merge.md 2(봇 회차)부터 한다. 병합은 사용자에게 먼저 묻는다. 다음 작업으로 열지 않는 것(사용자 지시): deploy-package 08(PR #894, 이미 맡은 세션이 있다), 09(PR #897), 대기열 run-checks-out-of-memory-with-parallel-sessions와 tools/run_checks.py를 고치는 다른 대기열 항목(그 일의 PR이 dev에 병합될 때까지). 일지: docs/journal/2026-12-31-1523-setup-model-server.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 한 일

- `manage.sh setup`이 모델 서버의 주소(`--model-url`), 모델 이름(`--model-name`), 키(화면에서 글자를 보이지 않게, 또는 환경 변수 `MODEL_SERVER_API_KEY`)를 받는다. serve 이미지의 컨테이너 안 파이썬 글이 플러그인 볼륨의 `models/model-server/plugin.toml`을 읽고, 서버의 읽기 코드로 판정하고, 쓴다. `AGENT_OS_MODEL`을 `model-server`로 적고 키는 Agent OS 폴더의 `.env`에만 둔다.
- 키를 `.env`에 적는 꼴은 큰따옴표와 `\`, `"`, `$` 앞의 `\`다(`.scratch/deploy-package/probes/model_key_env/`, 192회차).
- 가짜 모델 서버에 듣는 주소, 혼자 뜨는 진입점, 받은 요청을 내주는 경로를 더했다.
- 명세 "모델 서버와 모델 파일"에 티켓 06이 더 정한 것을 적었다.

티켓의 글자와 다르게 정한 것: 운영자가 `AGENT_OS_MODEL`에 다른 모델을 골랐고 모델 파일이 바뀌지 않았으면, 다시 친 `setup`은 그 줄을 두고 알린다. 티켓은 "그 이름으로 바꾼다"이고, 명세의 "다른 값을 주면 그 값과 그 값에서 나온 칸만 고친다"를 따랐다.

## 셀프 리뷰 (`code-review`)

범위는 base `46c6f9db`, 커밋 0개, 작업 트리(미추적 프로브 넷 포함). 표준 축은 sonnet·high, 명세 축은 본 세션 모델이다. Critical은 없었다. 표준 축은 Major 3과 Minor·Nit, 명세 축은 Minor 2, Nit 4를 냈다.

고친 것:
- Major: `local-model`의 변이 표 원문이 가짜 모델 서버의 변경으로 0번이 됐다. 원문을 옮겼다.
- Major: 새 변이 표의 표지 13개 중 11개가 도구의 품질 확인에서 거부됐다(시험 원문의 글 8, 단언 풀이 줄 3). 실행 중에만 나오는 글로 바꿨고, 키를 보이지 않게 받는 시험은 `-s`를 뺀 변이가 시간 초과가 아니라 단언으로 빨개지게 고쳤다.
- Major: `ThreadPoolExecutor`의 `result(timeout=)`는 `with`를 나갈 때 `readline`을 기다려 제한이 걸리지 않는다. `tools/probe_kit.py`의 `LineReader`로 바꿨다.
- 명세 Minor: 첫 설치에서 주소가 거부된 뒤 안내한 명령만으로는 인증서 옵션이 빠져 2로 끝났다. 함께 줄 것과 키를 적지 않았다는 것을 알린다.
- 명세 Minor: 운영자가 `api_key_env`를 다른 이름으로 바꾼 때의 키 안내가 어긋났다. 쓴 뒤의 키 칸을 컨테이너 글이 돌려주고 그 이름으로 알린다.
- Minor·Nit: 키 칸이 새로 서면 `up`을 알린다, 따옴표로 적은 칸 이름도 고친다, 거부 시험 둘에 까닭 단언, 플러그인 이름과 키 변수 이름을 컨테이너 글에 인자로 넘긴다, `setup_real` 프로브에 새 옵션, 프로브의 느슨한 표지, 명세와 독스트링의 거짓이 된 문장, 프로브 `README.md`의 빠진 행.

리뷰 전에 스스로 고친 것: 키를 `.env`에 먼저 적으면 주소가 거부된 뒤의 `up`이 새 키를 옛 모델 서버에 보낸다. 모델 파일이 판정을 지난 뒤에 적는다.

남긴 것: 표준 입력 네 줄과 `1`/`0` 두 값(Data Clumps, 판단 항목). `README.md` "재지 못한 것"의 키 항목은 기록으로 두고 뒤에 잰 것을 덧붙였다.

## 검사

- 리뷰 반영 뒤 `tests/tools/test_manage.py`와 `tests/adapters/test_fake_model_server.py`가 235 passed다. 그 뒤 시험 도우미 `_type_key`와 주석 하나를 고쳤고, 커밋의 pytest가 그 판을 돌렸다.
- 진짜 Docker 프로브 `setup_model_real/`을 리뷰 반영 뒤에 다시 돌려 16회차가 모두 측정이었다(Engine 29.10.2, Compose 5.8.1과 2.20.2). `model_key_env/`도 다시 돌려 192회차였다.
- 첫 커밋 시도는 web 시험 하나로 빨갰다(`ConversationPage.test.tsx`의 "끝 실행을 뺀 100개까지만 거슬러 읽고", 1 failed, 6080 passed). 이 브랜치는 `web/`을 고치지 않았고, 그 파일만 돌리면 55 passed라 코드를 고치지 않고 다시 커밋했다.
- 커밋 `5857df10`의 pre-commit이 모두 통과했다(pytest, web-verify, pyright, lint-imports, ruff 등). e2e와 사진 비교는 돌리지 않았다. 바꾼 것이 통합 배포의 관리 명령과 그 시험·문서라 `CLAUDE.md`의 계기에 들지 않는다.
- 변이 표는 아직 돌리지 않았다(`mutate.py --check`의 원문과 표지 확인만 통과했다).

## 인계받은 세션의 검사

- 리뷰 반영 뒤 `tests/tools/test_manage.py`와 `tests/adapters/test_fake_model_server.py`가 236 passed다.
- 커밋 `7ebaddd2`의 pre-commit이 모두 통과했다. 그 전의 시도 둘은 실패했다. 첫째는 새 시험의 긴 줄(`ruff check`)이었고, 둘째는 `web-verify`에서 `CreateAccountDialog.stories.tsx`를 돌리던 브라우저의 연결이 끊긴 처리하지 않은 오류 1건이었다(`Tests 6221 passed`). 그 파일만 `pnpm -C web exec vitest run`으로 돌리면 4 passed라 코드를 고치지 않고 다시 커밋했다. 끊긴 까닭은 가르지 않았다.
- 변이 표를 모두 돌렸고 기대대로다: `model_server_mutations.toml` 16, `setup_mutations.toml` 20, `manage_mutations.toml` 18, `offline_mutations.toml` 11(`manage.sh`를 겨눠 함께 돌렸다), `fake_model_server_mutations.toml`의 5번 1.
- 진짜 Docker 프로브 `setup_model_real/`은 알림 둘을 더한 뒤에 다시 돌리지 않았다. 더한 것은 `setup`이 찍는 글이고 가짜 docker의 시험이 본다.

## PR 직전 리뷰

인계받은 세션이 `origin/dev`(`ba2f5b99`)를 합친 뒤(`b6ee7617`, 충돌 없음) 돌렸다. CodeRabbit CLI는 클라우드 컨테이너에 없어 대체 둘(`/security-review`, `bug-perf-review`)을 나란히 돌렸다.

- `/security-review`: HIGH 0건, MEDIUM 0건. 탐색 서브태스크의 후보가 없어 거르는 서브태스크는 띄우지 않았다. 주소와 모델 이름의 TOML 쓰기, 키의 `.env` 따옴표 처리, 키가 인자·화면·로그에 나가는 길, 컨테이너의 권한을 봤다. 주소를 바꾸며 키를 비우면 옛 키가 새 서버로 가는 것은 명세가 정한 동작이라 세지 않았다.

- `bug-perf-review`: Critical·Major 0건, Minor 2건. 서브에이전트가 가짜 docker로 `setup`을 불러 두 출력을 봤다. 둘 다 고치는 값이 작아 PR 전에 고쳤다. 고치기 전의 코드에서 새 단언 둘이 빨간 것을 `pytest -k`로 봤다.
  - 떠 있는 서버에서 주소와 키를 함께 바꾸면 `up` 전까지 옛 키로 새 주소에 가는데 알림이 그것을 말하지 않았다. 켜기를 치라고 알릴 때 주소가 바뀌었으면 그 사실을 함께 알린다.
  - 운영자가 고른 `AGENT_OS_MODEL`이 모델 파일의 키 칸만 바뀌어도 `model-server`로 바뀌고 화면에 말이 없었다. 판정 규칙은 그대로 두고 옛 값을 알린다. 명세의 같은 문단에 두 알림을 더했다.
  - 오탐 3건: 키 입력 중 Ctrl-C 뒤의 터미널 상태, 첫 설치의 마운트, 깨진 모델 파일의 까닭 글에 실리는 값.

## PR 봇 회차

- claude-review의 첫 회차(헤드 `ef97391d`)는 "지적 없음"이다(`gh api repos/njh6803/agent-os/issues/899/comments`로 손으로 봤다).
- CodeRabbit은 `@coderabbitai review`에 무료 한도 초과("Review limit reached", 같은 명령)로 답해 리뷰가 없었다. 보안·버그 축은 위 "PR 직전 리뷰"의 대체 둘이 그 몫이다.
- 로컬 모델 시험은 돌리지 않았다. 바꾼 경로(`deploy/`, `tests/`, `.scratch/`, `docs/`)가 `docs/constitution/operations.md` LLM 테스트의 병합 조건 범위에 없다.
- 그사이 `dev`에 커밋 하나(`3b3b5589`)가 더 들어왔다. 이 브랜치와 겹치는 파일이 없고 `git merge-tree`에서 충돌이 없었다. 뒤에 푸시 훅이 뒤처진 브랜치를 막아 `git merge origin/dev`로 합쳤다. 합친 상태의 `uv run python tools/run_checks.py`는 `web-verify`만 빨갰다(`Tests 6211 passed`, 처리하지 않은 오류 1건: `DisableAccountDialog.stories.tsx`를 돌리던 브라우저의 연결이 끊겼다). 코드를 고치지 않고 `pnpm -C web verify`를 다시 돌려 종료 코드 0을 받았다. 끊긴 까닭은 가르지 않았다. `ruff check`, `ruff format --check`, `tools/sibling_overlap.py`도 지났다.

## 회고

후보 13개: 승인(회차) 8, 넘김 0, 기각 5.

승인은 모두 "회차로 세는 것"이라 새 항목을 쓰지 않았고 이 세션에서 반영한 것도 없다.

| 사건 | 더한 대기열 항목 | 회차 |
|---|---|---|
| 변이 표의 원문 0번과 표지 품질 확인을 셀프 리뷰에 이르러서야 봤다 | `mutation-table-checked-late` | 18 |
| 파이썬 프로브와 시험의 제한 시간이 걸리지 않는 꼴을 셀프 리뷰가 잡았다 | `node-probes-miss-probe-rules`(0339를 이은 열린 항목) | 12 |
| 프로브 `README.md`의 새 변이 표 행을 빠뜨려 셀프 리뷰가 잡았다 | `probe-readme-row-missing-for-new-mutation-table` | 4 |
| 프로브의 느슨한 표지를 셀프 리뷰가 잡았다 | `probe-measured-mark-too-loose` | 25 |
| 커밋의 web-verify가 `CreateAccountDialog.stories.tsx`에서 브라우저 연결 끊김으로 빨갰다 | `storybook-browser-connection-drops-precommit` | 5, 6 |
| `merge.md`가 드는 `gh pr checks`가 클라우드에서 HTTP 403이었다 | `skills-call-gh-pr-blocked-in-cloud` | 21 |
| 새 세션을 열 깊이가 없는데(`get_session`의 `lineage`가 `depth` 7, `limit` 8) `커밋 뒤` 인계 계기가 왔고, `handoff.md`대로 넘기지 않았다 | `handoff-trigger-repeats-at-depth-limit` | 17 |
| `uv run python -c`의 큰따옴표 코드에 든 백틱을 셸이 명령으로 풀어 대기열 문장의 낱말 셋이 빠졌고, 커밋 전에 고쳤다 | `backtick-inside-double-quoted-code-runs-as-command` | 4 |

`storybook-browser-connection-drops-precommit`은 다섯 번째가 되어 chore 계기다. 그 항목의 반영 후보에 `tools/run_checks.py`가 있어, 사용자가 말한 그 파일의 일이 `dev`에 병합되기 전에는 열지 않는다.

기각:
- heredoc 상한, 파이프로 자른 판정 명령, `cd web`: 기존 훅이 그 자리에서 막거나 알렸다.
- 린트 없이 커밋한 긴 줄, `&&` 체인 뒤의 옛 기록을 새 결과로 읽은 것: 기존 검사와 지침이 그 자리에서 드러냈고 리뷰가 잡은 사건이 아니다.
- 첫 인계의 "변이를 먼저"가 `tools/mutate.py`의 차례와 달랐던 것: 한 번이고 잃은 것이 없다.
- 큰 도구 결과(`git merge --ff-only`의 diffstat, 대기열 도구의 출력): 큰 결과 알림 훅이 알렸다.
- 거짓이 된 명세·독스트링 문장을 셀프 리뷰가 고친 것: 리뷰가 제 몫을 했다.

일지에만 남기는 것: `ConversationPage.test.tsx`의 "끝 실행을 뺀 100개까지만" 시험이 첫 커밋에서 한 번 빨갰다. 부하에서만 빨간 시험의 종류라 대기열 306이 그 값을 받아들이고 닫았다.

만료할 항목은 없었다.

## 다음

- PR #899(base `dev`)를 병합한다. 병합은 사용자에게 먼저 묻는다.
- 병합해도 지금 새로 열 `deploy-package` 티켓은 없다. 08(PR #894)과 09(PR #897)는 맡은 세션이 있고, 12는 08과 09가 병합되어야 열 수 있다. 08과 09 가운데 늦게 병합한 세션이 12를 연다.
- #894와 #897은 `deploy/reference/manage.sh`, `tests/tools/test_manage.py`, 명세, 프로브 `README.md`가 이 PR과 겹친다. 이 PR이 먼저 병합되면 두 세션이 `origin/dev`를 합쳐 맞춘다. #894는 이 회고가 회차를 더한 대기열 항목 넷도 고쳤으므로(`uv run python tools/sibling_overlap.py`의 출력), 늦게 병합하는 쪽이 회차 번호를 이어 매긴다.
- `manage.sh`를 나누자는 제안(PR #882에서 나온 `PLACE_CERTIFICATES`의 별도 파일)은 아직 정하지 않았다. 명세 "묶음의 배치"를 바꾸는 일이다.
- 다음 작업으로 열지 않는 것(사용자 지시. 그 일의 PR이 `dev`에 병합될 때까지): 대기열 `run-checks-out-of-memory-with-parallel-sessions`와 `tools/run_checks.py`를 고치는 다른 대기열 항목.

## 인계 (PR 연 뒤)

- 이 세션의 제목: `feature/06-setup-model-server`.
- 여기까지: 남은 일이던 `origin/dev` 합치기, PR 직전 리뷰와 반영, 변이 실행, 티켓 `done`을 마치고 PR #899(base `dev`)를 열었다. `@coderabbitai review` 코멘트는 아직 남기지 않았다.
- 남은 일: `next-session` `merge.md` 2(봇 회차)부터, 그 뒤 회고(`retro`)와 "다음"까지 적고 병합한다. 병합은 사용자에게 먼저 묻는다.
- 사용자가 아직 답하지 않은 질문은 없다. 이 세션은 사용자의 PC에 붙어 있지 않았다.
- 회고감: 인계받은 세션에서는 시험의 긴 줄을 커밋 전 린트 없이 커밋해 전체 검사 한 번을 버렸다. 판정 명령을 파이프로 자른 것을 훅이 두 번 짚었다. 긴 heredoc과 `cd web`이 훅에 한 번씩 막혔다. 일지의 첫 인계가 "변이를 먼저" 돌리라고 적었지만 `tools/mutate.py`의 규칙은 PR 직전 리뷰 반영 뒤라 차례를 바꿨다.

## 인계 (커밋 뒤)

- 이 세션의 제목: `feature/06-setup-model-server`.
- 여기까지: 구현, 셀프 리뷰 반영, 커밋 `5857df10`, 이 일지의 커밋과 푸시. PR은 아직 없다.
- 남은 일:
  - 변이를 돌린다(`PYTHONUTF8=1 uv run python tools/mutate.py <표>`). `.scratch/deploy-package/probes/`의 `model_server_mutations.toml`, `setup_mutations.toml`, `manage_mutations.toml`은 전체이고(`manage.sh`와 `test_manage.py`를 고쳤다), `.scratch/local-model/probes/fake_model_server_mutations.toml`은 원문을 고친 "요청을 응답한 뒤에 적는다"를 고른다.
  - `.scratch/deploy-package/probes/README.md`에 `model_server_mutations.toml` 행을 더한다.
  - 티켓의 체크박스를 표시하고 `done`으로 바꾼 뒤 `uv run python tools/plan_table.py`를 돌려 커밋한다.
  - `origin/dev`를 합친다. 커밋 시점에 `acb6456a` 등 커밋 둘이 앞서 있었고 이 브랜치의 파일과 겹치지 않았다.
  - PR(base `dev`)을 열고 PR 직전 리뷰와 `next-session` `merge.md`의 순서를 밟는다. 병합은 사용자에게 먼저 묻는다.
- 열린 PR #894(deploy-package 08)가 `manage.sh`, `test_manage.py`, 명세, 프로브 `README.md`를 함께 고친다. 먼저 병합된 쪽을 뒤의 쪽이 합친다.
- 스크래치패드의 Compose 2.20.2 실행 파일은 넘어가지 않는다. 다시 받는 주소와 해시는 `probes/README.md`의 `join_shape` 행에 있다. 이미지 여섯도 다시 지어야 한다.
- 사용자가 아직 답하지 않은 질문은 없다(병합은 아직 묻지 않았다). 이 세션은 사용자의 PC에 붙어 있지 않았다.
- 회고감: heredoc 상한 훅에 두 번 막혔다. 린트에서 멈춘 `&&` 체인 뒤의 옛 기록을 새 결과로 한 번 읽었다. 표지를 고를 때 도구의 품질 확인을 리뷰 뒤에야 돌렸다. 시간 제한이 걸리지 않는 `ThreadPoolExecutor` 꼴을 프로브와 시험에 썼고 표준 축이 잡았다. web 시험 하나가 부하에서 빨갰다.
