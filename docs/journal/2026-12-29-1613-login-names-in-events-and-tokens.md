# 2026-12-29 (16:13) 로그인 요구의 이름과 사이트 토큰의 새 값 둘 (step-up-login 01)

브랜치 `feature/01-login-names-in-events-and-tokens`(기준 `origin/dev` `29459c6b`), 클라우드 세션이라 새 클론에서 시작했고 워크트리는 만들지 않았다(이 컨테이너를 쓰는 세션은 하나다. 사용자의 PC에서 이으면 `implement` 스킬의 워크트리 규칙을 따른다). 세션 설정은 `claude/busy-hawking-uv2vim`에 올리라고 적었지만 지시문이 준 브랜치 이름을 따랐다. 파일 이름의 시각은 한국 시각이다.

이 세션은 사람이 손으로 열어 지시문을 붙여 넣었다. 첫 줄이 시작 프롬프트가 아니라 지시문의 `다음 작업:` 줄이므로, 앞 세션의 open-session은 이 세션을 열지 못했거나 쓰이지 않았다. 까닭은 모른다(대기열 72).

## 사용자 프롬프트

> 사용자: 다음 작업: .scratch/step-up-login/issues/01-login-names-in-events-and-tokens.md. 로그인 요구로 끝난 실행과 넘겨받은 대화를 기록할 이름을 이벤트에 더하고, 서버가 사이트 토큰의 새 값 둘을 읽는다
> 다음 단계: 구현
> 어디서: 새 세션
> 시작 프롬프트: /implement .scratch/step-up-login/issues/01-login-names-in-events-and-tokens.md
> 브랜치: feature/01-login-names-in-events-and-tokens
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-1315-step-up-login-tickets.md의 "다음"
> 이어받을 상태: 없음
> 확인할 선행 조건: PR 814를 병합한 커밋의 dev CI가 초록인지 본다(지시문을 낼 때는 아직 끝나지 않았다). 사용자의 PC에서 열었으면 주 체크아웃이 dev에 있고 깨끗한지도 본다(앞 세션은 클라우드에서 돌아 보지 못했다)
> 이번 요청 범위: PR과 병합까지

## 시작 전 확인

- PR 814를 병합한 커밋 `29459c6b`의 dev CI는 모두 success이고 `llm`만 skipped였다(`gh api repos/njh6803/agent-os/commits/29459c6b/check-runs`로 봤다).
- 다른 세션과 원격 브랜치, 열린 PR 가운데 이 티켓을 맡은 것은 없었다(`git ls-remote`, 열린 PR 목록, 세션 목록 첫 쪽을 손으로 봤다).

## 셀프 리뷰 (`/code-review`)

본 범위: base `29459c6b`, 바뀐 파일 28개, 커밋 0개, 미추적 2개(트레이스 견본과 이 일지). Critical·Major는 두 축 모두 없었다.

고친 것(Minor·Nit):

- 거절 토큰의 서버 기록 시험이 어느 주장 때문인지도 단언하게 했다(기록이 비어도 초록이던 것).
- `http/auth.py`와 `channel/http/end_user.py`의 "신원(주체와 사이트 항목)"을 `EndUser` 타입을 가리키는 말로 바꿨다.
- `core/run.py` 모듈 독스트링의 런타임만 채우는 칸에 `taken_over_principal`과 ADR 0060을 더했다.
- `evaluation/store.py` 주석 "core가 적는 실패 원인 열"을 "sdk의 실패 원인 열"로 바꿨다. core는 아직 `login_required`를 적지 않는다.
- `events.py` 주석에서 `require_login`을 운영자가 지금 적을 수 있다고 읽히는 말을 고쳤다. 규칙 파일의 `require_login` 배열은 02가 싣는다.
- `.claude/rules/sdk.md`의 "(용어집 **적용 규칙**)"을 "(뜻은 용어집 **적용 규칙**과 ADR 0060)"으로 바꿨다. 용어집에는 아직 다섯뿐이다.
- `EMBED.md`의 거절 예를 주장별로 나눴다. 한 괄호에 묶은 `"true"`가 `anonymous_sub`에도 틀린 것처럼 읽혔다.

남긴 것:

- `CONTEXT.md`의 **적용 규칙**이 값을 다섯으로 닫는다. 명세의 문서 표가 02에 맡겼다. PR 본문에 적는다.
- `sites.py`의 `_login_verified`와 `_anonymous_subject`가 같은 골격이다. 둘뿐이고 거절 까닭이 다르다.

## 구현하며 확인한 것

- 시험을 먼저 고쳐 빨강을 본 뒤 코드를 고쳤다(sdk, core, 검색 점수, 토큰, 위젯 알림, 관리 화면 이름표). 저장 목록의 새 값은 그 줄만 지우면 새로 고침 시험이 빨개지는 것을 손으로 봤다.
- 트레이스 견본 시험은 새 칸 때문에 빨개진 뒤 `uv run python tools/trace_sample.py current 0.1.0-rc.7`로 견본을 더해 통과했다.
- 화면 사진 비교에서 달라진 것은 관리 화면의 둘(실행 패널, 대화 화면의 패널)과 위젯의 실패 알림 스토리뿐이었고, 다시 찍은 사진을 눈으로 봤다.
- 관리 화면 e2e 21, 위젯 e2e 58, 위젯 테스트 페이지 e2e 56이 통과했다.

