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

## 다음

pre-commit이 통과하면 PR을 연다.
