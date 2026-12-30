# 일지: answer-eval 티켓 12, 평가가 도는 동안 설정이 바뀌었으면 알린다

브랜치 `feature/12-settings-changed-while-running`, 클라우드 세션(워크트리 없음), 기준 `origin/dev` `80b9482a`.

## 사용자 프롬프트

세션을 연 지시문(원문).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/12-settings-changed-while-running.md
>
> 다음 작업: .scratch/answer-eval/issues/12-settings-changed-while-running.md. 평가가 도는 동안 설정이 바뀌었으면 알린다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2.
> 시작 프롬프트: /implement .scratch/answer-eval/issues/12-settings-changed-while-running.md
> 브랜치: feature/12-settings-changed-while-running
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-1842-judge-model-and-accuracy.md의 "다음". 나란히 도는 티켓은 .scratch/answer-eval/issues/11-human-verdict-routes.md, .scratch/answer-eval/issues/24-write-fifty-expected-answers.md
> 이어받을 상태: answer-eval 09는 다른 세션이 PR #835로 하고 있어 이 묶음에서 뺐다
> 확인할 선행 조건: 앞의 클라우드 세션에는 `-m llm`에 쓸 `ANTHROPIC_API_KEY`가 없었고, `request_credential`의 입력 칸은 Anthropic 주소를 받지 않았다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 구현

- 지문은 새 모듈 `evaluation/fingerprint.py` 하나가 뜬다. 서버(시작)와 worker(시도, 판정)가 같은 함수를 부른다. 저장할 칸(`settings_fingerprint`, `judge_fingerprint`)은 앞 티켓이 이미 만들어 두어 마이그레이션이 없다.
- `read_evaluation`에 `settings_changed`와 `judge_changed`(`{changed, total}` 또는 `null`)를 더했다.
- 명세와 티켓이 정하지 않아 정한 것: `settings_changed`는 시도를 모두 센다(티켓의 "시작할 때와 다른 시도의 수와 전체의 수"). `judge_changed`는 자리의 결과에 든 모델 판정을 센다(명세 "셈"의 "숫자는 모두 자리의 결과에서 센다"). 티켓 20에 메모를 남겼다.
- 시험은 `tests/test_evaluation_settings_http.py`(관리 API와 worker 한 바퀴)와 `tests/evaluation/test_fingerprint.py`다. HTTP 시험의 첫 실행은 응답에 칸이 없어 빨강이었다.
- 구현 뒤에 쓴 시험이 지키는 가드는 `.scratch/answer-eval/probes/fingerprint_mutations.toml`로 겨눴고, 셀프 리뷰를 반영한 뒤의 10개가 모두 기대대로 빨강이었다. 첫 판의 표지 둘은 pytest가 사전을 줄여 찍어 어긋나, diff 줄로 바꿨다.
- `-m llm`은 돌리지 못했다. 이 환경에 `ANTHROPIC_API_KEY`와 `.env`가 없다(직접 확인). 지시문이 입력 칸의 거절을 이미 적어 `request_credential`은 다시 부르지 않았다.

## 셀프 리뷰

`/code-review`, 고정점 `origin/dev`(`80b9482a`), 커밋 전 작업 트리. 표준 축은 Critical·Major가 없었고, 명세 축은 Major 하나, Minor 하나, Nit 둘을 냈다.

고친 것:

- (명세, Major) 연결에 없는 서버를 적은 공통 규칙 줄이 지문에 들어, 그 에이전트에 걸리지 않는 줄을 고쳐도 알림이 떴다. 공통 표의 `서버:` 줄은 서버가 매니페스트의 `mcp`에 있을 때만 넣는다. 시험을 먼저 더해 빨강을 봤다.
- (표준, 명세 Minor) 두 표를 합쳐 셈해, 공통 표의 줄을 에이전트 표로 옮겨 실행이 실패해도 알림이 없을 수 있었다. 표를 따로 넣는다.
- (표준, 명세) 기본값인 칸을 지문에서 빼는 동작을 지키는 시험이 없었다. 직접 지은 설정의 해시를 고정한 시험을 더했다.
- (표준) 스킬의 글을 읽다 난 뜻밖의 예외의 시험을 더했다.
- (표준) `Changed`를 `ChangedCount`로 바꿨다.
- (표준, 명세 Nit) 규칙 파일이 없으면 `UNREADABLE`이 아니라 빈 규칙이라고 모듈 독스트링에 적었다.
- (명세 Nit) `settings_changed`가 시작하지 못한 시도와 도는 중인 시도도 센다는 것을 티켓 20의 메모에 적었다. 화면의 문구를 짓는 티켓이 받는다.

