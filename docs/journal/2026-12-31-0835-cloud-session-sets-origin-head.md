# 일지: 클라우드 세션이 시작될 때 `origin/HEAD`를 세운다 (harness cloud-session-sets-origin-head)

## 사용자 프롬프트 (원문)

세션을 연 첫 메시지(next-session 지시문). 부모 세션이 만든 것이고 앱은 "사용자 입력이 아니다"라고 표시했다.

> 대기열 cloud-session-clone-has-no-origin-head을 티켓 .scratch/harness/issues/cloud-session-sets-origin-head.md로 쓰고 한다
>
> 다음 작업: 받는 세션이 쓸 .scratch/harness/issues/cloud-session-sets-origin-head.md. 클라우드 세션의 클론에 `origin/HEAD`가 없어 PR 직전 보안 리뷰 앞에서 손으로 세우는 일을 없앤다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 2 중 1.
> 시작 프롬프트: 대기열 cloud-session-clone-has-no-origin-head을 티켓 .scratch/harness/issues/cloud-session-sets-origin-head.md로 쓰고 한다
> 브랜치: chore/cloud-session-sets-origin-head
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/agents/issue-tracker.md, docs/journal/2026-12-30-2338-live-model-check-and-deploy-guide.md의 "다음". 나란히 여는 다른 티켓은 .scratch/harness/issues/constitution-lists-llm-portal-login-case.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 도는 세션의 대기열 항목은 견주지 못했다
> 이번 요청 범위: PR과 병합까지

## 한 일

- 세션 시작 훅 `tools/hook_session_web_deps.py`에 준비 하나를 더했다. `origin/HEAD`가 커밋을 가리키지 않으면 `dev`를 가리키게 세우고, `origin/dev`를 받은 적이 없는 클론이면 먼저 받는다. 받지 못하면 `main`으로 대신 세우지 않고 까닭과 손으로 칠 명령을 알린다.
- 시험을 먼저 써 빨강(`ImportError`, 새 이름이 없다)을 본 뒤 구현했다. 새 시험은 진짜 git의 임시 저장소에서 돈다.
- 변이 표 `.scratch/harness/probes/session_web_deps_mutations.toml`에 열 행을 더하고, 새 코드 때문에 원문이 두 곳에서 일치하게 된 행 하나를 좁혔다. 셀프 리뷰를 반영한 뒤 표는 55행이고, `uv run python tools/mutate.py <표> 7 44 46 47 48 49 50 51 52 53 54 55`를 돌려 48번의 표지만 어긋나 고친 뒤 `<표> 48`로 다시 빨강을 봤다.
- `docs/constitution/operations.md`에 있던, 클라우드 세션의 클론은 `origin/HEAD`가 dev일 것이라는 어림을 본 사실과 훅의 동작으로 고쳤다. 헌법 판은 3.4.12다. 3.4.11은 형제 PR #859가 먼저 매겼다(`tools/sibling_overlap.py`가 알렸다). 틀린 사실의 고침이라 ADR은 내지 않았다.
- 대기열 `cloud-session-clone-has-no-origin-head`와 `cloud-clone-has-no-origin-head`를 닫았다.

## 본 것

- 이 세션의 클론에도 `origin/HEAD`가 없었고, 세션이 시작될 때 받은 원격 추적 ref는 `origin/dev`와 작업 브랜치 둘이었다(`git for-each-ref refs/remotes`와 reflog의 시각으로 손으로 봤다).
- 이 컨테이너에서 훅을 등록 모양 그대로 부르니 출력 0바이트, 종료 0으로 끝나고 `origin/HEAD`가 `origin/dev`를 가리켰다(손으로 봤다).
- GitHub에서 `main`만 깊이 50으로 받은 임시 클론에 함수를 부르니 `dev`를 받고 1.3초 만에 세웠고, `git merge-base origin/HEAD HEAD`가 됐다(손으로 봤다). 셀프 리뷰를 반영한 뒤의 코드로 다시 돌려 1.6초였고, 이 컨테이너에서도 `origin/HEAD`를 지우고 훅을 다시 부르니 `origin/dev`를 가리켰다(손으로 봤다).
- 새 클라우드 세션의 실제 시작에서 훅이 세우는 것은 보지 못했다. 이 세션의 인계 깊이가 8/8이라 자식 세션을 열 수 없다. 병합 뒤 처음 여는 클라우드 세션에서 `git symbolic-ref refs/remotes/origin/HEAD`로 본다.
- `.claude/rules/tools.md`를 `writing-for-agents`를 부르기 전에 고쳤다. 부른 뒤 다시 봐, 훅 독스트링과 겹치는 동작 설명을 뺐다.

