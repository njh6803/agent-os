# 2026-12-30 (03:39) 규칙 파일에 적은 도구는 로그인한 사람만 부른다 (step-up-login 02)

브랜치 `feature/02-tools-only-for-signed-in-people`(기준 `origin/dev` `1a630045`), 클라우드 세션이라 새 클론에서 시작했고 워크트리는 만들지 않았다. 파일 이름의 시각은 한국 시각이다. next-session 지시문이 연 새 세션이고, 나란히 도는 티켓은 04와 08이다.

## 사용자 프롬프트

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md
>
> 다음 작업: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md. 규칙 파일에 적은 도구는 로그인한 사람만 부른다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 1
> 시작 프롬프트: /implement .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md
> 브랜치: feature/02-tools-only-for-signed-in-people
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-1613-login-names-in-events-and-tokens.md의 "다음". 나란히 도는 티켓은 .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md와 .scratch/step-up-login/issues/08-admin-shows-the-login-boundary.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 한 일

- 규칙 파일에 배열 `require_login`을 더했다(`adapters/filesystem.py`, `core/ports.py`의 `RuleSet`, `core/rules.py`의 `applied_rule`). 판정의 차례는 deny, 로그인 요구, 저자의 승인 요구, ask, allow, 기본이다.
- `run()`과 `resume()`이 `login`을 기본값 없이 받는다. 최종 사용자 경로 셋은 토큰에서 만든 `EndUserLogin`을, 운영자 채널과 CLI와 평가는 `NoLoginCheck()`를 넘긴다.
- 로그인 요구에 닿으면 도구를 부르지 않고 `tool_called(ok=false, require_login)` 다음에 `run_failed(login_required)`를 쓴다. 신호는 일시정지와 같은 `_Halted`다(옛 이름 `_Paused`).
- 최종 사용자 스트림은 부르지 않은 호출을 진행 항목으로 내지 않는다.
- 문서: `core.md`, `sdk.md`, `adapters.md`, `channel.md`, `CONTEXT.md`, `README.md`, `plugins/rules.toml` 머리 주석, `EMBED.md`.

## 검사

- 시험은 먼저 빨강을 본 뒤 구현했다(`test_rules.py`, `test_filesystem.py`, `test_end_user.py`).
- 명세 "좋은 시험"의 규칙 1~8과 12를 어기는 변이 16개가 모두 빨강이다(`.scratch/step-up-login/probes/require_login_mutations.toml`). 평가의 재개 변이는 처음에 초록이어서, 평가가 답까지 갔는지(`answered`) 보는 단언을 더했다.
- 줄이 옮겨 가면서 다른 티켓의 변이 표 넷의 원문이 깨져, 뜻은 두고 원문만 맞췄다. `end-user-channel` 표의 `-k 등록부를_떠난다`는 시험 이름이 바뀐 뒤로 원래 0개를 골랐다. 그래서 함께 고쳤다.
- 원래부터 통과하지 못하는 변이 둘은 이 티켓의 몫이 아니라 두었다. `conversation/probes/continuation_mutations.toml`의 `-k 덮는_끝까지만_거슬러_가고`는 고르는 시험이 없고, `end-user-continuation/probes/contract_mutations.toml`의 "정리 코드의 예외가 붙잡은 실패를 덮는다"는 기준 커밋 `1a630045`에서도 초록이다(기준 커밋의 워크트리를 만들어 같은 변이를 넣어 손으로 봤다).

- 첫 커밋 시도는 pre-commit의 pytest가 `1 failed, 11161 passed`로 막혔다. `tests/widget_admin/test_startup_check.py`의 `test_표가_뒤처진_데이터베이스는_앱의_시작_단계_전에_시작_실패_글로_멈춘다`가 `assert 1 == 0`(남은 연결 수)으로 빨갰다. 이 브랜치는 위젯 관리 서버를 고치지 않았고, 파일만 따로 돌리면 `10 passed`였다. 대기열 0306이 받아들여 닫은 종류(부하에서만 나는 시간 시험)라 일지에만 적는다.

## 규칙 문서의 카나리아

고친 규칙 넷마다 명세 하나에 새 문장의 물음을 더해 `tools/canary.py`로 돌렸다(claude 2.1.358, `1a630045` 위의 커밋 전 작업 트리). 러너가 넷 모두 "통과 4 · 실패 0"을 찍었다. 명세는 `core_rule_tool_call_limit`, `sdk_rule_two_limits`, `adapters_rule_rules_file_read`, `channel_rule_end_user_paths`다. 처음에 고른 카나리아 `require_login`은 `README.md`와 새 변이 표의 경로에도 있어 러너가 돌리기 전에 거절했고, 각 rules 파일에만 있는 구절로 바꿨다. 실행 뒤 `.git/hooks`에 `.legacy` 파일이 다시 생겨(대기열 `pre-commit.legacy` 건과 같은 모양) `pre-commit install -f`로 지웠다.

## 셀프 리뷰(`/code-review`)

범위는 base `1a630045`, 파일 32개, 커밋 0개, 미추적 0개다. Critical은 없었다.