남긴 것:

- (표준, Nit) 서버와 worker에 "판정 모델이 없으면 `None`"이 한 줄씩 겹친다. 두 줄뿐이라 함수로 뽑지 않는다.
- (표준) `CONTEXT.md`의 "_Avoid_: 지문"은 도구 정의의 해시에 관한 항목이고, 이 기능의 명세가 이미 "지문"을 쓴다.

반영하며 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장):

- `_rules` 독스트링: "공통 표의 `서버:` 줄은 서버가 매니페스트의 `mcp`(`servers`)에 있어야 걸린다. 맨 도구 이름 줄은 연결 전에는 그 도구가 있는지 몰라 모두 넣고, 매니페스트를 읽지 못하면 공통 줄을 모두 넣는다. 에이전트 표는 연결에 없는 것을 적은 줄이 실행을 실패시키므로 모두 넣고, 그래서 두 표를 가른다."
- 모듈 독스트링: "규칙 파일은 없으면 빈 규칙이라 `UNREADABLE`이 아니다."
- 고정 해시 시험의 독스트링: "빨갛다면 지문의 모양이 바뀐 것이고, 그러면 이미 끝난 평가를 다시 돌릴 때 설정이 바뀐 것으로 읽힌다. 매니페스트에 기본값이 있는 칸을 더하는 것으로는 바뀌지 않아야 한다."

반영 뒤에 돌린 것: 관련 시험 411개, pyright, lint-imports, ruff, 규칙 두 개의 카나리아(각 4/4), 관리 화면 e2e(21개)가 초록이다. 전체 검사는 커밋의 pre-commit에 맡긴다.

첫 커밋 시도는 pre-commit의 검사가 모두 통과하고도 종료 코드 1이었다. `.git/hooks`에 `pre-commit`과 똑같은 `pre-commit.legacy`가 깔려 `installed in migration mode`가 났다. 대기열 `concurrent-hook-install-leaves-legacy-hook`이 적은 것과 같은 일이고, 이번에도 훅 파일의 시각이 카나리아가 `claude -p` 둘을 동시에 띄운 무렵이었다(원인은 다시 만들어 보지 않았다). `uv run pre-commit install -f --hook-type pre-commit --hook-type commit-msg`로 다시 깔고 커밋했다.

커밋 `36fb92e8`의 pre-commit은 모두 통과했다(pytest, web-verify, pyright 포함. 헌법 판 검사와 프로브 인용 검사는 볼 파일이 없어 `Skipped`).

## 인계

