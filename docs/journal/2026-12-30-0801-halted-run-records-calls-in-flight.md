# 2026-12-30 (08:01) 실행이 끊길 때 이미 나간 호출의 결과를 남긴다 (step-up-login 11)

`step-up-login` 02의 PR #830을 병합한 세션이 이어서 했다. 클라우드 세션이다.

## 사용자 프롬프트

다른 세션이 이 세션을 열며 보낸 지시문이다. 모델을 적은 줄 하나는 뺐다.

> docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "다음" 절을 읽고 PR #830의 남은 일을 잇는다
>
> 다음 작업: .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md. 규칙 파일에 적은 도구는 로그인한 사람만 부른다
> 다음 단계: PR 반영·병합
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/02-tools-only-for-signed-in-people, git switch feature/02-tools-only-for-signed-in-people, git merge --ff-only origin/feature/02-tools-only-for-signed-in-people를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "다음" 절을 읽고 PR #830의 남은 일을 잇는다
> 브랜치: feature/02-tools-only-for-signed-in-people
> 읽을 것: docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md 의 "인계 (커밋 뒤, 셋째)" 절과 "다음" 절
> 이어받을 상태: 인계: 커밋 뒤 docs/journal/2026-12-30-0339-tools-only-for-signed-in-people.md. 실제 모델 시험(로컬 모델 시험 포함)은 모두 통과했고 티켓의 확인란도 채웠다. 남은 것은 마지막 푸시의 CI와 claude-review 확인(merge.md 2), 사용자에게 병합 묻기(일지의 "이미 포트로 나가 있던 호출의 기록" 한계를 받아들일지도 함께), 병합, 병합 뒤 PC를 연결해 llm_local.py sweep이다. dev를 이 브랜치에 합치지 않는다. 병합은 사용자에게 먼저 묻는다
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다

"남은 한계를 받아들이고 PR #830을 dev에 병합할까요?"라고 물은 데 대한 답:

> PR 830 병합하고 새 티켓으로 고쳐줘

첫 커밋의 검사가 도는 동안 "커밋이 끝나면 새 브랜치를 푸시하고 PR까지 열까요?"라고 물은 데 대한 답:

> 응

## 한 일

- **PR #830 병합.** 마지막 커밋 `5207eb7`에 CodeRabbit 리뷰를 요청했고 새 지적이 없었다. 병합 전에 버리는 워크트리에서 `origin/dev`(`6db99ad`)를 합쳐 `pyright`, `lint-imports`, `pytest -n auto`(11406 passed)를 돌렸다. 머리 SHA를 대조하는 REST 병합으로 squash했다(`7c370a9`). 원격 브랜치는 자동으로 지워졌고(`ls-remote` 종료 2), 로컬 `dev`로 옮겨 병합된 브랜치를 지웠다.
- **`sweep`.** 사용자의 PC를 연결해 `step-up-02` 워크트리에서 쳤다. 이 브랜치와 `verify/09-pre-approved-tools`의 상태 폴더 둘을 "치웠다"고 냈다.
- **티켓 11.** `core/run.py`의 끊는 게이트가 나간 모델·도구 호출이 끝나 기록될 때까지 기다린 뒤 신호를 던지고, `run_paused`는 그 기록 뒤에 낸다. 기다리다 실행 타임아웃이 오면 승인 일시정지가 될 실행은 시간 초과로 끝낸다. ADR 0009에 이력 초안을 더했고 **아직 승인받지 않았다**.
- **회고 대기열.** `cloud-session-clone-has-no-origin-head`에 앞 일지의 사건을 18회차로 더했다(17회차는 다른 세션이 먼저 적었다).

## 검사

- 시험 먼저: 끊김 시험 여섯(부르는 방법 셋 × 끊김 둘)이 고치기 전에 빨갰다.
- `tests/core/test_run.py` 546 passed(셀프 리뷰 전). `ruff`, `pyright`, `lint-imports`가 통과했다.
- 새 변이 표 `.scratch/step-up-login/probes/halt_drain_mutations.toml`의 5개가 모두 기대대로 빨갰다.
- 고친 원문 6개를 옮긴 뒤 `require_login_mutations.toml`의 20개와 다른 두 표의 옮긴 변이가 기대대로였다. `mutate.py --staged`의 문제는 0이었다. `pause_index_mutations.toml`의 원문 8개는 이 브랜치 전부터 맞지 않는다.
- 기존 시험 도우미 `LoopBesideHaltingAgent`를 고쳤다. 끊는 호출이 먼저 돌아온다는 옛 동작에 기대어, 고친 코드에서는 0.5초 제한에 걸려서야 지나갔다. 도구를 다른 태스크가 풀게 했고 단언을 더 좁혔다(`send`가 성공으로 남고 마지막 이벤트가 결말이다).

