# 서버가 모델의 답을 조금씩 받는다 (answer-streaming 02) · 2026-12-31

사용자 PC의 주 체크아웃 `C:\project\agent`에서 했다. 브랜치 `feature/02-receive-model-answer-in-pieces`, 기준 `dev` `10de8cd5`.

## 사용자 프롬프트

첫 메시지는 앞 세션이 낸 지시문을 붙여 넣은 것이다.

> 다음 작업: .scratch/answer-streaming/issues/02-receive-model-answer-in-pieces.md. 서버가 모델의 답을 조금씩 받게 한다
> 다음 단계: 구현
> 어디서: 새 세션. 로컬 모델 시험의 키가 있는 사용자 PC에서 연다
> 시작 프롬프트: /implement .scratch/answer-streaming/issues/02-receive-model-answer-in-pieces.md
> 브랜치: feature/02-receive-model-answer-in-pieces
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-31-1135-fake-model-writes-in-pieces.md의 "다음"
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 결정: 시험 하나를 고친다

명세는 다음 조각(첫 조각도)을 실행 제한 시간의 절반 동안 기다려도 오지 않으면 끊긴 응답으로 본다. 기존 시험 `test_재개마다_다시_세고_멈춰_있던_시간은_세지_않는다`(`tests/core/test_run.py`)는 제한 1초에 모델이 첫 조각까지 0.6초를 써서, 새 규칙에서는 첫 실행이 시간 초과(`실행이 1초 안에 끝나지 않았다`, 원인 `timeout`)로 끝난다(스크래치패드의 임시 스크립트로 같은 장면을 돌려 손으로 봤다. 커밋하지 않았다). 티켓은 "실행 제한 시간의 지금 시험이 모두 그대로 통과한다"고 적어 둘이 부딪혔다.

선택 화면으로 물었고 받은 답은 "이 시험만 고친다 (권장)"이다. 화면에 적은 설명은 다음과 같다.

> 규칙은 그대로입니다. 시험의 모델만 0.3초씩 두 번 나눠 쉬게 바꿉니다. 임시 시험에서 이 방식으로 멈춤과 재개가 끝까지 가는 것을 봤습니다. 실제 사용에서는 첫 글자가 제한 시간의 절반(기본 300초)을 넘는 모델이 끊기고 다시 불립니다.

## 인계 전까지 한 것 (모두 커밋 전)

- core와 sdk: 조각으로 받는 규칙(새 파일 `core/receiving.py`), 다시 부르기(`core/ports.py`의 `ResponseCut`), 모델 파일의 `receive` 칸.
- 두 어댑터(`adapters/anthropic.py`, `adapters/openai_compatible.py`)와 가짜 모델 서버의 SSE 흉내, 시험.
- 계약(`openapi.json`, web의 생성 타입)과 관리 화면 시험 데이터의 `receive: null`.
- 문서: `.claude/rules/`의 core·sdk·adapters, `plugins/README.md`의 `receive` 절, 카나리아 명세 셋, 변이 표 `probes/receive_mutations.toml`과 그 README 줄, 티켓의 예외 메모(바꾼 시험 하나).
- 로컬 모델 시험에 단언 둘(답에 생각한 글의 표지와 도구 호출의 표지가 없다)을 더했다.

## 이 세션이 고치거나 번복한 것