세션 컨텍스트가 문턱을 넘어 `커밋 뒤` 경계에서 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/12-settings-changed-while-running`이었다. 사용자가 답하지 않은 질문은 없고, 이 세션은 사용자의 PC에 붙어 있지 않았다. 병합은 사용자에게 먼저 묻는다.

남은 단계:

- 티켓 12를 `done`으로 바꾸고 `uv run python tools/plan_table.py`를 돌려 커밋한다(PR 열기 전).
- PR 직전 리뷰(`docs/constitution/operations.md` 리뷰 파이프라인 2). "셀프 리뷰" 절의 밀 주장을 브리프에 넣는다. 셀프 리뷰를 반영하며 시험을 고쳤으므로 변이 표를 한 번 더 돌릴지 그 절차대로 본다.
- 푸시, PR(base `dev`), 봇 회차, 병합 여부를 사용자에게 묻기, 회고, 다음 작업 지시문.
- 열린 PR #830과 #835가 같은 파일을 함께 고친다(`tools/sibling_overlap.py`의 목록). 나중에 병합하는 쪽이 충돌을 푼다.


## 이어받은 세션: PR 직전 리뷰

세션을 연 지시문(원문).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/12-settings-changed-while-running.md
>
> 다음 작업: .scratch/answer-eval/issues/12-settings-changed-while-running.md. 평가가 도는 동안 설정이 바뀌었으면 알린다. 구현은 끝났고 남은 것은 PR과 병합이다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/12-settings-changed-while-running, git switch feature/12-settings-changed-while-running, git merge --ff-only origin/feature/12-settings-changed-while-running를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/12-settings-changed-while-running.md
> 브랜치: feature/12-settings-changed-while-running
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-29-2246-settings-changed-while-running.md의 "셀프 리뷰"와 "인계"
> 이어받을 상태: 인계: 커밋 뒤 docs/journal/2026-12-29-2246-settings-changed-while-running.md. 구현, 셀프 리뷰 반영, 커밋, 푸시까지 했다(PR은 아직 없다). 남은 것은 티켓 done 커밋, PR 직전 리뷰, PR, 봇 회차, 병합 묻기, 회고, 다음 지시문이다. 앞 세션을 연 부모 세션 session_01Jrpw5WQYMTdNYj3461ragg 에 끝나거나 막히면 send_message로 결과를 한 줄 알린다
> 확인할 선행 조건: 앞의 클라우드 세션에는 `-m llm`에 쓸 `ANTHROPIC_API_KEY`가 없었고 `request_credential`의 입력 칸은 Anthropic 주소를 받지 않았다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- 이 환경에는 `coderabbit` 명령이 없어 리뷰 파이프라인 2의 대체 둘(`/security-review`, `bug-perf-review`)을 나란히 돌렸다. 이 클론에 `origin/HEAD`가 없어 `git remote set-head origin dev`를 먼저 쳤다.
- `/security-review`(서브태스크 하나): High·Medium 없음. 지적이 없어 오탐 거르기 단계는 돌리지 않았다. 따라간 것은 API 입력과 매니페스트 값이 경로가 되는 자리, 응답과 로그에 나가는 값, 라우트 권한, 읽기가 코드를 실행하지 않는지다.
- `bug-perf-review`(기준 `80b9482a`): Critical·Major 없음, Minor 1건. 밀 주장 다섯은 어긋남이 없다고 보고했다(함수를 부른 것과 코드를 읽은 것이 섞여 있다. `worker.md`의 판정 지문 문장은 `runner.py`를 읽기만 했다). 그 리뷰는 데이터베이스가 필요한 HTTP 시험, 변이 표, 카나리아 결과는 다시 돌리지 않았다.
- 고친 것: (Minor) 티켓 20의 메모는 다시 돌린 적이 있으면 `total`이 자리의 수보다 크다고 적었는데, 판정만 다시 받은 경우에는 틀렸다. 자리가 아니라 시도를 센다고, 답을 다시 실행하면 늘고 판정만 다시 받으면 늘지 않는다고 고쳐 적었다. `runner.py`에서 판정만 받는 자리가 `_judge_answer`만 부르는 것을 읽었다.
- 리뷰를 반영한 커밋 뒤의 `커밋 뒤` 계기는 넘겨받은 경계와 같아 인계하지 않았다(`handoff.md` 1의 셋째).
- PR #839를 열었다(base `dev`). `-m llm`은 돌리지 못해 PR 본문과 티켓에 그렇게 적었다.

### 인계(PR 연 뒤)

세션 컨텍스트가 문턱을 넘은 채 `PR 연 뒤` 경계에 와서 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/12-settings-changed-while-running`이었다. 사용자가 답하지 않은 질문은 없고, 이 세션은 사용자의 PC에 붙어 있지 않았다. 병합은 사용자에게 먼저 묻는다.

남은 단계: `merge.md` 2(봇 회차)부터다. `@coderabbitai review` 코멘트는 아직 남기지 않았고 PR 감시도 걸지 않았다. 그 뒤 병합 여부를 사용자에게 묻고, 회고, 다음 작업 지시문이다.

## 이어받은 세션: 봇 회차와 병합

세션을 연 지시문(원문).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/12-settings-changed-while-running.md
>
> 다음 작업: .scratch/answer-eval/issues/12-settings-changed-while-running.md. 평가가 도는 동안 설정이 바뀌었으면 알린다. PR #839를 열었고 남은 것은 봇 회차와 병합이다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/12-settings-changed-while-running, git switch feature/12-settings-changed-while-running, git merge --ff-only origin/feature/12-settings-changed-while-running를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/12-settings-changed-while-running.md
> 브랜치: feature/12-settings-changed-while-running
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-29-2246-settings-changed-while-running.md의 "인계(PR 연 뒤)", .claude/skills/next-session/merge.md
> 이어받을 상태: 인계: PR 연 뒤 docs/journal/2026-12-29-2246-settings-changed-while-running.md. PR #839(base dev)를 열었다. 구현과 리뷰는 끝났으니 merge.md 2(봇 회차)부터 한다. `@coderabbitai review` 코멘트는 아직 없고 PR 감시도 걸지 않았다. 앞 세션을 연 부모 세션 session_01Jrpw5WQYMTdNYj3461ragg 에 끝나거나 막히면 send_message로 결과를 한 줄 알린다
> 확인할 선행 조건: `-m llm`에 쓸 `ANTHROPIC_API_KEY`가 클라우드 세션에 없었고 `request_credential`의 입력 칸은 Anthropic 주소를 받지 않았다
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- 봇 회차(헤드 `63a0544c`): 검사가 모두 통과했다(`llm` 잡은 base가 dev라 건너뜀). claude-review는 지적 없음. CodeRabbit은 `Review rate limited`(무료 한도)라 리뷰가 없었다. 그 몫은 PR 직전에 돌린 `/security-review`와 `bug-perf-review`이고 PR 본문에 적혀 있다.
- 로컬 모델 시험: 바뀐 소스가 `admin/`, `evaluation/`, `worker/`뿐이라 병합 조건의 범위에 들지 않아 돌리지 않았다.