- 첫 커밋 시도는 pre-commit이 막았다. web 시험 4개(30~60초 제한 초과)와 `tests/test_evaluation_results_http.py`의 1개(60초 안에 시험용 서버의 포트가 열리지 않음)가 빨갰다. 그 web 파일 넷(150 passed)과 파이썬 파일(13 passed)을 따로 돌리니 통과했다. 부하에서만 난 것으로 어림하고 코드를 고치지 않은 채 다시 커밋했다.

- 커밋 `e526860` 뒤 `origin/dev`(`885f2de`)를 합쳤다. 충돌 셋(대기열 항목 둘, 프로브 README)은 양쪽의 줄을 모두 살렸다. 이 브랜치의 회차는 뒤 번호로 밀었고, `/security-review` 앞에서 `origin/HEAD`를 손으로 세운 것도 회차로 더했다. PR 직전에 `origin/dev`를 한 번 더 합쳤고 같은 항목이 다시 충돌해 이 브랜치의 둘은 21·22회차가 됐다. 합친 상태의 `pyright`와 `tests/core/test_run.py`(552 passed)가 통과했다.

## 규칙 문서의 카나리아

`core.md`에 더한 문장의 물음을 새 명세 `.scratch/step-up-login/probes/canary/core_rule_halt_drain.toml`로 만들어 `tools/canary.py`로 돌렸다. 러너가 "통과 4 · 실패 0"을 찍었다(claude 2.1.358).

## 셀프 리뷰(`/code-review`)

범위는 base `7c370a9`, 고친 파일 13개, 커밋 0개, 미추적 0개다. 표준 축(sonnet)과 명세 축을 함께 돌렸다. Critical은 없었다.

- **고침(두 축, Major·Minor).** 나간 호출이 기록 없이 끝나도(에이전트의 `wait_for` 취소, 태스크 그룹 곁 작업의 실패, 모델 호출의 실패) `run_paused`를 남겼다. 그 일시정지는 승인해도 이어지지 않는다. 일시정지를 남기지 않고 원인 에이전트 코드의 `run_failed`로 끝내게 고치고 시험 둘을 더했다.
- **고침(표준 Major).** "부른 차례와 다르게 끝나면 `resume_mismatch`"는 반례가 있었다(이름·인자가 같은 호출은 결과가 바뀐 채 이어진다, 표준 축이 스크래치 스크립트로 봤다). ADR, `core.md`, 티켓의 문장을 고쳤다.
- **고침(Minor).** "기한이 오면 나간 호출을 취소한다"를 "실행 안에서 기다리던 호출"로 좁혔다(따로 띄운 태스크는 취소되지 않는 것을 명세 축이 재현했다). 취소를 단언하는 줄과 방식 셋의 사례를 더했다. 낡은 주석 넷, 변이 4·5의 느슨한 표지(`AssertionError`), 프로브 표의 판 칸을 고쳤다.
- **보류.** 승인이 필요한 도구를 한꺼번에 부른 실행의 재개(명세 Minor)는 이 티켓 전부터의 동작이라 티켓 "범위 밖"에 적었다. 새 시험의 에이전트 하나가 기존 도우미와 닮았다는 지적(표준 Nit)은 기존 것이 신호를 삼키는 모양이라 그대로 둔다.
- **다시 돌림.** `ruff check`, `ruff format --check`, `pyright`, `tests/core/test_run.py`(552 passed), `mutate.py --staged`(문제 0), 변이 표 `halt_drain`(5), `require_login`(20), 옮긴 `contract` 변이 하나가 기대대로였다.

## PR 직전 리뷰

CodeRabbit CLI가 이 환경에 없어 대체 둘을 돌렸다.

- **`/security-review`** (`4c7cd39` 시점, 범위 `origin/HEAD...`): High·Medium 0건. 리뷰 서브에이전트가 코드를 읽어 추적한 결과이고 공격 재현은 하지 않았다. 참고로 낸 한 가지(에이전트가 멈추기 전에 스스로 취소한 호출은 일시정지를 막지 않는다)는 재개가 `resume_mismatch`로 막히는 이 변경 전부터의 동작이라 그대로 둔다.