- 동기 `stream()`이 키를 가리는지 보는 시험의 첫 판은 아무것도 재지 않았다(키를 읽는 함수 자신이 같은 문구를 냈다). 변이가 지나가는 것을 보고 401 응답이 키를 되울리는 서버로 다시 썼다.
- 가짜 Anthropic 서버의 `message_delta`에 `input_tokens`가 없어 조각으로 받은 응답의 입력 토큰이 0이었다. 라이브러리가 그 값을 `message_delta`에서만 읽어 가짜를 고쳤다.
- 두 어댑터도 쓰는 `closing`을 `core/receiving.py`에 새로 두었다. `core/run.py`의 `_closing`은 그대로다.
- `pnpm -C web typecheck`가 지운 화면(`app/runs`)을 가리키는 옛 `.next` 타입 캐시에 걸려, `web/apps/admin/.next/types`와 `.next/dev/types`를 지우지 않고 세션 스크래치패드로 옮겼다(git이 무시하는 빌드 산출물이다).
- `.claude/rules/adapters.md`의 Anthropic 모듈 설명(`ChatAnthropic`을 만드는 것과 상한만 든다는 문장)이 낡아 고쳤다.

## 확인한 것

- `pytest tests/core tests/sdk tests/test_fake_chat_model.py` 1118 통과, `test_openai_compatible.py`·`test_model_check.py` 121 통과, `test_anthropic.py`·`test_models.py`·`test_model_check.py` 87 통과, `test_local_model_llm.py`의 로컬 모델 아닌 것 13 통과.
- `ruff check`, `ruff format --check`, `pyright`, `lint-imports` 전체가 통과(종료 코드 0).
- `pnpm -C web verify` 통과(시험 파일 316, 6080 통과 · 1 건너뜀).
- `-m llm`은 `tests/core/test_model.py`만 쳤다(1 통과, 실제 Anthropic 호출). 그 실행의 토큰 합계 줄은 트레이스가 없어 0이었고 1개를 세지 못했다고 찍었다.
- 변이 표의 변이 다섯이 모두 기대대로였다.
- 카나리아 셋이 각각 통과 4(실험군 3, 대조군 1). `adapters` 것은 그 뒤 원천의 다른 문장만 고쳐 사전 확인으로 갈음했다.

## 셀프 리뷰

2027-01-01. 고정점 `10de8cd5`, 수정 36개, 커밋 0개, 미추적 6개. 인계에 실패한 그 세션에서 두 축을 돌렸다.

- 표준 축: Critical 0, Major 1. Minor와 Nit 여럿.
- 명세 축: Critical 0, Major 1, Minor 2, Nit 4.

고친 것:

- (명세 Major) 한꺼번에 받을 때 이름 없는 호출이 거절되지 않았다. 라이브러리가 없는 이름을 빈 글로 읽는다. 모델 서버 어댑터의 응답 훅이 JSON 본문에서 원래 호출을 다시 읽어 `invalid_tool_calls`에 옮긴다. `null`과 `[]`인 인자도 같은 길로 거절한다(표준 Minor). 두 방식의 시험을 먼저 빨갛게 보고 고쳤다. 변이 하나를 더했다.
- (표준 Major) `plugins/README.md`의 `receive` 절은 3행이 조각 하나로 온 호출에는 맞지 않았고, "가짜 모델 서버로 시험"은 한 행에만 맞았다. 3행을 "도구 호출의 번호를 겹쳐 보내거나, 번호 없이 인자를 나눠 보낸다"로 고치고, 네 갈래를 실제 모델 서버 어댑터에 지나게 하는 시험을 더했다.
- 로컬 모델 시험의 표지에 `call:`을 더했다(명세 Minor).
- 낡았거나 넓게 적은 문장을 고쳤다: `core.md`(`reply_from`, 문구에 무엇이 실리는지, "core는 제공사를 모르고"), `ports.py`의 같은 문장, `adapters.md`와 두 어댑터의 독스트링(응답 검증 오류는 `ResponseCut`이 아니다, Anthropic의 오류 본문 끊김), `receiving.py`의 취소 문장, `model.py`의 예외 이름.

반영하다 `tools/check_instructions.py`가 두 `_astream`의 `stream_usage: bool | None`을 막는 것을 봤다. 인계 전에 이 검사를 치지 않아 늦게 나왔다. 첫 고침은 매개변수를 `object`로 넓히는 것이었는데 검사를 피하는 모양이라 버렸다. 매개변수를 지우고 `kwargs`로 넘긴다. `anthropic.py`만 상위 메서드가 그 칸을 따로 받아 `kwargs`에서 꺼내 좁혀 넘긴다.