### 사용자의 답(선택 화면, 글자 그대로)

> 질문: PR #839(평가가 도는 동안 설정이 바뀌면 알려 주는 기능)를 dev에 병합할까요? 자동 검사는 모두 통과했고 claude-review 지적은 없습니다. CodeRabbit은 무료 한도에 걸려 이번에는 리뷰하지 못했고, 실제 AI 모델을 부르는 시험(-m llm)은 API 키가 없어 돌리지 못했습니다. 병합 전에 일지와 회고 기록 커밋을 하나 더 올립니다.
> 답: 통과하면 병합 (Recommended): 새 커밋을 올린 뒤 검사가 다시 모두 통과하면 squash(커밋 하나로 합치기)로 병합합니다. 새 지적 때문에 코드를 고치게 되면 병합 전에 다시 여쭙겠습니다.
>
> 질문: 클라우드 세션에는 실제 AI 모델을 호출하는 시험(-m llm)에 필요한 Anthropic API 키가 없어, 이 시험을 계속 건너뛰고 있습니다. 앞으로 어떻게 할까요?
> 답: 지금처럼 둠 (Recommended): 이 시험은 dev에서 main으로 올리는 PR의 CI나 내 PC에서 돌립니다. 대신 문제를 dev에 병합한 뒤에야 알 수 있습니다.

### 인계(커밋 뒤)