## 규칙 문서의 카나리아

고친 규칙 셋마다 명세 하나를 `tools/canary.py`로 돌렸다(claude 2.1.358, 클라우드 세션). `sdk_rule_failure_cause`는 질문을 아홉째 값으로 바꿨고, `core_rule_runtime_only_events`는 셋째 물음을 더했고, `http_rule_site_token_claims`(`.scratch/step-up-login/probes/canary/`)는 새로 썼다. 셋 모두 러너가 "통과 4 · 실패 0"을 찍었다. `sibling_overlap.py`가 이 규칙들을 원천으로 든 다른 명세도 늘어놓았지만 고친 문장을 묻지 않아 돌리지 않았다.

## 첫 커밋을 막은 검사

첫 커밋은 `mutation tables`에서 막혔다. `.scratch/answer-eval/probes/source_hits_mutations.toml`의 변이 하나가 `retrieval.py`의 옛 줄을 원문으로 들고 있었다. 원문과 바꿀 글을 새 줄에 맞추고 `uv run python tools/mutate.py`로 그 표를 돌려 확인했다. 검색 점수의 판정 줄을 고치는 변경은 이 표도 함께 고친다. 나머지 검사는 그 시도에서 통과했다(pytest 874초, web-verify 396초).

둘째 시도는 검사가 모두 통과하고도 종료 코드 1이었다. `.git/hooks`에 `pre-commit`과 똑같은 `pre-commit.legacy`가 함께 깔려 pre-commit이 `installed in migration mode`로 실패했다(`commit-msg`도 같았다). 두 파일의 시각(07:37:03 UTC)은 카나리아가 `claude -p` 여럿을 동시에 띄운 직후다. 세션마다 도는 시작 훅의 `pre-commit install`이 겹친 것으로 본다(어림, 다시 만들어 보지 않았다). `uv run pre-commit install -f --hook-type pre-commit --hook-type commit-msg`로 다시 깔았다.

## 돌리지 못한 검사

- `-m llm`, `-m llm_widget`, `-m llm_portal`: 이 컨테이너에 `ANTHROPIC_API_KEY`와 `.env`가 없다.
- `-m llm_local`: `uv run python tools/llm_local.py run`이 `RUNPOD_API_KEY`와 terraform이 없다고 끝냈다(종료 코드 4). 그래서 예상 비용도 보지 못했다.

넷은 병합 전에 사용자의 PC에서 돌려야 한다.

## PR 직전 리뷰

CodeRabbit CLI가 이 컨테이너에 없어 대체 둘을 돌렸다.

- `bug-perf-review`(첫 커밋이 도는 동안 색인을 봤다): 0건. 오탐 1건은 `CONTEXT.md`의 값 다섯이고 02의 몫이다.
- `/security-review`(커밋 `ae46b146`): 높음·중간 0건. 서브에이전트가 코드를 읽었고 시험은 돌리지 않았다. `anonymous_sub`가 같은 발급자의 다른 로그인 주체를 가리킬 수 있다는 참고는 명세가 이미 정한 신뢰 범위다("런타임은 앞 실행의 주체가 정말 익명 주체였는지 보지 않는다").

## 티켓을 닫으며

상태를 `done`으로 바꿨다. 체크하지 않은 칸이 셋이다. ADR 0031의 행 승인(PR에서 받는다)과 검증의 둘(`-m llm` 계열과 `-m llm_local`)이다. 셋이 닫히기 전에는 병합하지 않는다.

## PR과 봇 회차

PR 818(base dev)을 열었다.

- claude-review 첫 회차: Minor 1, Nit 1. Minor는 `CONTEXT.md`의 적용 규칙이 값 다섯인 것이고 티켓 02의 수용 기준에 있어 고치지 않았다(PR 코멘트에 남겼다). Nit은 지적이 아니라고 적힌 확인 메모다.
- CodeRabbit: 무료 한도에 걸려 리뷰가 없었다. PR 직전 리뷰 둘로 갈음한다.
- `tools/wait_ci.py`는 GraphQL이 막혀 종료 4였고, REST(`gh api`)로 상태를 읽었다.
- 실제 모델 시험을 사용자의 컴퓨터에서 돌릴 수 있는지 보려고 `list_computer_folders`를 불렀다. 신뢰 확인 카드를 사용자가 허용했고, 폴더 셋이 보였다(`project`, `claude-code-mastery`, `claude-nextjs-starterkit`). 연결하지는 않았다.

## PC에서 돌린 실제 모델 시험

사용자의 말이다.

> PC project 폴더에 연결

> 여기서 폴더 연결

> PC에 꺼내고 시험 실행

> 중재 세션에 전달했습니다