남긴 것과 이유:

- `receiving.closing`과 `run._closing`의 중복: `run._closing`은 닫다가 난 뒤의 예외를 삼키고 첫 오류를 남기는 규칙이 있어 같은 함수가 아니다.
- 두 어댑터 `_astream`의 뼈대 중복: 끊김을 가르는 조건이 제공사마다 달라, 합치면 조건을 넘겨받는 층이 하나 늘어난다.
- `reply_from`과 `read_reply`의 깨진 호출 검사 중복: 한 모듈 안의 두 진입점이다.
- Anthropic에서 오류 상태의 본문을 읽다 끊기면 다시 부른다: 드물고 잃는 것은 요청 몇 번이다. SDK 코드를 읽었고 재현하지 않았다.

PR 직전 리뷰에 밀 주장:

- "그래서 응답 훅이 JSON 본문에서 원래 호출을 다시 읽어 조각으로 받을 때 거절하는 것(이름 없음, 객체가 아닌 인자)을 `invalid_tool_calls` 에 옮긴다."
- "예외 하나는 오류 상태의 본문을 읽다 끊긴 것이다. SDK 가 감싸지 않아 `ResponseCut` 이 되어 다시 부른다"
- "거절의 문구는 인자의 글을 싣지 않고, 깨진 호출의 문구는 도구 이름만 든다(응답 검증이 먼저 막는 모양은 칸의 자리만 든다)."

다시 돌린 것: `ruff check`·`ruff format --check`(`src`, `tests`), `pyright`, `lint-imports`, `check_instructions.py`, `check_type_escapes.py` 통과. `pytest -n 8 tests/adapters tests/core tests/sdk` 1663 통과. 변이 표의 변이 여섯이 기대대로.

## 관리 화면 사진

`pnpm -C web visual:admin` 301 통과, 5 실패(42.9분). 320px의 `plugindetail` 둘은 매니페스트에 `"receive": null` 한 줄이 늘어 화면이 20px 길어졌다(받은 사진과 정답 사진을 눈으로 견줬다). 1280px의 `plugindetail--disabled`와 `pluginlist--list`는 30초 시간 초과였다.

`pnpm -C web visual:admin:update --grep plugin`으로 `plugindetail` 8장(켜짐·꺼짐, 320·1280, 밝음·어두움)만 다시 썼고 14개가 통과했다. `pluginlist--list`는 그대로 통과했다. 다시 쓴 1280px 사진 한 장을 눈으로 봤고 `"receive": null` 줄이 있다.

## 릴리스 노트

느낌표와 `upgrade/` 원고를 붙이지 않았다. 조금씩 보내지 못하거나 끝난 이유를 보내지 않는 모델 서버의 안내(`receive = "whole"`)는 명세(`spec.md`)가 릴리스 노트의 "올리기 전에 볼 것"에 적는다고 정했고 티켓 14의 수용 기준이 그것을 든다.

## 결정: 측정 회차의 GPU를 빌린다

2027-01-01. 선택 화면으로 물었고 받은 답은 "빌려서 돌린다 (권장)"이다. 화면에 적은 설명은 다음과 같다.

> 티켓의 측정 회차(기본 에이전트의 사례 14개와 로컬 모델 시험)를 한 번 돌립니다. 첫 후보는 RTX A5000 두 장(30분 약 $0.27, 90분 약 $0.81)이고, 띄우지 못하면 3090 두 장($0.50, $1.50), A40 두 장($0.59, $1.77), A40 한 장에 서버 둘($0.29, $0.88) 순서입니다. 첫 후보는 지금 모델 파일로 띄워 본 적이 없습니다. 병합 직전에 한 번 더 빌리는 시험이 있고, 그때 비용을 다시 여쭙니다.