세션 컨텍스트가 문턱을 넘은 채 회고 커밋 뒤의 `커밋 뒤` 경계에 와서 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/12-settings-changed-while-running`이었다. 사용자가 답하지 않은 질문은 없고, 이 세션은 사용자의 PC에 붙어 있지 않았다.

남은 단계:

- 이 커밋 푸시 뒤의 검사와 `claude-review`를 기다린다(`merge.md` 2). `claude-review`는 둘째 회차부터다. CodeRabbit은 한도에 걸려 아직 리뷰한 적이 없다.
- `merge.md` 5대로 병합하고, next-session 순서 2(다음 작업)를 밟는다.
- 병합은 사용자에게 먼저 묻는다. 이 세션에서 사용자가 "통과하면 병합"을 골랐지만(위 답) 새 세션은 다시 묻는다.

## 이어받은 세션: dev 충돌과 병합

세션을 연 지시문(원문).

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/answer-eval/issues/12-settings-changed-while-running.md
>
> 다음 작업: .scratch/answer-eval/issues/12-settings-changed-while-running.md. 평가가 도는 동안 설정이 바뀌었으면 알린다. PR #839의 남은 것은 마지막 푸시의 검사, 병합 묻기, 병합과 그 뒤 단계다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/12-settings-changed-while-running, git switch feature/12-settings-changed-while-running, git merge --ff-only origin/feature/12-settings-changed-while-running를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/answer-eval/issues/12-settings-changed-while-running.md
> 브랜치: feature/12-settings-changed-while-running
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-29-2246-settings-changed-while-running.md의 "인계(커밋 뒤)"와 "다음", .claude/skills/next-session/merge.md
> 이어받을 상태: 인계: 커밋 뒤 docs/journal/2026-12-29-2246-settings-changed-while-running.md. 첫 봇 회차와 회고, 일지 푸시까지 했다. merge.md 2(봇 회차)부터 하고, 마지막 푸시 뒤의 `@coderabbitai review` 코멘트는 아직 없다. PR 감시는 걸지 않았다. 앞 세션을 연 부모 세션 session_01Jrpw5WQYMTdNYj3461ragg 에 끝나거나 막히면 send_message로 결과를 한 줄 알린다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- 헤드 `efedd052`에 `@coderabbitai review`를 남기고 `tools/wait_ci.py 839`를 띄웠다. 그 도구는 "충돌"로 끝났다. answer-eval 24(PR #838)가 dev에 병합된 뒤였다.
- `origin/dev`를 합쳤다. 충돌은 `.scratch/retro-queue/cloud-session-clone-has-no-origin-head.md` 하나였다(`git status --porcelain`). 두 브랜치가 같은 항목에 14회차를 적어, 먼저 병합된 쪽을 14회차로 두고 이 브랜치의 것을 15회차로 옮겼다.

- 헤드 `a35af592`의 검사는 모두 통과했고 claude-review는 지적이 없었다(`tools/wait_ci.py`의 출력과 PR 코멘트). CodeRabbit은 한도에 걸렸다.

사용자의 답(선택 화면, 글자 그대로).

> 질문: PR #839(평가가 도는 동안 설정이 바뀌면 알려 주는 기능)를 dev 브랜치에 병합할까요? 최신 dev를 합친 뒤 자동 검사가 모두 통과했고 claude-review 지적은 없습니다. CodeRabbit은 무료 한도에 걸려 이번에도 리뷰하지 못했습니다(약 16분 뒤에 다시 가능). 실제 AI 모델을 부르는 시험(-m llm)은 아직 한 번도 돌지 않았고, 나중에 dev에서 main으로 올리는 PR에서 처음 돕니다.
> 답: 지금 병합 (Recommended): squash(커밋 하나로 합치기)로 dev에 병합합니다. 코드는 claude-review와 PR 전 리뷰를 거쳤고, CodeRabbit의 리뷰는 받지 못한 채입니다.

- 답을 받은 뒤 병합 직전에 다시 보니 PR이 또 충돌했다. design-reverse-sync 13(PR #836, 문서만)이 dev에 병합됐고, 겹친 파일은 같은 대기열 항목이었다. 먼저 병합된 쪽이 15회차라 이 브랜치의 것을 16회차로 옮겼다. 코드는 바뀌지 않아 받은 승인대로 검사가 다시 통과하면 병합한다.

## 회고 (이어받은 세션)

후보 4개: 승인 2(모두 열린 대기열 항목의 회차), 기각 2, 넘김 0.

| 일어난 일 | 판정과 조건 | 간 자리 |
|---|---|---|
| 같은 대기열 항목의 승인 줄이 두 번 충돌해, 병합 커밋과 pre-commit과 CI를 다시 돌렸다 | 승인. 열린 항목이 처방한 사건(회차) | `queue-approval-line-conflict-again` 7회차(이 세션에서 6·7회차) |
| 반영·병합 스킬이 시키는 `gh pr …` 대신 `gh api` 명령을 새로 지었다(`gh pr`는 쳐 보지 않았고, 환경 안내가 막힌다고 적었다) | 승인. 열린 항목이 처방한 사건(회차) | `skills-call-gh-pr-blocked-in-cloud` 7회차 |
| 백그라운드 커밋이 도는 동안 세션 밖의 Stop 훅이 커밋하지 않은 변경을 알렸다 | 기각. 저장소의 훅이 아니고 잃은 것이 없다 | 일지에만 |
| 앞에 둔 `sed -i … /dev/null`이 실패해 `&&` 뒤의 충돌 풀기 스크립트가 쓰이지 않았다 | 기각. 곧바로 드러났고 다시 써서 풀었다 | 일지에만 |

이 세션에서 반영한 것은 없다.

## 회고

후보 5개: 승인 3(모두 열린 대기열 항목의 회차), 기각 1, 넘김 1.

| 일어난 일 | 판정과 조건 | 간 자리 |
|---|---|---|
| 클라우드 클론에 `origin/HEAD`가 없어 `/security-review` 전에 손으로 만들었다 | 승인. 열린 항목이 처방한 사건(회차) | `cloud-session-clone-has-no-origin-head` 16회차(dev를 합치며 번호를 옮겼다. 14회차와 15회차는 먼저 병합된 answer-eval 24와 design-reverse-sync 13의 것이다) |
| git 훅이 `pre-commit.legacy`와 함께 깔려, 검사가 모두 통과한 커밋이 실패했다 | 승인. 열린 항목이 처방한 사건(회차) | `concurrent-hook-install-leaves-legacy-hook` 2회차 |
| pytest가 사전을 줄여 찍어 변이 표의 표지 둘이 어긋났다 | 승인. 열린 항목이 처방한 사건(회차) | `pytest-truncated-diff-drops-mutation-marker` 4회차 |
| 리뷰가 잡은 지적(연결에 없는 서버의 규칙 줄, 빠진 시험, 티켓 20 메모의 틀린 문장) | 기각. 리뷰가 제 몫을 했다 | 일지에만 |
| 클라우드 세션에 `ANTHROPIC_API_KEY`가 없어 `-m llm`을 돌리지 못했다 | 넘김. 사람만 할 수 있는 것 | 사용자가 "지금처럼 둠"을 골랐다(위 답). 대기열에 적지 않는다 |

이 세션에서 반영한 것은 없다. 만료할 대기열 항목은 없었다.

## 계정 전환에 따른 마무리 (병합 전)

다른 세션이 사용자의 지시를 전했다. 사용자의 말로 옮겨 온 문장은 이것이다.

> 새로운 계정으로 작업 이어나갈 수 있게 클라우드 세션들 마무리 해줘. 더 이상 새로운 작업 이어서 하지 못하게 막고 지금 작업 중인 것들은 끝까지 마무리하지 말고 이어받을 수 있을 정도가 되면 마무리 해줘.

전해 온 지시에는 병합, 리뷰 회차, 인계, 다음 티켓을 하지 말라는 항목이 있었다. 그래서 병합 승인을 받은 뒤였지만 PR #839를 병합하지 않고 멈췄다. 백그라운드 대기(`tools/wait_ci.py 839`)는 껐다. 이 세션은 PR 알림 구독과 예약 작업을 걸지 않았다.

멈춘 때의 상태(헤드 `9d852e80`, `gh api`로 읽었다):

- `claude-review`는 지적이 없다. CI 잡 여럿은 아직 도는 중이었고, 끝난 것 가운데 실패는 없었다.
- CodeRabbit은 이번에는 한도에 걸리지 않고 리뷰를 시작했다(`Review in progress`). 결과는 읽지 않았다.
- 이 일지 커밋을 푸시해 헤드가 한 번 더 바뀐다. 검사는 새 헤드에서 다시 돈다.

이어받는 세션이 할 일:

1. CodeRabbit의 리뷰를 읽는다. 이 PR에서 CodeRabbit의 첫 회차라 Minor·Nit도 지적마다 고칠지 판단한다(`merge.md` 2).
2. 새 헤드의 검사가 모두 통과하는지, `dev`가 앞서 충돌하지 않는지 본다. 충돌이 나면 대기열 항목의 승인 줄일 가능성이 높다.
3. 병합은 사용자에게 먼저 묻는다. 앞의 승인 답("지금 병합")은 이 세션이 받은 것이다.
4. 병합(`--squash`) 뒤 `merge.md`의 원격 정리와 다음 작업 지시문을 밟는다. 클라우드에서는 `gh api -X PUT repos/{owner}/{repo}/pulls/839/merge -f merge_method=squash -f sha=<헤드>`로 병합할 수 있다(이 세션은 쳐 보지 않았다).

## 이어받은 세션: 계정 전환 뒤의 dev 충돌

세션을 연 지시문(원문).

> docs/journal/2026-12-29-2246-settings-changed-while-running.md 의 "계정 전환에 따른 마무리 (병합 전)" 절을 읽고 PR #839의 남은 일을 잇는다
>
> 다음 작업: .scratch/answer-eval/issues/12-settings-changed-while-running.md. 평가가 도는 동안 설정이 바뀐 경우를 다룬다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/12-settings-changed-while-running, git switch feature/12-settings-changed-while-running, git merge --ff-only origin/feature/12-settings-changed-while-running를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: docs/journal/2026-12-29-2246-settings-changed-while-running.md 의 "계정 전환에 따른 마무리 (병합 전)" 절을 읽고 PR #839의 남은 일을 잇는다
> 브랜치: feature/12-settings-changed-while-running
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-29-2246-settings-changed-while-running.md 의 "계정 전환에 따른 마무리 (병합 전)" 절
> 이어받을 상태: 인계: PR 연 뒤 docs/journal/2026-12-29-2246-settings-changed-while-running.md. CodeRabbit의 첫 회차 리뷰를 아직 읽지 않았다. Minor와 Nit도 지적마다 고칠지 판단한다. -m llm 은 이 변경에 대해 돌지 않았다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- CodeRabbit의 첫 회차는 `9d852e80`까지 보고 `No actionable comments`였다(요약 코멘트를 읽었다. 인라인 코멘트와 리뷰 객체는 없었다). claude-review도 지적이 없었다. 고친 코드는 없다.
- 헤드 `ad7ff954`의 검사는 모두 통과했다(`llm` 잡은 건너뜀).
- `origin/dev`(`f91542e8`, answer-eval 11의 PR #840과 PR #841)가 앞서 충돌이 났다. 충돌은 카나리아 명세 둘(`evaluation_rule_layer.toml`, `worker_rule.toml`)이었고, 11과 12가 각자 평가 규칙의 질문을 하나씩 더한 자리였다. 먼저 병합된 11의 질문을 (9)로 두고 이 브랜치의 것을 (10)으로 옮겼다. 두 명세의 머리말이 옛 실험 대상 파일을 가리키던 것도 고쳤다.
- 합친 판으로 카나리아 둘을 다시 돌려 각각 통과 4, 실패 0이었다.
- 자동으로 합쳐진 `worker/runner.py`와 `evaluation/run_admin.py`를 읽었다. 11의 사람 판정은 시도의 지문을 바꾸지 않고 `judge_changed`는 모델의 판정만 세어 어긋난 곳이 없었다(코드를 읽은 것이고, 시험은 병합 커밋의 pre-commit이 돌린다).
- 로컬 모델 시험: 앞 회차와 같이 이 PR의 소스는 `admin/`, `evaluation/`, `worker/`뿐이라 병합 조건의 범위에 들지 않는다.

## 회고 (계정 전환 뒤 이어받은 세션)

후보 5개: 승인 3(모두 열린 대기열 항목의 회차), 기각 2, 넘김 0.

| 일어난 일 | 판정과 조건 | 간 자리 |
|---|---|---|
| 카나리아 둘을 동시에 띄운 뒤 `pre-commit.legacy`가 또 깔려 있었다(커밋 전에 보고 다시 깔았다) | 승인. 열린 항목이 처방한 사건(회차) | `concurrent-hook-install-leaves-legacy-hook` 3회차 |
| `pr-feedback`과 `merge.md`가 적은 `gh pr` 대신 `gh api` 명령을 새로 지었다 | 승인. 열린 항목이 처방한 사건(회차) | `skills-call-gh-pr-blocked-in-cloud` 8회차 |
| CodeRabbit이 지적 없이 끝났는지 보려고 요약 코멘트를 약 8K자 읽었다 | 승인. 열린 항목이 처방한 사건(회차) | `coderabbit-summary-read-whole` 11회차 |
| 나란히 돈 두 티켓이 같은 카나리아 명세에 질문을 더해 충돌했고 카나리아를 다시 돌렸다 | 기각. 두 질문 모두 필요했고, 막을 검사나 지침을 찾지 못했다 | 일지에만 |
| `python3` 직접 호출, 57줄 heredoc, 큰 결과를 내는 명령 | 기각. 훅이 그 자리에서 막거나 알렸다 | 일지에만 |

이 세션에서 반영한 것은 없다. 만료할 대기열 항목은 없었다.

### 인계(커밋 뒤, 병합 커밋)

세션 컨텍스트가 문턱을 넘은 채 병합 커밋 뒤의 `커밋 뒤` 경계에 와서 새 클라우드 세션에 넘긴다. 이 세션의 제목은 `feature/12-settings-changed-while-running`이었다. 사용자가 답하지 않은 질문은 없고, 이 세션은 사용자의 PC에 붙어 있지 않았다. 병합은 사용자에게 먼저 묻는다.

- 병합 커밋 `0b4426c`의 pre-commit은 모두 통과했고(커밋 출력에서 pytest, web-verify, pyright가 `Passed`, 헌법 판 검사와 프로브 인용 검사는 `Skipped`) 푸시했다. 그 헤드의 GitHub 검사는 아직 보지 않았다.
- 남은 단계: 이 일지 커밋의 헤드에서 `merge.md` 2(봇 회차)의 대기, 병합 여부를 사용자에게 묻기, `merge.md` 5의 병합과 원격 정리, 다음 작업 지시문이다. 회고는 위에서 마쳤다.

## 이어받은 세션: 다시 난 dev 충돌

세션을 연 지시문(원문).

> docs/journal/2026-12-29-2246-settings-changed-while-running.md 의 "계정 전환에 따른 마무리 (병합 전)" 절을 읽고 PR #839의 남은 일을 잇는다
>
> 다음 작업: .scratch/answer-eval/issues/12-settings-changed-while-running.md. 평가가 도는 동안 설정이 바뀌었으면 알린다. PR #839의 남은 것은 마지막 푸시의 검사, 병합 묻기, 병합과 그 뒤 단계다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/12-settings-changed-while-running, git switch feature/12-settings-changed-while-running, git merge --ff-only origin/feature/12-settings-changed-while-running를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: docs/journal/2026-12-29-2246-settings-changed-while-running.md 의 "계정 전환에 따른 마무리 (병합 전)" 절을 읽고 PR #839의 남은 일을 잇는다
> 브랜치: feature/12-settings-changed-while-running
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-29-2246-settings-changed-while-running.md 의 "인계(커밋 뒤, 병합 커밋)"와 "다음", .claude/skills/next-session/merge.md
> 이어받을 상태: 인계: 커밋 뒤 docs/journal/2026-12-29-2246-settings-changed-while-running.md. dev와의 충돌을 풀고 일지까지 푸시했다. 헤드 eeeb77ce의 GitHub 검사는 아직 보지 않았고 그 헤드에 @coderabbitai review 코멘트도 아직 없다. merge.md 2(봇 회차)의 대기부터 한다. CodeRabbit의 첫 회차는 지적이 없었으므로 뒤의 리뷰는 둘째 회차다. PR 감시는 걸지 않았다. 끝나거나 막히면 @parent 대신 session_01HXNnb4Vp6yyneBYMJSB4f6 에 send_message로 결과를 한 줄 알린다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

- 헤드 `eeeb77ce`에 `@coderabbitai review`를 남기고 `tools/wait_ci.py 839`를 띄웠다. 그 도구는 "충돌"로 끝났다. 그때까지 끝난 검사에는 실패가 없었고 `visual`은 도는 중이었으며, CodeRabbit은 `Review skipped`였다(그 도구의 출력).
- `origin/dev`(`4c641d9`, PR #842)를 합쳤다. `git merge`의 출력에서 충돌은 대기열 항목 둘의 승인 줄이었다(`cloud-session-clone-has-no-origin-head`, `skills-call-gh-pr-blocked-in-cloud`). 먼저 병합된 쪽의 번호를 두고 이 브랜치의 것을 옮겼다. 앞의 16회차는 17회차가 되었고, 7·8회차는 10·11회차가 되었다. 위 절들의 회차 번호는 옮기기 전의 값이다.
- #842는 `.scratch/`와 `docs/journal/`의 `.md`만 바꿨다(`git log --stat`). 이 PR의 소스는 달라지지 않았다.

## 회고 (dev 충돌을 다시 푼 세션)

후보 2개: 승인 2(모두 열린 대기열 항목의 회차), 기각 0, 넘김 0.

| 일어난 일 | 판정과 조건 | 간 자리 |
|---|---|---|
| 대기열 항목의 승인 줄이 또 충돌해, 병합 커밋과 pre-commit과 CI를 다시 돌렸다 | 승인. 열린 항목이 처방한 사건(회차) | `queue-approval-line-conflict-again` 8회차 |
| `merge.md`가 적은 `gh pr` 대신 `gh api` 명령을 새로 지었다 | 승인. 열린 항목이 처방한 사건(회차) | `skills-call-gh-pr-blocked-in-cloud` 12회차 |

이 세션에서 반영한 것은 없다. 만료할 대기열 항목은 없었다(`tools/queue_open_rows.py`).

## 다음

- PR #839는 아직 병합 전이다. 병합은 사용자에게 먼저 묻는다. 병합 뒤에는 `merge.md`의 원격 정리와 다음 작업 지시문이 남는다.
- answer-eval 11은 dev에 병합됐다. 12(이 PR)까지 병합되면 14와 16은 09(PR #835)만 기다리고, 20은 16만 기다린다.
- #835는 카나리아 명세 둘, 대기열 항목, `openapi.json`, `admin/evaluations.py`, `worker/runner.py`를 함께 고친다. #830은 `worker/runner.py`와 `tests/channel/http/test_router.py`를 함께 고친다. 나중에 병합하는 쪽이 충돌을 푼다.
- `-m llm`은 이 변경에 대해 한 번도 돌지 않았다. dev에서 main으로 올리는 PR의 CI `llm` 잡이 처음 돌린다.
- 티켓 20은 `settings_changed`가 자리가 아니라 시도를 센다는 메모를 받는다(그 티켓 파일).