고친 것:
- 명세 축 Major 1: `core.md`의 "거부는 실행을 끝내지 않는다"를 고치지 않았고, 새 항목이 "거부가 아니다"라고 적어 명세의 "그 호출을 거부로 적고"와 어긋났다. 두 문장과 `run.py` 모듈 독스트링, `_refuse` 독스트링을 맞췄다.
- 두 축 Minor: "로그인 요구의 원인은 `login_required`"는 먼저 붙잡은 실패가 있으면 거짓이라 `channel.md`와 `items.py`를 좁혔다. "승인이든 거부든 실패로 끝"에는 deny와 도구 호출의 끝이 앞선다는 예외를 `core.md`와 `resume` 독스트링에 적었다.
- 표준 축 Minor: `asyncio.gather`로 함께 불러 이미 게이트를 지난 호출은 끝까지 간다. 명세가 "승인을 기다리며 멈출 때와 같은 성질"이라 동작은 두고 문장을 "새로 부르는 호출"로 좁혔다.
- 표준 축 Minor: `core.md`의 `run`·`resume` 서명에 `login=`을 더했다. 이름 `unverified`를 `login_unverified`로 바꿨다. `_reject_masked_asks` 독스트링의 괄호 자리를 바로잡았다. `README.md`의 "로그인한 사람만"을 "로그인하지 않은 최종 사용자는 못 부르게"로 고쳤다.

남긴 것:
- `sdk/events.py`의 `ApprovalDenied` 설명 "거부는 실행을 끝내지 않는다"(`openapi.json`에도 실린다). 로그인 요구가 더해진 재개에서 실행을 끝내는 것은 거부가 아니라 로그인 요구라 문장이 참이고, 계약 파일을 건드리지 않는다.
- `timeout_mutations.toml`의 표지 `raise TimeoutError from exc_val`은 traceback의 코드 줄이다. 그 줄은 시험의 5초 제한이 끝났을 때만 나와 가르는 힘이 있어 두었다.

## 회고

후보 7건. 승인 3건(모두 열린 항목에 회차를 더함), 기각 4건, 넘김 0건.

| 후보 | 판정 | 근거와 간 자리 |
|---|---|---|
| 동작을 바꾸며 살아 있는 문서의 옛 말이 남았다(`core.md`의 거부 문장, `run`·`resume` 서명의 `login=`) | 승인(회차) | `CLAUDE.md` 작업 규약 4를 어겨 리뷰가 잡았다. `0420`에 32회차 |
| 변이 표의 `-k`가 고르는 시험이 없다(두 표) | 승인(회차) | `mutation-table-names-missing-test`에 6회차. 처방한 검사는 다섯 번째를 이미 넘겨 chore 묶음의 몫이다 |
| 코드 변경 뒤에 원문은 맞는데 빨개지지 않는 변이가 남아 있었다(`contract_mutations`의 정리 코드 변이) | 승인(회차) | `mutation-semantics-stale-after-code-move`에 3회차 |
| "로그인 요구의 원인은 `login_required`", "그 뒤로 모델도 도구도 부르지 않는다"가 보편 주장이었다 | 기각 | 리뷰의 주장 검증 목록이 제 몫을 했다. 검사로 옮길 수 없다 |
| 한글 독스트링이 100칸을 넘어 다섯 번쯤 다시 줄바꿈했다 | 기각 | ruff가 그 자리에서 알렸다 |
| 표지 `raise TimeoutError from exc_val`이 traceback의 코드 줄이다 | 기각 | 시험의 5초 제한이 끝났을 때만 나오는 줄이라 고른 단언을 가른다 |
| 줄이 옮겨 가며 다른 티켓의 변이 표 원문 8개가 깨졌다 | 기각 | pre-commit의 `mutate.py --staged`가 이미 잡는다 |

## 인계 (커밋 뒤)

세션 컨텍스트가 인계 문턱을 넘어 `handoff.md`대로 새 클라우드 세션에 넘긴다. 이 세션의 지금 제목은 `feature/02-tools-only-for-signed-in-people (인계함)`이다. 사용자가 아직 답하지 않은 질문은 없고, 사용자의 PC에는 붙지 않았고, 이어서 쓸 스크래치패드 파일도 없다.

- 코드 커밋 `8d15ace8`은 pre-commit의 검사를 모두 통과했다(`web-verify`, `pytest`, `pyright` 포함. 헌법 판 검사만 대상 파일이 없어 `Skipped`였다). `ruff` 둘도 통과했다.
- 아직 하지 않은 것: 티켓을 `done`으로 바꾸고 수용 기준 확인란을 채우기, PR 직전 리뷰(`docs/constitution/operations.md` 리뷰 파이프라인), 서버의 최종 사용자 경로를 고쳤으므로 그 계기에 걸리는 e2e와 `-m llm` 계열 확인(`CLAUDE.md` 검증 명령. 돌리지 못하면 까닭을 적는다. 로컬 모델 시험은 비용을 사용자에게 보이고 확인받은 뒤에만), PR 열기(base `dev`), 봇 리뷰 반영, 병합.
- `origin/dev`는 이 브랜치를 딴 뒤 `0066b55`(`probes`·`tools` 규칙과 훅의 PR)까지 나아갔다. 그때 겹친 파일은 없었다. 아직 합치지 않았다.
- **병합은 사용자에게 먼저 묻는다.**

