# 2026-12-29 (03:15) 운영자 채널의 설명 글에서 없어진 공유 토큰 지우기 (router-docstrings-drop-shared-token)

브랜치 `chore/router-docstrings-drop-shared-token`, 클라우드 세션(워크트리 없음), 기준 `origin/dev` `b496edf6`. 날짜와 시각은 한국 시각이다.

## 사용자 프롬프트

첫 메시지를 그대로 옮긴다. 그 뒤에 사용자의 정정이나 방향 전환은 없었다.

> `src/agent_os/channel/http/router.py`의 독스트링 둘이 없어진 공유 토큰을 아직 말한다. 코드의 동작은 바꾸지 않고 글만 지금의 사실에 맞게 고친다.
>
> ## 틀린 자리
> 1. `_account_of`의 독스트링(122줄 근처): "쿠키로 로그인했으면 짧은 JWT 의 `sub` 이고, 공유 토큰으로 온 요청은 없음이다."
> 2. 같은 파일의 라우터 안쪽 함수 `started`의 독스트링(155줄 근처): "쿠키로 로그인한 운영자가 보냈으면 그 계정의 이름을 요청한 계정으로 core 에 넘긴다. 공유 토큰으로 온 요청은 계정이 없어 칸이 빈다(`_account_of`)."
>
> ## 지금의 사실
> - ADR 0062(`docs/adr/0062-*.md`)가 공유 토큰을 없앴다. 운영자 경로(`/runs` 포함)는 로그인 쿠키의 짧은 JWT로만 열린다. `src/agent_os/http/auth.py`의 미들웨어 독스트링이 "공유 토큰은 없다(ADR 0062)"라고 적고, `Authorization` 머리로 온 요청은 401이다.
> - 같은 파일의 `operator_of`는 "그 밖의 운영자 경로에서 없음은 조립의 결함이다. 갈래가 있는 것은 scope 에서 읽은 값의 타입을 정적 타입이 모르기 때문이다"라고 적는다. 그러니 `_account_of`가 None을 돌려주는 갈래의 뜻도 그것에 맞춰 적는다.
>
> ## 할 일
> - 두 독스트링을 고친 뒤 `src/`, `tests/`, `.claude/rules/`에서 `공유 토큰`을 grep해, 지금도 공유 토큰이 통한다고 읽히는 다른 글이 있는지 본다. "없앴다"고 적은 글(`main.py`, `server.py`, `http/auth.py`)은 맞는 글이라 그대로 둔다. ADR과 일지는 기록이라 고치지 않는다.
> - `src/`를 고치는 PR은 티켓이 필요하다. 자리와 서식은 `docs/agents/issue-tracker.md`(harness 티켓은 `.scratch/harness/issues/<slug>.md`, 브랜치는 `chore/<slug>`)를 따른다.
> - 저장소의 `CLAUDE.md` 작업 규약대로 셀프 리뷰(`/code-review`)를 거쳐 dev로 PR을 연다.
>
> ## 끝난 모습
> 두 독스트링이 지금의 자격(로그인 쿠키)만 말하고, 시험과 타입 검사와 린트가 모두 지난다. 동작이 바뀌는 줄은 없다.
>
> 이 일은 step-up-login 기능의 명세를 쓰던 세션이 범위 밖에서 본 것이다.

## 고치기 전에 확인한 것