## 실제 모델 시험(`-m llm`)

2027-01-01. 첫 회차는 25개 가운데 23 통과, 2 실패였다(18분 14초, 토큰 합계 274,690: 입력 269,336, 출력 5,354). 실패 둘은 `serve`가 서지 않은 것이고 서버 로그는 비어 있었다. 그때 관리 화면 사진과 GPU를 빌리는 시험이 함께 돌고 있었다. 그 둘만 다시 돌려 2 통과였다(토큰 합계 27,301: 입력 26,754, 출력 547). 시작 제한 30초를 부하 때문에 넘긴 것으로 어림한다(재지 않았다).

## 로컬 모델 측정 회차

2027-01-01. 공유 A40 한 장에서 섰고(`pods`의 A5000, 3090, A40 두 장은 서지 않았다) 명령 전체가 1858.5초, 시간당 $0.59라 약 $0.30이다(어림). 명령은 종료 코드 1로 끝났다(통과 26, 실패 6). 빈 답, 실패한 실행, 생각한 글이나 도구 호출의 표지는 0건이라 `receive = "whole"`을 적지 않았다. 실패한 6건 가운데 4건은 gpt-oss의 답이나 도구 선택이고 2건은 `serve`가 서지 않아 재지 못했다. 사례별 표는 `.scratch/answer-streaming/probes/README.md`에 있다. 그 회차 뒤 `list-pods`가 `pods: []`였다.

티켓은 `Status: done`으로 닫되 53행(사례 열넷, 2건을 재지 못함)과 66행(병합 조건 시험)의 칸은 비워 두고 까닭을 적었다. 병합 조건 회차에 두 사례를 함께 돌린 뒤 채운다.

## 첫 커밋이 막힌 것

첫 커밋은 pre-commit에서 시험 6건과 변이 표 검사가 실패했다(11962 통과). 앞서 `tests/adapters`·`tests/core`·`tests/sdk`만 돌려 그 밖의 시험을 놓쳤다.

- `tests/test_main.py` 2건과 `tests/worker/test_worker_process.py` 2건: 가짜 모델 서버가 답을 JSON 한 덩어리로 내, 조금씩 받는 서버가 "조각 하나 보내지 않고 응답을 끝냈다"로 실패했다. 가짜가 조각으로 내게 고쳤고 단언은 그대로다.
- `tests/channel/http/test_router.py`의 계약 컴포넌트 목록에 `ModelReceive`를 더했다. 티켓이 계약에 그 이름을 세우라고 정했다.
- `test_데이터베이스에_닿지_못하면_1로_끝난다`는 60초를 넘겼다. 고치지 않고 다시 돌려 통과했다(세 파일 428건 통과).
- `timeout_mutations.toml`(11개 모두 기대대로)과 `broken_tool_calls_mutations.toml`의 원문이 옮겨진 코드를 가리키게 고쳤다. 고친 뒤에도 '멀쩡한 호출이 섞여도 거절한다'의 변이가 살아남았다. 한꺼번에 받는 길에 그 모양의 시험이 없었고, 그 길은 `read_reply`와 `reply_from`이 같은 거절을 둘 다 갖고 있었다. `_REJECTED`에 섞인 사례를 더하고 변이를 길마다 하나씩 두어(한꺼번에 받는 쪽은 두 자리를 함께 망가뜨린다) 넷이 모두 잡혔다.

둘째 커밋은 pytest가 모두 통과했고(3159.5초) web 시험 1건만 실패했다(`BackupsPage.schedules.test.tsx`의 '입력이 멈춘 뒤 한 번만 묻고', 6079건 통과). 그 파일만 다시 돌려 51건이 통과했다. 2026-12-23에도 부하 때 실패한 시간에 민감한 시험이고 이 작업은 그 화면을 건드리지 않아 고치지 않았다.