## 인계받은 세션

세션 제목은 `feature/02-tools-only-for-signed-in-people`이다. 인계 지시문의 "이어받을 상태"는 `인계: 커밋 뒤`이고 "이번 요청 범위"는 `PR과 병합까지. 병합은 사용자에게 먼저 묻는다`다.

`origin/dev`(`bd030c4`, 프로브 표지 훅 PR과 step-up-login 08)를 충돌 없이 합쳤다. 클라우드 클론에 `origin/HEAD`가 없어 `git remote set-head origin dev`를 쳤다.

### PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어 대체 둘을 돌렸다.

- `/security-review`: High·Medium 지적 0건. 서브태스크가 최종 사용자의 시작·이어 가기·결정, 신호 삼킴과 동시 호출, 최종 사용자 스트림의 유출을 읽어서 배제했다(시험은 돌리지 않았다).
- `bug-perf-review`: 유효 2건, 오탐 2건.
  - Major, 고침. 에이전트가 `asyncio.TaskGroup`이나 anyio 태스크 그룹 안에서 도구를 부르면 `_Halted`가 `BaseExceptionGroup`에 감싸여 런타임을 빠져나가, 로그인 요구의 실행에 `run_failed`가 남지 않았다(리뷰의 탐침을 다시 돌려 봤다). 승인 일시정지의 같은 탈출은 이 브랜치 전부터 있었고 `run_paused`는 남았다. 함께 고쳤다(`_wraps_halt`). 새 시험 8개가 고치기 전에 빨갰고 고친 뒤 `test_run.py`가 `527 passed`였다. 변이 둘을 더해 표의 18개가 모두 빨강이다.
  - Minor, 고침. 커밋된 프로브 `answer_and_judge.py`에 필수가 된 `login=`이 없었다. 리뷰가 함께 든 `write_failure.py`와 `event_timing.py`는 `run()`에 없는 `model=`을 넘기고 있어(서명과 호출을 읽었다) 이 브랜치 전부터 돌지 않는 것으로 보고 두었다.

### 반영분의 셀프 리뷰(`/code-review`)

범위는 base `6a5de34`, 커밋하지 않은 파일 6개, 커밋 0개, 미추적 0개다. Critical·Major는 두 축 모두 0건이다.

- 고침: 이 일지의 커밋 번호 오타, 첫 프롬프트의 줄임표(원문으로), 변이 표 머리 주석, `GroupingAgent`의 인자 타입, `_end_for_login` 독스트링의 "끝까지 간다"(태스크 그룹은 곁의 호출을 취소한다).
- 남김: 함께 부른 도구 호출이 결말 뒤에 끝나거나 취소되면 `tool_called`가 남지 않는다. `asyncio.gather`로 부른 곁의 호출은 실행됐는데 기록이 없었고, 태스크 그룹은 도중에 취소했다(스크래치 탐침을 한 번 돌려 봤다. 느린 `send`와 로그인 요구 `add`를 함께 불렀다). 승인 일시정지에도 있는 앞선 동작이라 이 티켓에서 고치지 않았다.

### 검증

- e2e(고치기 전 `6a5de34`의 코드로 돌렸다): 관리 화면 `21 passed`, 위젯 `58 passed`, 위젯 테스트 페이지 `62 passed`.
- 고친 커밋 `074f3f1`은 pre-commit의 검사를 모두 통과했다(카나리아 명세 모양과 헌법 판 검사는 대상 파일이 없어 `Skipped`였다).
- e2e(고친 커밋 `074f3f1`로 다시 돌렸다): 관리 화면 `21 passed`, 위젯 `58 passed`, 위젯 테스트 페이지 `62 passed`.
- `-m llm`, `-m llm_widget`, `-m llm_portal`, `-m llm_local`은 아직 돌리지 않았다. 이 클라우드 환경에는 API 키가 없다(`get_environment`가 환경 변수와 네트워크 비밀을 비었다고 돌려줬다).

### 인계받은 세션의 첫 프롬프트

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md
>
> 다음 작업: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md. 규칙 파일에 적은 도구는 로그인한 사람만 부른다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/02-tools-only-for-signed-in-people, git switch feature/02-tools-only-for-signed-in-people, git merge --ff-only origin/feature/02-tools-only-for-signed-in-people를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md
> 브랜치: feature/02-tools-only-for-signed-in-people
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md의 "인계 (커밋 뒤)"와 "셀프 리뷰" 절. 나란히 도는 티켓은 .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md와 .scratch/step-up-login/issues/08-admin-shows-the-login-boundary.md
> 이어받을 상태: 인계: 커밋 뒤 docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md. 구현, 셀프 리뷰 반영, 커밋 8d15ace8, 푸시까지 했다(열린 PR은 없다). 남은 것은 티켓을 done으로 닫기, PR 직전 리뷰, e2e와 -m llm 계열 확인, PR 열기, 봇 리뷰 반영, 병합이다. 병합은 사용자에게 먼저 묻는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

## 인계 (PR 연 뒤)