- `공유 토큰`을 한 줄씩 찾는 grep은 고칠 두 자리를 찾지 못한다. 두 자리 모두 "공유"와 "토큰" 사이에서 줄이 바뀐다(`git show origin/dev:src/agent_os/channel/http/router.py | grep -c '공유 토큰'`이 0을 찍었다). 그래서 줄바꿈과 주석 기호와 밑줄을 사이에 둔 꼴까지 찾는 스크립트를 스크래치패드에 써서 돌렸다. 커밋하지 않은 스크립트라 아래 수는 손으로 본 것이다.
- 고치기 전에는 `src/`, `tests/`, `.claude/rules/`의 추적 파일 386개에서 33자리였다. 앞뒤 글과 함께 모두 읽었다. 고칠 두 자리를 뺀 31자리는 공유 토큰이 없어졌다거나 옛 토큰을 실으면 401이라고 적은 글이라 그대로 둔다.
- `_account_of`의 이름이 없는 갈래는 코드에서 닿을 수 없는 자리다. 운영자 채널 라우터는 `dependencies=[REQUIRE_PERMISSION]`을 걸고, 로그인 없는 요청이 그 검사에 닿으면 `http/permissions.py`의 `_granted`가 `LookupError`를 던진다(코드를 읽었다). 그래서 사용자가 말한 대로 그 갈래의 뜻을 `operator_of`의 말(조립의 결함)에 맞췄다.

## 고친 것

- `_account_of`의 독스트링. 이름은 "로그인 쿠키의 짧은 JWT 에 든 `sub`"이고, 없음은 조립의 결함이며, 갈래가 있는 이유는 `operator_of`의 독스트링에 있다고 적었다. 이름 규칙 문장은 그대로 두고 줄만 다시 나눴다.
- `started`의 독스트링. 쿠키로 로그인한 운영자 계정의 이름을 요청한 계정으로 core에 넘긴다고만 적었다.
- 두 독스트링은 라우트 함수나 응답 모델의 것이 아니라서 계약 파일 `openapi.json`에 실리지 않는다.

## 확인

아래는 이 컨테이너에서 명령을 쳐 손으로 본 것이다.

- 동작: `git show origin/dev:…`의 파일과 고친 파일에서 독스트링을 뺀 `ast.dump`가 같다. 독스트링까지 넣으면 다르고, 바뀐 독스트링의 함수는 `_account_of`와 `started` 둘이다(스크래치패드 스크립트).
- 남은 글: 고친 뒤 같은 검색이 31자리를 찍었다. 위의 그대로 두는 31자리다.
- `uv run ruff check .`, `uv run ruff format --check .`, `uv run lint-imports`, `uv run pyright`: 모두 종료 0.
- 닿는 시험: `tests/channel/http/test_router.py` 108개, `tests/test_operator_accounts_on_runs.py`와 `tests/test_permissions.py` 91개, `tests/tools/test_export_openapi.py`(계약 파일의 최신성)와 `tests/test_server.py` 336개 통과.

## 셀프 리뷰 (`/code-review origin/dev`)

범위: base `b496edf6f73bc5ef8b792605e6113078857f77fe`, 바뀐 파일 1개(`router.py`), 커밋 0개, 미추적 2개(티켓, 이 일지의 머리 한 줄).

### Standards

Critical 0, Major 0, Minor 1(판단 사항), Nit 1.