셋째 시도 앞에 변경을 `git stash`로 치우고 `origin/dev`(`bdb8bdc9`)를 빨리 감기로 받았다. 병합 커밋의 검사 한 바퀴를 아끼려고 첫 커밋 앞에 받았다. `tests/adapters/fake_model_server.py`와 그 시험이 충돌했다. dev의 deploy-package 06이 대본대로 답하는 '혼자 뜨는' 길을 더했는데 답이 늘 한 덩어리라, 조금씩 받는 서버와 붙이면 실행이 모두 실패한다. 대본의 답이 조각을 달라는 요청에는 조각으로 가게 했다(`Reply.streamed`, 시험 2건). `fake_model_server_mutations.toml`의 원문 하나를 따라 고쳤고 6개 모두 기대대로였다. `tests/adapters` 607건 통과.

### 셋째 커밋 실패와 사용자의 답 (2027-01-01)

셋째 커밋은 pytest 44건(`tests/tools/test_manage.py` 43건과 worker의 시간 초과 1건)과 web의 Storybook 시험 파일 47개(브라우저 연결 끊김)가 실패했다. 43건은 가짜 docker가 윈도 파이썬의 `\r\n`을 그대로 넘겨 난 것이고, 임시 사본에서 `tr -d '\r'`을 넣자 43건이 통과했다. AskUserQuestion으로 어디서 고칠지 물었다.

> 사용자: "이번 PR에서 함께 고친다 (권장)" (설명: "tests/tools/test_manage.py의 가짜 docker에 줄 끝을 지우는 처리를 넣고, PR 설명에 따로 적습니다. 배포 스크립트는 건드리지 않습니다. 다음 커밋에 함께 들어갑니다. 커밋 검사는 이 PC에서 앞서 30~55분쯤 걸렸고, 부하 때문에 다른 시험이 가끔 실패하면 다시 돌려야 합니다.")

고치기 전에 dev를 다시 받으니 #897(deploy-package 09)이 같은 방법으로 이미 고쳐 놓아, 이 PR은 그 파일을 건드리지 않는다. `origin/dev`(`93b36669`)를 빨리 감기로 받았고 충돌이 없었다. pyright와 `pnpm -C web typecheck`가 통과했다.

## PR 직전 리뷰 (CodeRabbit CLI 0.7.5, `ea52f9f89`)

넷째 커밋이 통과해 `ea52f9f89`가 됐다. CLI는 끝까지 돌았다(`review_completed`, 지적 4건, `Seat: not assigned`). 서브에이전트가 1건을 더했다.

| 지적 | 판정 |
|---|---|
| Major `core/receiving.py`의 `whole + piece`: 조각마다 더해 도구 인자가 긴 답에서 시간이 길이의 제곱으로 늘고 이벤트 루프가 멈춘다 | 유효. 조각을 모아 끝에 한 번 더한다 |
| Minor `tests/core/test_run.py`의 `open_late`: 실패하면 시험이 멈출 수 있다 | 유효. `finally`에서 태스크를 거둔다 |
| Minor(서브에이전트) 끝난 이유를 두 조각에 싣는 서버면 `lengthlength`가 되어 길이 상한 거절을 지나친다 | 값이 작아 함께 고친다. 머리 정보의 글자 칸은 마지막 값을 쓴다 |
| `receive_mutations.toml`의 `ResponseCut(` 표지 | 오탐. 잡힌 예외가 그것일 때만 출력에 나온다 |
| `test_fake_model_server.py`의 조각이 갈라져 올 수 있다 | 오탐. 서버가 한 번의 `write`로 보낸다 |

고친 것: `core/model.py`의 `added_chunks`가 조각을 한 번에 더하고 머리 정보의 글자 값은 마지막 것을 쓴다. 시험 3건을 먼저 써 실패를 봤고(인자 300자에 읽은 글자 수 52,960), 고친 뒤 `tests/core`와 두 어댑터 시험 726건이 통과했다. 변이 표에 둘을 더해 8개 모두 기대대로였다.