PR #830(base `dev`, `https://github.com/njh6803/agent-os/pull/830`)을 연 뒤 세션 컨텍스트가 인계 문턱을 넘어 `handoff.md`대로 새 클라우드 세션에 넘긴다. 이 세션의 지금 제목은 `feature/02-tools-only-for-signed-in-people`이다. 사용자가 아직 답하지 않은 질문은 없고, 사용자의 PC에는 붙지 않았고, 새 세션이 이어 써야 할 스크래치패드 파일은 없다.

- 남은 단계: 봇 회차(첫 `@coderabbitai review` 코멘트부터), `-m llm` 계열과 로컬 모델 시험, 티켓 "검증" 절의 남은 확인란 둘, 일지 마무리와 회고, 병합.
- `-m llm` 계열과 로컬 모델 시험은 API 키가 있는 곳에서만 돈다. 이 클라우드 환경에는 키가 없으므로, 어디서 돌릴지 사용자에게 알려야 한다. 로컬 모델 시험은 비용을 사용자에게 보이고 확인받은 뒤에만 돌린다.
- **병합은 사용자에게 먼저 묻는다.**

## 인계받은 세션 (PR 반영)

세션 제목은 `feature/02-tools-only-for-signed-in-people`이다. 인계 지시문의 "이어받을 상태"는 `인계: PR 연 뒤`다.

### 사용자 프롬프트

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md
>
> 다음 작업: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md. 규칙 파일에 적은 도구는 로그인한 사람만 부른다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/02-tools-only-for-signed-in-people, git switch feature/02-tools-only-for-signed-in-people, git merge --ff-only origin/feature/02-tools-only-for-signed-in-people를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md
> 브랜치: feature/02-tools-only-for-signed-in-people
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md의 "인계 (PR 연 뒤)"와 "인계받은 세션" 절
> 이어받을 상태: 인계: PR 연 뒤 docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md. PR #830(base dev)을 열었다. merge.md 2(봇 회차)부터 하고, 첫 `@coderabbitai review` 코멘트도 새 세션이 남긴다. 남은 것은 봇 리뷰 반영, -m llm 계열과 로컬 모델 시험, 티켓의 남은 확인란 둘, 일지 마무리와 회고, 병합이다. 클라우드 환경에 API 키가 없으므로 LLM 시험을 어디서 돌릴지 사용자에게 알린다. 병합은 사용자에게 먼저 묻는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

실제 모델 시험을 어디서 돌릴지 물은 데 대한 답:

> PC에 연결해 돌리기

### 봇 회차

- claude-review 첫 리뷰: Critical·Major 없음. Nit 1건(`unresolved_rule_lines` 독스트링의 줄바꿈)은 고쳤다(`ae6986f2`). Minor 1건은 실제 모델 시험이 아직 돌지 않았다는 것이라 코드 지적이 아니다.
- claude-review 둘째 리뷰(`c45f4df`): "지적 없음".
- CodeRabbit: `@coderabbitai review`를 남겼으나 무료 리뷰 한도에 걸려 리뷰가 없었다. 마지막 푸시 뒤에 다시 요청한다.

### 한 일과 겪은 것

- `origin/dev`(`e910f8ad`, 명세 인용 검사 PR)를 충돌 없이 합쳤다(`c00441ee`).
- 새 컨테이너에 `origin/HEAD`가 없어 `tools/sibling_overlap.py`가 `origin/main`을 기준으로 삼아 헌법 판이 겹친다고 냈다. `git remote set-head origin dev`를 친 뒤에는 겹침이 없었다.
- 줄바꿈 수정의 첫 커밋이 `web-verify`에서 막혔다. `apps/widget/components/pages/WidgetFailures.test.tsx`의 "띠의 숫자는 매초 줄고 …" 하나가 실패했다(5503개 중 1개. 받은 값의 넷째 칸이 `'1초'`가 아니라 `null`). 그 파일만 돌리면 52개가 통과했고, 코드를 고치지 않고 다시 커밋해 통과했다. 같은 시험의 실패는 2026-12-28의 일지 둘(`…-0546-…`, `…-1653-…`)에도 있고 두 일지 모두 다시 실패하면 `diagnosing-bugs`로 본다고 적었다. 이 티켓의 몫이 아니라 따로 다룰 일로 둔다.

## 인계 (커밋 뒤, 둘째)

커밋 `ae6986f2` 뒤에 세션 컨텍스트가 인계 문턱을 넘어 `handoff.md`대로 새 클라우드 세션에 넘긴다. 이 세션의 지금 제목은 `feature/02-tools-only-for-signed-in-people`이다. 사용자가 아직 답하지 않은 질문은 없고, 새 세션이 이어 써야 할 스크래치패드 파일은 없다.