## 셀프 리뷰

### 명세 축 (고정점 fb493a91, 미커밋)

Critical·Major 없음, 범위 넘침 없음. 지적 다섯과 판정은 아래와 같다. 반영은 표준 축이 끝난 뒤에 한다.

1. Minor, 고친다: 프로브 README의 변이 총수가 45로 남았다(지금 53).
2. Minor, 고친다: `dev`를 받지 못했을 때 까닭이 종료 코드뿐이다. git이 낸 오류 글을 싣는다.
3. Minor, 고친다: 오래 갈라진 얕은 클론은 `dev` 받기가 전체 이력을 받아 뒤 단계의 시간을 쓸 수 있고, merge-base가 없으면 `origin/HEAD...`가 여전히 실패한다. 단계를 맨 뒤로 옮기고 `operations.md`에 푸는 명령을 적는다.
4. Nit, 고친다: `operations.md`의 손 절차가 좁은 refspec 클론에서 `origin/dev`를 만들지 못한다. 전체 refspec 명령을 적는다.
5. Nit, 남긴다: `git remote get-url`의 모든 실패를 "원격 없음"으로 읽는다. 그런 깨진 저장소는 앞의 git 훅 설치 단계가 먼저 알린다고 어림한다(재지 않았다).

### 표준 축 (같은 고정점)

Critical·Major 없음. 지적과 판정은 아래와 같다.

1. Minor, 고쳤다: 프로브 README의 총수(55)와 새 설명의 자리.
2. Minor, 고쳤다: 루트 `README.md`와 `KICKOFF.md`의 준비 목록에 `origin/HEAD`가 없었다. `KICKOFF.md`가 훅과 그 시험만 복사하게 안내하므로, 기준 브랜치 대조 시험은 `tests/tools/test_base_rule.py`로 옮겼다.
3. Minor, 고쳤다: 못 보는 것의 hotfix와 merge-base 항목에 시험이 없었다. 두 시험을 더했다.
4. Minor, 고쳤다: `git remote get-url`의 모든 실패를 원격 없음으로 읽었다. `git remote` 목록으로 바꿔, 목록을 못 읽으면 까닭을 알린다. 명세 축 5번도 이것으로 닫혔다(남긴다던 판정을 바꿨다).
5. Nit, 고쳤다: 티켓의 따옴표 인용, `operations.md`의 손 명령과 merge-base 단서, 독스트링의 `git diff`, 원격에 dev가 없는 저장소의 서술.
6. Minor(판단), 고쳤다: 단계를 맨 뒤로 옮겼다.
7. Nit(판단), 고쳤다: `_quiet`가 `_output`과 겹쳐 없앴다. 받기의 오류 글도 이제 알림에 실린다(명세 축 2번).

### 반영하며 본 것

`_quiet`를 없애며 `_output`을 임시 파일로 받게 바꿨다가 되돌렸다. 파이프로 되돌리는 변이가 초록이었고, CPython 3.12.3의 `subprocess.run`은 시간 제한을 넘기면 윈도에서만 파이프를 끝까지 읽는다(그 함수의 소스를 읽었다). 이 훅은 클라우드의 리눅스에서만 돈다.

다시 돌린 것: `ruff check`, `ruff format --check`, pyright(고친 세 파일), `test_hook_session_web_deps.py`와 `test_base_rule.py`(97개 통과). 전체 검사는 커밋의 pre-commit에 맡긴다.

카나리아 `.scratch/harness/probes/canary/tools_rule_session_web_deps_hook.toml`: 기대 문구에 `origin/HEAD` 세우기를 더해 `tools/canary.py`로 돌렸고 통과 4, 실패 0이었다(클라우드 컨테이너, claude 2.1.358). `tools.md`를 원천으로 든 다른 명세는 고친 문장과 무관해 돌리지 않았다.

## 커밋 게이트

첫 커밋 시도는 둘에서 막혔다. web-verify는 `CreateAccountDialog.stories.tsx`를 돌리던 중 브라우저 연결이 끊겨 오류 1개였다(5644개 통과, 대기열 `storybook-browser-connection-drops-precommit`의 2회차). 이 브랜치는 `web/`을 고치지 않아 다시 커밋한다. 변이 표는 원문을 고친 행에 `expect_output`이 없다고 막아, 그 행만 돌려 본 실패 출력에서 표지를 골라 적었다.