- **`bug-perf-review`** (`885f2de` 기준): Critical·Major 0건, Minor 2건. 서브에이전트가 가짜 포트로 실행해 공격했다.
  - 고침: 나간 모델 호출이 실패해 일시정지를 남기지 못하면 원래 오류가 어디에도 남지 않았다. 실패 문구 뒤에 그 오류를 붙였다.
  - 남김: 함께 부른 도구가 실패한 채 멈춘 실행의 승인은 이 변경 전부터의 동작이라 ADR 0009의 남는 한계 (5)와 티켓 "범위 밖"에 적었다.

## 회고

후보 6건. 승인 2건, 기각 4건, 넘김 0건. 만료한 항목은 없다(`tools/queue_open_rows.py`의 "만료할 항목"이 없음).

| 후보 | 판정 | 근거와 간 자리 |
|---|---|---|
| `pr-merge` 스킬의 `gh pr view`·`gh pr merge`를 클라우드에서 쓸 수 없어 `gh api` 명령을 새로 지었다(환경 지시에 따라 처음부터 `gh api`로 쳤고, `gh pr`의 실패는 이 세션에서 보지 않았다) | 승인(회차) | `skills-call-gh-pr-blocked-in-cloud`에 13회차 |
| 새 변이 둘의 표지를 `AssertionError`로 적어 아무 단언 실패에나 맞았다(셀프 리뷰가 잡았다) | 승인(회차) | `0579`에 10회차 |
| 문서의 닫힌 주장 둘에 반례가 있었다(셀프 리뷰가 잡았다) | 기각 | 리뷰가 잡도록 둔 기준이고 리뷰가 제 몫을 했다 |
| 판정 명령 둘(`pytest`, `mutate.py --staged`)을 파이프로 쳤다 | 기각 | 있는 훅이 그 자리에서 알렸고, 출력의 집계 줄로 판정했다 |
| 긴 줄, 시험 도우미의 타입 선언, 가짜 도구에 `echo` 누락 | 기각 | `ruff`, `pyright`, 시험이 그 자리에서 잡았다 |
| 임시 워크트리로 `cd`하기, 긴 heredoc | 기각 | 있는 훅이 막았다 |

## 인계 (PR 연 뒤)

PR #849(base `dev`)를 연 뒤 세션 컨텍스트가 인계 문턱을 넘어 `handoff.md`대로 새 클라우드 세션에 넘긴다. 이 세션의 지금 제목은 `feature/02-tools-only-for-signed-in-people`이다. 사용자가 아직 답하지 않은 질문은 없고, 새 세션이 이어 써야 할 스크래치패드 파일은 없다. 이 세션은 사용자의 PC에 붙어 있었고 새 세션은 붙어 있지 않다.

**병합은 사용자에게 먼저 묻는다.**

## 다음

- **봇 회차.** `merge.md` 2부터다. 첫 `@coderabbitai review` 코멘트는 아직 남기지 않았다.
- **병합 조건.** `core/run.py`를 고쳤으므로 `-m llm`과 로컬 모델 시험(비용을 보이고 확인받은 뒤)이 필요하다. 이 클라우드 환경에는 `AGENT_OS_ANTHROPIC_KEY`가 없어(값이 비었는지만 봤다) 사용자의 PC에서 돌린다. PC에 브랜치를 올리기 전에 커밋 id와 바뀌는 파일 목록을 사용자에게 보이고 요청을 받는다. 티켓의 검증 칸 둘은 그 뒤에 채운다.
- **사용자 승인.** ADR 0009의 2026-12-30 이력. 병합 전에 받는다. 이 세션은 아직 보여 드리고 묻지 않았다.
- **병합.** 사용자에게 먼저 묻는다.
- **남는 한계.** 티켓 11의 "범위 밖"(ADR 0009 이력). 그 가운데 승인이 필요한 도구를 한꺼번에 부른 실행의 재개, 순서가 바뀌는 재생, 끊김이 아닌 실패에서 남은 호출의 기록은 새 티켓감이다.
- **병합 뒤.** 로컬 모델 시험을 돌렸으면 PC에서 `llm_local.py sweep`을 친다.
- **`step-up-login`의 다음 티켓.** 03(서버에서 앞 대화 이어 가기)은 `ready-for-agent`이고 이 세션은 열지 않았다.