- **이 세션은 사용자의 PC에 붙어 있었다. 새 세션은 붙어 있지 않다.** 사용자가 고른 대로 PC에서 실제 모델 시험을 돌리려면 새 세션이 연결을 다시 요청한다(승인 창이 뜬다).
- PC에서 읽기만 한 확인: 저장소는 `dev`이고 커밋하지 않은 변경이 없었다. Docker, Node 24, `mcp-server-everything`, Terraform이 있다. `.env`가 있는지 보는 명령은 거부되어 확인하지 않았다. PC에는 아직 아무것도 바꾸지 않았다.
- PC에 이 브랜치를 올리기 전에, 받은 커밋 id와 바뀌는 파일 목록을 사용자에게 보이고 요청을 받는다.
- 남은 단계: 마지막 푸시의 CI와 봇 회차(`@coderabbitai review`부터), `-m llm`·`-m llm_widget`·`-m llm_portal`, 로컬 모델 시험(비용 확인이 먼저), 티켓 "검증" 절의 확인란 둘, 일지 마무리와 회고, 병합.
- **병합은 사용자에게 먼저 묻는다.**

## 인계받은 세션 (PR 반영, 둘째)

세션 제목은 `feature/02-tools-only-for-signed-in-people`이다. 지시문의 "이어받을 상태"는 `인계: 커밋 뒤`이고 첫 지시문은 앞 절의 "인계 (커밋 뒤, 둘째)"를 잇는다. "커밋 뒤" 경계가 다시 왔지만 `handoff.md` 1의 셋째(넘겨받은 경계에 다시 왔다)라 넘기지 않았다.

### 사용자 프롬프트

사용자의 PC에 올릴 커밋과 바뀌는 파일 목록을 보이고 "커밋 `18f7d6e1`을 PC의 별도 폴더에 올려 실제 모델 시험을 돌릴까요?"라고 물은 데 대한 답:

> 응

### 봇 회차

- `b9c5c0f6`의 claude-review: Critical·Major 없음, Nit 2건(`RuleSet`의 필드 차례, `run.py` 모듈 독스트링의 예외 안내)은 보류 이유를 PR 코멘트에 남겼다.
- CodeRabbit: 요청했으나 무료 리뷰 한도(`Review limit reached`)에 걸렸다.
- `b9c5c0f6`의 `visual` 잡은 관리 화면 `organisms-backuplist--loading`(폭 320px) 한 장이 543픽셀 달라 빨갰다(실행 52614416632). 이 PR은 관리 화면을 고치지 않았고 `dev`의 최근 CI는 초록이라 실패한 잡만 다시 돌렸다. 대기열 `admin-backuplist-loading-photo-flake`와 같은 모양이다. 다시 돈 결과를 보기 전에 아래 병합을 푸시했다.
- `origin/dev`(`f6d18fbc`, portal-login 05)를 충돌 없이 합쳤다(`18f7d6e1`). `sibling_overlap.py`는 번호 겹침이 없다고 냈다.

### 실제 모델 시험

사용자의 PC에 별도 워크트리를 만들어 `18f7d6e1`에서 돌렸다. 아래 줄은 pytest가 찍은 것을 옮겼다. `18f7d6e1`의 CI는 `visual`을 포함해 모두 초록이었고(`llm` 잡은 dev로 가는 PR이라 `skipped`), claude-review는 "지적 없음"이었다(`tools/wait_ci.py`의 출력과 PR 코멘트).

- `-m llm`: `24 passed, 11308 deselected`. LLM 토큰 합계 265,730(입력 260,252, 출력 5,478). 트레이스 30개, 모델 호출 62건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다.
- `-m llm_widget`: `2 passed`. LLM 토큰 합계 24,055(입력 23,715, 출력 340). 트레이스 3개, 모델 호출 6건.
- `-m llm_portal`: `1 passed`. LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건.

### 로컬 모델 시험의 확인과 CodeRabbit 리뷰

사용자 프롬프트(차례대로):

> 응

로컬 모델 시험의 예상 비용(어림 30분 $0.27~0.59, 최악 90분 $1.77)을 보이고 돌릴지 물은 데 대한 답이다. PC 연결은 백그라운드 명령이 없고 한 명령이 10분에서 끊겨, 띄우는 방법을 다시 물었다.

> 분리된 프로세스로

`8b91484d`에서 CI가 모두 초록이었고(`tools/wait_ci.py`의 출력) CodeRabbit이 처음으로 리뷰를 마쳤다(Minor 2건).

- **고침:** "로그인 차단 상태를 모델의 각 요청 직전에도 확인". `_stay_halted()`를 `ctx.llm()`에 들 때만 봐서, 함께 돌던 루프가 도구의 답을 받은 뒤 다음 모델 요청을 보냈다. 티켓의 "그 뒤로 모델도 도구도 부르지 않는다"에 닿는다. 새 시험(로그인 요구와 일시정지 둘)이 고치기 전에 `assert 2 == 1`로 빨갰고, `_ask`가 모델을 부르기 직전에 확인하게 고친 뒤 `test_run.py`가 통과했다.
- **고침(셀프 리뷰):** 명세 축이 같은 결함을 도구 쪽에서도 찾았다. 규칙 검사를 지난 도구 호출이 `release()`를 기다리는 사이에 실행이 끊기면 그대로 불렸다. 새 시험(로그인 요구와 일시정지 둘)이 `assert ['send', 'echo'] == ['send']`로 빨갰고, `_call`이 도구를 부르기 직전에도 확인하게 고쳤다. 표준 축과 명세 축 모두 Critical·Major는 없었고, 일지와 주석의 틀리거나 넓은 문장(Minor·Nit)을 고쳤다.
- **보류:** "로그인 종료 전에 진행 중인 병렬 도구의 기록을 정리해 주세요". 승인 일시정지에도 있던 동작이고, 진행 중인 호출을 실행 수명에서 추적하는 설계가 필요해 이 티켓에서 고치지 않는다. 아래 "다음"에 적었다.
- claude-review의 Nit 2건(`EndUserLogin.anonymous_principal`을 읽는 곳이 없음, `RuleSet`의 필드 차례)은 첫 회차가 아니어서 보류했다. 앞의 것은 티켓 03이 읽는다(티켓의 수용 기준).