- Minor: 티켓이 앞 티켓의 경로를 들지 않는다. `docs/agents/issue-tracker.md`는 병합된 티켓의 일을 이으면 새 티켓이 앞 티켓의 경로를 들라고 한다. 이 일은 `.scratch/admin-login/issues/13-remove-shared-tokens.md`의 남은 일이다.
  - 확인: 그 티켓의 커밋 `9a80339e`(#663)가 `router.py`를 고치면서 두 글을 남겼다(`git show 9a80339e:src/agent_os/channel/http/router.py`를 손으로 봤다).
  - 고쳤다. 티켓에 앞 티켓의 경로를 적었다.
  - 같은 지적이 "기능 밖에서 제품 코드를 고치는 일은 그 동작을 만든 기능 디렉터리에" 티켓을 두라는 줄도 함께 들었다. 사용자가 harness 티켓과 `chore/<slug>` 브랜치를 지시했으므로 자리는 그대로 둔다.
- Nit: 티켓의 "`Authorization` 머리로 온 요청은 401이다"가 넓다. 쿠키와 옛 머리가 함께 오면 쿠키의 계정으로 지나간다(`tests/test_operator_accounts_on_runs.py`의 `test_쿠키와_옛_공유_토큰이_함께_와도_머리는_읽지_않고_쿠키의_계정으로_본다`). 고쳤다. "`Authorization` 머리만 싣고 온 요청은 401이다"로 좁혔다.
- 범위 밖으로 알려 준 것: 관리 화면이 토큰을 넣던 때의 말이 `web/packages/ui/src/styles/theme.css` 41·57줄("관리 토큰 넣기")과 `web/packages/ui/src/components/molecules/TextField.tsx` 43줄("관리 토큰, 채널 토큰")의 주석에 남아 있다. 두 파일을 열어 봤고 맞다. 사용자가 정한 범위(`src/`, `tests/`, `.claude/rules/`) 밖이라 이 PR에서 고치지 않고 아래 "다음"에 적는다.

### Spec

Critical 0, Major 0, Minor 0, Nit 1. 빠지거나 덜 된 요구, 요구 밖의 변경, 틀리게 고친 요구는 없다고 했다.

- Nit: 티켓이 자기를 admin-login 13의 남은 일이라고 적으면, 규약(`docs/agents/issue-tracker.md`)을 글자대로 읽을 때 자리는 `.scratch/admin-login/issues/`다. 옮기지 않고, 티켓을 harness 폴더에 두는 것은 사용자의 요청이 정했다는 구절을 티켓에 더했다.
- 병합 전에 물을 것: 로컬 모델 시험(`llm_local`)의 병합 조건은 범위를 경로로 정하고 `channel/`이 거기 든다. 독스트링만 고친 경우의 예외는 적혀 있지 않다. `docs/constitution/operations.md` LLM 테스트 절을 읽어 확인했다. 아래 "돌리지 않은 것"에 적는다.

### 세 줄

- 고친 것: 티켓의 세 자리(앞 티켓의 경로, 401 문장, 티켓의 자리). `router.py`는 두 축 모두 지적이 없어 리뷰 뒤에 고치지 않았다.
- 남긴 것과 이유: `web/packages/ui`의 주석과 스토리(범위 밖).
- 다시 돌린 명령: `tools/check_md_tables.py`, `tools/check_line_separators.py`, `tools/check_quotes.py`(바뀐 파일만), `tools/check_instructions.py`, `tools/check_type_escapes.py`가 종료 0. 나머지는 커밋의 pre-commit으로 갈음한다.

PR 직전 리뷰에 밀 주장으로 넘길, 이 변경이 새로 쓴 문장은 다음과 같다.

- `_account_of`: "로그인 쿠키의 짧은 JWT 에 든 `sub` 이다", "운영자 채널에서 없음은 조립의 결함이다", "갈래가 있는 이유는 `operator_of` 의 독스트링에 있다"
- `started`: "쿠키로 로그인한 운영자 계정의 이름을 요청한 계정으로 core 에 넘긴다(`_account_of`)"
- 티켓: "`Authorization` 머리만 싣고 온 요청은 401이다", "공유 토큰을 없앤 앞 티켓 `.scratch/admin-login/issues/13-remove-shared-tokens.md`의 남은 일이고"

## 돌리지 않은 것

- `-m llm`과 `llm_local`(로컬 모델 시험). 두 시험의 계기와 병합 조건은 경로로 정해져 있어 `channel/`을 고친 이 PR도 범위에 든다. 이 컨테이너에는 `.env`가 없어 모델 키(`ANTHROPIC_API_KEY`)와 서버를 빌리는 키(`RUNPOD_API_KEY`)를 줄 수 없다. 바뀐 것이 독스트링뿐이라는 것은 위 "확인"의 구문 나무 비교로 봤다.
- 주석만 고친 앞 선례(일지 `2026-12-15-2104-compose-and-proxy-widget-admin-ui-port.md`)는 예상 비용(어림 30분 $0.27~$0.59)을 사용자에게 보이고 건너뛸지 물었다. 이 PR도 병합 전에 사용자가 정한다. 병합은 이번 요청에 없다.