- 이 세션을 사용자의 PC 폴더에 연결하고, PC 저장소에 워크트리 `.claude/worktrees/01-login-names-in-events-and-tokens`를 분리 HEAD로 만들어 커밋 `f7e83e58`을 꺼냈다. 꺼내기 전에 바뀌는 파일 목록을 사용자에게 보였다.
- `-m llm`: 24개 통과(533초). LLM 토큰 합계 269,126(입력 263,183, 출력 5,943), 트레이스 30개, 모델 호출 62건. 트레이스를 남기지 않은 2개는 세지 못했다.
- PC에는 무거운 실행의 차례를 정하는 중재 세션이 있다. 시작 전에 프로세스를 봤을 때는 도는 것이 없었지만, 중재 세션은 18:36에 `-m llm`이 다른 세션의 커밋 검사와 겹쳤다고 알렸다. 남은 시험은 그 세션의 신호를 받고 돌린다. 이 클라우드 세션에서 그 세션으로 보내는 답은 두 경로 모두 거절돼, 차례 요청은 사용자가 전했다.
- 중재 세션의 신호(19:14)를 받고 같은 커밋에서 이어 돌렸다. `-m llm_widget`: 2개 통과(358초). LLM 토큰 합계 24,054(입력 23,715, 출력 339), 트레이스 3개, 모델 호출 6건. `-m llm_portal`: 1개 통과(149초). LLM 토큰 합계 6,997(입력 6,925, 출력 72), 트레이스 1개, 모델 호출 2건. 끝난 뒤 PC에 이 워크트리의 프로세스가 없었고 컨테이너는 공용 `agent-os-test-postgres`뿐이었다.
- 세 시험은 PR 817을 dev에서 합치기 전의 커밋에서 돌렸다. PR 817이 바꾼 `channel/cli/interrupt.py`는 `serve`가 쓰지 않아 뒤의 두 시험은 다시 돌리지 않는다. `-m llm`도 다시 돌리지 않는다(PR 817이 자기 병합 전에 돌렸다).
- `-m llm_local`은 이 연결로 돌리지 않는다. 명령 하나의 상한이 10분인데 PR 817의 회차가 739.6초였다. 분리 HEAD에서는 그 명령이 돌지 않아 브랜치를 먼저 만들어야 한다.

## 병합 충돌

PR 817이 dev에 병합되며 `.scratch/retro-queue/cloud-session-clone-has-no-origin-head.md`의 승인 줄이 충돌했다. 두 브랜치가 각자 7회차를 더해서다. dev의 것을 7회차로 두고 이 브랜치의 것을 8회차로 옮겨 dev를 병합했다.

충돌을 풀 스크립트를 앞서 쓴 스크래치패드 파일 이름으로 쓰려다 쓰기가 거부됐고, 같은 차례에 함께 친 실행이 예전 스크립트를 돌렸다. 그 스크립트가 ADR 0031에 승인 문장을 한 번 더 붙여, `git diff HEAD`로 확인하고 커밋된 내용으로 되돌렸다.

## ADR 승인

PR 818을 보고하며 ADR 0031의 `login_required` 행을 보이고 승인을 물었다. 사용자의 답이다.

> ADR 새 행 승인

티켓의 그 칸을 체크했다. 모델 시험을 어디서 돌릴지는 답에 없었다.

## 회고

후보 5, 승인 3, 기각 2, 넘김 0.

| 후보 | 판정 | 조건과 간 자리 |
|---|---|---|
| `wait_ci`가 클라우드 세션에서 종료 4 | 승인 | 고침. `wait-ci-graphql-403-in-cloud-session` 5회차 |
| 클론에 `origin/HEAD`가 없다 | 승인 | 고침. `cloud-session-clone-has-no-origin-head` 8회차(PR 817이 dev에 7회차를 먼저 더해 병합 때 옮겼다) |
| git 훅이 `.legacy`와 함께 깔려 커밋 한 번(약 20분)을 잃었다 | 승인 | 고침. 새 항목 `concurrent-hook-install-leaves-legacy-hook` 1회차 |
| 시험 사례를 끼워 넣어 변이 표의 `events9`가 `events10`으로 밀렸다 | 기각 | `tools/mutate.py`로 그 표를 돌리자 그 자리에서 알렸다 |
| 위젯 시험을 앱 폴더에서 돌려 `window is not defined` | 기각 | 오류가 바로 났고 한 번의 호출만 들었다 |

반영은 모두 이 PR의 범위 밖이라 대기열에 두었다. 새 훅이나 검사가 없어 `hook_report`는 돌리지 않았다. 만료할 항목은 없었다.

## 다음

1. **PR 818 병합을 마친다.** 남은 것은 실제 모델 시험이고, 통과하기 전에는 병합하지 않는다.
   - `-m llm`, `-m llm_widget`, `-m llm_portal`은 `f7e83e58`에서 통과했다. 남은 `-m llm_local`을 키가 있는 곳(사용자의 PC)에서 이 브랜치의 끝 커밋으로 돌린다. `-m llm_local`은 `--yes` 없이 쳐 예상 비용을 보이고 확인받은 뒤에 `--yes`로 돌리고, 병합 뒤 `sweep`을 친다.
2. **병합한 뒤** step-up-login의 02, 04, 08이 막힘이 풀려 나란히 열 수 있다(`.scratch/step-up-login/issues/`).