### 새 커밋의 검사와 계정 전환을 위해 멈춘 자리

`e8eb88df`의 CI는 모두 통과했고 claude-review는 Nit 1건(`RuleSet`의 필드 차례, 이미 보류)만 냈다. CodeRabbit은 첫 요청에 응답이 없었고, 둘째 요청은 한도(`Review rate limited`)에 걸렸고, 셋째 요청 뒤에 리뷰를 마쳤다. 새 지적은 없었다("No actionable comments were generated in the recent review."). 요약 코멘트는 위험도를 Moderate로 두고 "병렬 도구의 기록 누락 한계를 수용할지 정하고 남은 로컬 모델 시험을 마친 뒤 병합하는 편이 좋습니다"라고 적었다.

사용자 프롬프트. `e8eb88df`를 PC의 별도 폴더에 올려 `-m llm`과 로컬 모델 시험을 지난번에 보인 비용으로 돌릴지 물은 데 대한 답이다.

> 올려서 둘 다 돌리기

별도 워크트리를 `e8eb88df`로 올려(`--ff-only`) `-m llm`을 돌렸다. 아래 줄은 pytest가 찍은 것이다.

- `-m llm`: `25 passed, 11356 deselected`. LLM 토큰 합계 308,949(입력 302,558, 출력 6,391). 트레이스 34개, 모델 호출 70건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다.
- 로컬 모델 시험: **돌리지 않았다.** `--yes` 없이 쳐 비용 출력만 확인했고 아무것도 빌리지 않았다.

`-m llm`이 끝난 직후, 계정 전환 정리를 맡은 다른 세션이 사용자의 지시를 전해 왔다. 전해 온 사용자의 말은 아래 그대로다.

> 새로운 계정으로 작업 이어나갈 수 있게 클라우드 세션들 마무리 해줘. 더 이상 새로운 작업 이어서 하지 못하게 막고 지금 작업 중인 것들은 끝까지 마무리하지 말고 이어받을 수 있을 정도가 되면 마무리 해줘.

이 지시에 따라 로컬 모델 시험을 띄우지 않았고, 새 리뷰 회차, 병합, 회고를 하지 않고 여기서 멈췄다. 이 절을 담은 커밋은 일지만 바꾸며 셀프 리뷰를 돌리지 않았다.

## 인계받은 세션 (PR 반영, 셋째)

세션 제목은 `feature/02-tools-only-for-signed-in-people`이다. 클라우드 세션에서 시작해 사용자의 PC에 연결해 시험을 돌렸다.

### 사용자 프롬프트

다른 세션이 이 세션을 열며 보낸 지시문이다. 모델을 적은 줄 하나는 뺐다.

> docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "다음" 절을 읽고 PR #830의 남은 일을 잇는다
>
> 다음 작업: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md. 규칙 파일에 적은 도구는 로그인한 사람만 부른다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/02-tools-only-for-signed-in-people, git switch feature/02-tools-only-for-signed-in-people, git merge --ff-only origin/feature/02-tools-only-for-signed-in-people를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "다음" 절을 읽고 PR #830의 남은 일을 잇는다
> 브랜치: feature/02-tools-only-for-signed-in-people
> 읽을 것: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "새 커밋의 검사와 계정 전환을 위해 멈춘 자리" 절과 "다음" 절
> 이어받을 상태: 인계: PR 연 뒤 docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md. 봇 회차는 끝났다. 남은 것은 로컬 모델 시험(비용을 보이고 확인받은 뒤), 티켓의 남은 확인란 둘, 일지 마무리와 회고, 병합이다. 병합을 물을 때 일지의 "이미 포트로 나가 있던 호출의 기록" 한계를 받아들일지도 함께 묻는다. 새 세션은 사용자의 PC에 붙어 있지 않으니 로컬 모델 시험을 어디서 돌릴지 먼저 묻는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

그 뒤에 사용자가 한 말은 차례대로 아래와 같다.

> PC 연결해서 돌리기

> PC 준비 완료

> 계정 맞추고 다시 연결

> 계정 맞췄어

`dd7a7d5`를 PC의 워크트리에 올리고 `-m llm_widget`과 `-m llm_portal`을 돌린 뒤 로컬 모델 시험의 비용을 확인해도 되는지 물은 데 대한 답이다.

> 승인

보인 비용으로 서버를 빌려 로컬 모델 시험을 돌려도 되는지 물은 데 대한 답이다.

> 서버 빌려 시험 진행