## 인계와 기준 브랜치

커밋 뒤 인계 계기가 왔으나 넘기지 않았다. `get_session`의 계보가 `depth` 8, `limit` 8이라 `handoff.md`의 인계하지 않는 때에 든다.

`origin/dev`(#851, #859)를 합쳤다. 헌법 README의 판 줄이 충돌해 3.4.12를 남겼고, #859가 3.4.11로 병합돼 비워 두었다던 문장은 지웠다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어(`which coderabbit cr`가 1) 대체 둘을 돌렸다.

### 보안 (`/security-review`, `origin/dev...HEAD`)

HIGH·MEDIUM 취약점 없음. 식별 서브태스크가 지적을 내지 않아 거르는 서브태스크는 띄우지 않았다. 확인한 것은 새 git 호출이 셸 없이 인자 목록으로 뜨는 것, 손으로 칠 명령이 `shlex.join`으로 감싸지는 것, 실패 글에 실리는 git 출력이다. `fetch` 실패 글의 원격 URL 속 로그인 정보는 git이 가린다고 리뷰가 적었고, 리뷰도 확인하지 않았다고 했다.

### 버그·성능 (`bug-perf-review`)

Minor 1건, 유효 1건. Critical·Major 없음.

1. 고쳤다: `KICKOFF.md`는 `BASE_BRANCH`를 바꾸라고만 해, 함께 복사한 훅 시험이 빨개진다. 시험의 `dev` 이름도 바꾼다고 적었다.

리뷰는 새로 쓴 문장 다섯도 밀었다. 응답하지 않는 원격에 4초 제한을 주면 4.01초에 돌아왔고, `operations.md`의 손 명령과 `--unshallow`는 깊이 1 클론에서 됐다고 보고했다(서브에이전트가 손으로 본 것이고 이 세션이 다시 돌리지 않았다).

## 봇 회차 (PR #861)

1회차(헤드 `59cbd41`): claude-review "지적 없음". CodeRabbit은 무료 한도에 걸려 리뷰하지 않았다(요약 코멘트 "Review limit reached"를 읽었다). CI는 `python-tools-widget-admin`과 그것을 모으는 `verify`가 빨갰다.

- 실패한 시험은 `test_dev_를_받지_못하면_main_으로_대신_세우지_않고_까닭을_준다` 하나였다(잡 로그, 1 failed, 7726 passed).
- 까닭: CI의 git은 2.56.1이고 이 컨테이너는 2.43.0이다. `alpine/git`(2.56.1) 컨테이너에서 같은 순서를 돌리니, refspec 없는 `git fetch origin`은 없는 `origin/HEAD`를 스스로 만들었고, refspec을 준 fetch는 만들지 않았고, `followRemoteHEAD never`를 주면 둘 다 만들지 않았다(손으로 봤다). 시험이 준비하며 친 fetch가 `origin/HEAD`를 `main`으로 세워 훅이 할 일이 없다고 봤다.
- 고침: 시험의 클론에 `remote.origin.followRemoteHEAD never`를 둔다. 훅은 refspec을 주어 받으므로 바꾸지 않았다.
- 확인: `git`을 그 컨테이너로 넘기는 감싸개를 `PATH` 앞에 두고 관련 시험을 돌렸다. 고치기 전 1 failed, 15 passed, 고친 뒤 16 passed였다(손으로 봤다).

## 선택 화면의 답 (2026-12-31)

화면 하나에 질문 둘을 물었다. 첫 시도 둘은 `hook_choice_facts`가 막아, 설명의 사실을 대 보고 다시 불렀다. 답은 아래와 같다.

> 질문: PR #861은 헌법 파일(docs/constitution/operations.md, 에이전트가 따르는 운영 규칙 문서)의 틀린 문장 하나를 고칩니다. 옛 문장은 '클라우드 세션의 클론은 origin/HEAD(원격의 기본 브랜치를 적어 두는 표시)가 dev일 것'이라는 재 보지 않은 어림이었습니다. 새 문장은 '그 표시가 없었고, 세션 시작 훅이 dev로 세운다. 그래도 없으면 명령 두 개를 치고, 받은 이력이 짧아 비교가 실패하면 이력을 마저 받는다'입니다. CI가 모두 통과하면 dev에 병합할까요?
> 답: "CI 통과하면 병합 (Recommended)": 이 문장 고침을 승인합니다. CI가 모두 초록이면 dev에 squash 병합합니다

> 질문: 회고에서 하나 여쭙니다. dev를 합치면 푸시 전에 전체 검사(이번 커밋에서 약 15.5분)를 손으로 다시 돌리는 규칙이 있습니다. 이번에는 검사 중에 dev가 두 번 앞서가서, 마지막 병합 뒤에는 린트와 관련 시험만 돌리고 푸시했습니다(전체 검사는 CI가 다시 합니다). 이 규칙을 어떻게 할까요?
> 답: "규칙 그대로, 횟수만 세기 (Recommended)": 지금은 규칙을 바꾸지 않고 대기열(나중에 반영할 일 목록)에 1회로 적습니다

## 회고

후보 여덟, 승인(회차로 세기) 다섯, 넘김 하나(위 답), 기각 셋. 이 세션에서 반영한 것은 없고 만료한 항목도 없다(`tools/queue_open_rows.py`).

승인. 모두 대기열에 회차로 셌다.

1. `.claude/rules/tools.md`를 `writing-for-agents` 전에 고쳤다(지침 위반, 처방한 항목이 있다): `agent-docs-rule-edited-before-skill`, 3회차.
2. 훅에 준비를 더하며 `KICKOFF.md`와 `README.md`를 고치지 않아 셀프 리뷰가 잡았다(`CLAUDE.md` 작업 규약 4): `kickoff-list-missed-with-new-hook-step`, 2회차.
3. 넘길 수 없는 깊이의 세션에 인계 계기가 커밋마다 왔다: `handoff-trigger-repeats-at-depth-limit`, 5회차. 고침으로 승인된 항목이고 chore 배치의 조건을 채웠다.
4. 첫 커밋 전에 `tools/sibling_overlap.py`가 `origin/dev`가 앞선 것을 찍었는데 당기지 않았다: `behind-base-found-after-first-commit`, 4회차.
5. web 스토리 시험의 브라우저 연결 끊김: `storybook-browser-connection-drops-precommit`, 2회차(커밋 게이트 절에서 이미 더했다).

넘김 하나는 `merge-reverify-loops-while-dev-moves`(1회차, 사용자 승인)다.

기각.

- 새 git에서만 빨간 시험: CI가 그 자리에서 잡았다.
- 40줄이 넘는 heredoc을 세 번 쳤고 커밋 제목이 72자를 넘었다: 훅이 그 자리에서 막았다.
- 변이 표의 표지를 시험 이름으로 골랐고, 원문을 고친 행에 표지가 없었다: `tools/mutate.py`가 막았다.

## 다음

1. PR #861 병합. 사용자가 선택 화면에서 "CI 통과하면 병합"을 골랐다(위 "선택 화면의 답"). CI가 모두 초록이면 squash로 병합한다.
2. 병합 뒤 처음 여는 클라우드 세션에서 `git symbolic-ref refs/remotes/origin/HEAD`가 `refs/remotes/origin/dev`를 내는지 본다. 새 세션의 실제 시작에서 훅이 세우는 것은 아직 보지 못했다.
3. 다음 작업은 `next-session` 결정표로 정한다. 다만 아래 둘은 열지 않는다. 다른 클라우드 세션("클라우드 세션 중재")이 사용자의 PC 세션이 하고 있다고 알렸고, 두 PR이 dev에 병합되면 이 안내는 끝난다. 지시문을 내면 이 두 줄을 함께 적는다.
   - 티켓 `.scratch/pilot-release/issues/01-gemma4-new-file-on-24gb-gpu.md`(브랜치 `feature/01-gemma4-new-file-on-24gb-gpu`, `tools/llm_local.py`).
   - 대기열 `run-checks-out-of-memory-with-parallel-sessions`와 그 티켓 `.scratch/harness/issues/run-checks-share-memory.md`(브랜치 `chore/run-checks-share-memory`, `tools/run_checks.py`). "어디로"의 대상이 `tools/run_checks.py`인 다른 항목(`run-checks-help-starts-full-run`, `storybook-browser-connection-drops-precommit`, `storybook-module-fetch-fails-precommit`)도 뺀다.
4. 이 세션은 `depth` 8, `limit` 8이라 새 세션을 열 수 없다.