## PR 906 봇 첫 회차 (`d368e78e6`)

고침 커밋(`d368e78e6`)이 통과해 푸시하고 PR 906을 열었다. CI 검사는 모두 초록이었다.

| 지적 | 판정 |
|---|---|
| claude-review Major: 제목에 느낌표가 없다 | 유효. `operations.md`의 "손대지 않으면 올린 뒤 동작이 멈추는 변경"에 든다. 제목을 `feat!:`로 바꾸고 `docs/release-notes/upgrade/model-receive-whole.md`를 실었다. 티켓 14에 이미 실었다고 적었다 |
| CodeRabbit Minor: `read1()`이 사건의 일부만 돌려줄 수 있다 | 유효. PR 직전에는 오탐으로 봤으나 CodeRabbit이 나눠 보낸 소켓에서 `b'data'`를 봤다고 했다. 길이만큼 읽게 고쳤다 |
| CodeRabbit Minor: 프로브 두 파일이 `model_caller`를 옛 인자로 부른다 | `local-model/probes/support.py`는 고쳤다(가짜 모델로 불러 답을 받았다). `all_deny_resume_call.py`는 `AnthropicModels`가 dev에 이미 없어 이 PR 전부터 불러올 수 없어 두었다 |

## 아직 하지 않은 것

1. 커밋, PR, PR 직전 리뷰, CI와 봇 리뷰 반영.
2. 병합 조건의 로컬 모델 시험. 마지막 봇 회차 뒤에 비용을 먼저 확인받고, 재지 못한 두 사례를 함께 돌린다. 티켓의 53행과 66행을 채운다.
3. 병합, `sweep`.

`sibling_overlap.py`(2027-01-01): `origin/dev`가 `acb6456`로 앞섰고, 열린 PR #896이 같은 `probes/README.md`를 고친다. 번호 겹침은 없었다.

## 인계

2027-01-01 00:58, `셀프 리뷰 직전`에서 컨텍스트가 인계 문턱을 넘었다. 이 세션의 제목은 `feature/02-receive-model-answer-in-pieces`였다. 멈춘 사진 비교의 컨테이너(`a750bb65ae64`, 마운트가 `C:\project\agent\web`인 것을 확인)를 껐고 기준 사진은 바뀌지 않았다.

```
다음 작업: .scratch/answer-streaming/issues/02-receive-model-answer-in-pieces.md. 서버가 모델의 답을 조금씩 받게 한다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다. 로컬 모델 시험의 키가 있는 사용자 PC에서 연다
시작 프롬프트: /implement .scratch/answer-streaming/issues/02-receive-model-answer-in-pieces.md
브랜치: feature/02-receive-model-answer-in-pieces
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-31-2353-receive-model-answer-in-pieces.md
이어받을 상태: 인계: 셀프 리뷰 직전. 구현은 끝났고 커밋하지 않은 변경이 그 브랜치에 있다. 셀프 리뷰(/code-review, 고정점 10de8cd5)부터 하고, 남은 일의 순서와 로컬 모델 시험의 견적(사용자에게 아직 묻지 않음)은 일지에 있다. docs/journal/2026-12-31-2353-receive-model-answer-in-pieces.md
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-31T15:59Z

인계 못함 셀프 리뷰 직전: `open_session.ps1`이 `page=`까지 간 뒤 멈춰 보내지 않았다. 새 세션 화면의 폴더를 읽지 못했고, 지시문 입력창 가까이에 `환경:` 버튼이 6개라 어느 것이 새 세션의 것인지 가르지 못했다. 사용자에게 남은 화면의 지시문을 보내지 말라고 알리고, 이 세션에서 셀프 리뷰를 잇는다. 같은 자리를 다루는 `chore/open-session-env-menu-and-button` 세션이 따로 있다(`list_sessions`, 2027-01-01 01:02).