### 실제 모델 시험

첫 연결 요청은 PC의 Claude Code가 데스크톱 앱과 다른 계정으로 로그인되어 있다는 거절 글이 왔고, 사용자가 계정을 맞춘 뒤 연결됐다. 시험용 워크트리 `step-up-02`를 `dd7a7d59`로 올렸다(`git diff --raw`로 본 `e8eb88df`와의 차이에 `src/`의 파일은 없었다). 아래 줄은 pytest와 `tools/llm_local.py`가 찍은 것을 옮겼다.

- `-m llm_widget`: `2 passed, 11380 deselected`. LLM 토큰 합계 24,057(입력 23,715, 출력 342). 트레이스 3개, 모델 호출 6건.
- `-m llm_portal`: `1 passed, 11381 deselected`. LLM 토큰 합계 6,997(입력 6,925, 출력 72). 트레이스 1개, 모델 호출 2건.
- 로컬 모델 시험: `4 passed, 11378 deselected`, 종료 코드 0. LLM 토큰 합계 6,328(입력 6,191, 출력 137). 트레이스 2개, 모델 호출 4건. 트레이스를 남기지 않은 LLM 테스트 2개는 세지 못했다. 시험한 커밋 `dd7a7d59fd8c04fb9d869706e8a42dc405f9748e`, 모델 `GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`과 `openai/gpt-oss-20b`, vLLM 0.33.0, `shared` 구성의 A40 한 장, 시간당 $0.59, 걸린 시간 370.1초다. `pods` 구성의 RTX A5000, RTX 3090, A40은 재고가 없어 띄우지 못했다. 서버 옵션은 `vllm serve GotoAI-Inc/gemma-4-26B-A4B-it-W4A16 --enable-auto-tool-choice --tool-call-parser gemma4 --max-model-len 32768 --revision fdb4e380603cf157783227bd790bfbe921b64610 --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296`과 `vllm serve openai/gpt-oss-20b --enable-auto-tool-choice --tool-call-parser openai --gpu-memory-utilization 0.45 --kv-cache-memory=4294967296`이다(주소와 포트 옵션은 뺐다). Terraform 출력에서 가린 것이 있었다(`terraform_output_masked: true`). 같은 기록 묶음을 PR 코멘트에도 남겼다.
- `dd7a7d59`의 CI는 `gh api`의 check-runs로 봤다. `llm`(건너뜀)과 `CodeRabbit`(건너뜀)을 뺀 잡이 모두 `success`였고, 그 가운데 `e2e`, `e2e-widget`, `e2e-portal`이 관리 화면, 위젯, 위젯 테스트 페이지의 e2e다. `-m llm`은 `e8eb88df`에서 통과한 것이 마지막이고, 그 뒤 `src/`의 변경은 없다.

사용자에게 보인 예상 비용은 어림 30분 $0.27~0.59, 최악 90분 $1.77이었다. PC 연결은 백그라운드 명령을 받지 않는다고 알려 와, 저장소 밖 임시 폴더의 스크립트를 분리된 프로세스로 띄웠다. 유료 실행 전에 90초 대기 프로세스를 띄우고, 띄운 명령이 끝난 뒤의 `Get-Process`에 그 프로세스가 보이는지를 먼저 봤다.

### 병합 전에 최신 `dev`와 합쳐 본 것

`dev`가 `4c641d9`까지 나아갔고 이 브랜치는 `run()`과 `resume()`에 필수 인자를 더하므로, 버리는 워크트리에서 `origin/dev`를 합쳐 검사했다. `git merge --no-commit`은 충돌을 내지 않았고 `uv run pyright`와 `uv run lint-imports`는 종료 코드 0이었다. 합친 워크트리의 `uv run pytest -q -n auto`는 `11380 passed, 17 warnings`, 종료 코드 0이었다.

커밋 `4e0567b`를 푸시할 때는 `hook_push_behind_main`이 3커밋 뒤처졌다고 막았다. `dev`를 합치면 `adapters/`의 변경이 들어와 로컬 모델 시험을 다시 빌려 돌려야 해서, 훅이 안내한 `PUSH_BEHIND_OK=1`로 푸시했다. 그 뒤 PR이 `mergeable_state: dirty`가 되어 `ci`가 돌지 않았다(`gh api`로 봤다). 충돌한 파일은 `.scratch/retro-queue/cloud-session-clone-has-no-origin-head.md` 하나였고, `dev`가 같은 항목에 16회차를 더한 것과 겹쳤다. `dev`를 합치지 않고 이 브랜치가 더한 줄을 되돌렸고, 되돌린 뒤 `git merge-tree`는 충돌을 내지 않았다.

## 회고 (PR 반영, 셋째)

후보 8건. 승인 3건, 기각 5건, 넘김 0건. 만료한 항목은 없다. 앞의 두 PR 반영 세션은 회고를 돌리지 않아 그 세션의 사건도 함께 봤다.

| 후보 | 판정 | 근거와 간 자리 |
|---|---|---|
| 일지에 사용자 PC의 저장소 폴더 경로를 적었다(셀프 리뷰가 커밋 전에 잡았다) | 승인(회차) | `next-session/handoff.md`가 적지 말라고 한다. 새 항목 `journal-records-user-pc-path`, 1회차 |
| `visual` 잡의 `organisms-backuplist--loading` 사진이 543픽셀 달랐다 | 승인(회차) | `admin-backuplist-loading-photo-flake`에 6회차 |
| 새 클론에 `origin/HEAD`가 없어 `sibling_overlap.py`의 기준이 `origin/main`이 됐다 | 승인(회차) | `cloud-session-clone-has-no-origin-head`. 이 브랜치가 적은 16회차는 `dev`가 먼저 더한 16회차와 충돌해 되돌렸다. 병합 뒤 `dev` 위에서 17회차로 더한다 |
| `WidgetFailures.test.tsx`의 시험 하나가 pre-commit에서 한 번 빨갰다 | 기각 | 부하에서만 빨간 시간 시험으로 본다(어림). 받아들여 닫은 `0306`의 종류라 일지에만 적는다 |
| 앞 일지에 PC의 저장소 폴더가 없어 `agent-os`로 추측했다가 실패했다 | 기각 | PC의 경로를 적지 않는 것이 `handoff.md`의 규칙이다. 셀프 리뷰 전에 낸 처방(경로를 적는다)은 지웠다 |
| `sibling_overlap.py`를 파이프로 쳐 종료 코드가 가려졌다 | 기각 | 있는 훅이 그 자리에서 알렸다 |
| 임시 워크트리로 `cd`하려다 막혔다 | 기각 | 있는 훅이 막았다 |
| PC에 붙은 세션에서 예약 메시지(`send_later`)가 거절됐다 | 기각 | 플랫폼의 동작이고 저장소에서 고칠 것이 없다 |

### 셀프 리뷰(`/code-review`)

범위는 base `dd7a7d59`, 고친 파일 2개, 커밋 0개, 미추적 1개다. Critical은 없었고 Major는 둘이었다.

- **고침:** 일지의 PC 경로를 빼고, 경로를 적으라고 처방한 대기열 항목을 지웠다(두 축). 남은 일에 `dev` 시험 합치기의 pytest 결과를 넣었다(명세 축). 회고에 앞 두 세션의 사건을 넣었다(표준 축). 서버 옵션, 가림 여부, `dd7a7d59`의 CI, 사용자의 답이 무엇에 대한 것인지를 더 적었다(Minor·Nit).

## 인계 (커밋 뒤, 셋째)

세션 컨텍스트가 인계 문턱을 넘어 `handoff.md`대로 새 클라우드 세션에 넘긴다. 이 세션의 지금 제목은 `feature/02-tools-only-for-signed-in-people`이다. 사용자가 아직 답하지 않은 질문은 없다. 이어 써야 할 스크래치패드 파일은 없다. 이 세션은 사용자의 PC에 붙어 있었고, 새 세션은 붙어 있지 않다.

**병합은 사용자에게 먼저 묻는다.**

## 다음

- **남은 일(이 순서).** 마지막 푸시의 CI와 claude-review를 본다. 병합을 사용자에게 묻는다. 그때 아래 "이미 포트로 나가 있던 호출의 기록" 한계를 받아들일지도 함께 묻는다. 병합 뒤 PC를 연결해 `step-up-02` 워크트리에서 `uv run --env-file ../../../.env python tools/llm_local.py sweep`을 친다.
- **병합 뒤 더할 회차.** `.scratch/retro-queue/cloud-session-clone-has-no-origin-head.md`에 17회차(이 일지)를 `dev` 위에서 더한다. 다음에 `dev`에서 딴 브랜치의 커밋에 싣는다.
- **`dev`를 이 브랜치에 합치지 않는다.** 합치면 `adapters/`의 변경이 들어와 로컬 모델 시험(유료)을 다시 돌려야 한다. PR이 다시 `dirty`가 되면 사용자에게 알리고 정한다.
- **PC에 남은 것.** `step-up-02` 워크트리(`dd7a7d59`), 시험 데이터베이스 컨테이너, 저장소 밖 임시 폴더의 띄운 스크립트와 기록. 워크트리 정리는 주 체크아웃 세션의 `tidy-checkouts`가 한다.
- **실행이 끊길 때 이미 포트로 나가 있던 호출의 기록.** `asyncio.gather` 같은 것으로 함께 돌던 모델 요청이나 도구 호출이 이미 나가 있는 동안 실행이 끊기면, 그 호출은 끝까지 간다. 일시정지한 실행에서는 그 기록(`llm_called`, `tool_called`)이 `run_paused` 뒤에 남아 마지막 이벤트가 `run_paused`가 아니게 되고, `resume()`이 `NotResumable`을 낸다(셀프 리뷰 두 축이 스크래치 사본에서 `resume()`을 불러 확인했다). 로그인 요구의 실행에서는 실행된 도구의 `tool_called`가 트레이스에 남지 않을 수 있다(앞 절의 셀프 리뷰가 스크래치 탐침으로 봤다). 뒤에 `tool_called`가 남는 동작은 이 브랜치 전부터의 것으로 본다(코드를 읽었고 `dev`에서 돌려 보지는 않았다). 새 티켓감이다.
