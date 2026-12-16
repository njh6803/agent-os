# 2026-12-16 (16:38) 위젯이 예시 질문의 모양을 답에서 읽고 주소 검사를 좁힌다 (portal-admin 티켓 12)

브랜치 `feature/12-widget-reads-example-style-and-stricter-url-check`, 워크트리 `.claude/worktrees/12-widget-reads-example-style-and-stricter-url-check`. 모델 Sonnet 5.5 / high. 나란히 도는 세션 셋 가운데 셋째다.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: /implement .scratch/portal-admin/issues/12-widget-reads-example-style-and-stricter-url-check.md

범위는 "PR과 병합까지"다. 병합은 워크트리 사본의 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 사용자의 정정이나 방향 전환은 없었다. 디자인 시스템 웹 편집 확인(`sync-design-system 확인`)은 `clean`이라 찾은 것이 없었다.

## 한 일

- 서버(`widget-admin/`): 위젯 설정 답에 `example_questions_style`(없으면 `null`)을 더했다. `settings.py`의 `COLUMNS`와 `WidgetSettings`, `database.py`의 `read_widget_settings`가 그 칸을 읽고, 계약 파일 `widget-admin/openapi.json`과 생성 타입 `web/packages/widget-admin-client/src/generated/openapi.ts`를 같은 변경에 다시 뽑았다. 명세 "판 표시"가 칸을 더하는 것은 판을 올리지 않는다고 적어 `schema_version`은 1 그대로다.
- 위젯: `widgetSettings.ts`가 `example_questions_style`을 다른 모양 칸 셋과 같은 `choice`로 읽는다(없거나 `null`이면 `list`, 모르는 값이면 `list`와 항목 이름을 든 `console.error`). `resolve.ts`가 그 값을 `exampleStyle`로 화면 부품에 넘긴다. 부품이 그리는 모양은 바꾸지 않았다.
- 위젯의 주소 검사(`address.ts`): 사용자 정보 자리(`@`)와 2,000자 초과를 받지 않고, 공백·제어 문자·보이지 않는 글자(`\p{C}`·`\p{Z}`), 호스트 자리의 `\`, 호스트 자리의 `%`, 호스트가 빈 주소도 받지 않는다. 판정 근거는 서버의 `url_problem`과 같다.
- 사례 표(`tests/fixtures/url_cases/cases.json`): 05의 메모가 넘긴 경계(`https://.`, `https://example.com:`, 공백 U+001C~001F·U+0085·U+FEFF, 호스트의 역슬래시와 `% | ^ < > [ ]`, IDN)와 풀리는 이스케이프(`%41`, `%2e`)를 더했다. 행마다의 판정은 서버의 `url_problem`으로 뽑았고 위젯의 시험이 같은 표를 읽어 판정만 견준다. 표를 읽지 않는 자리를 잡는 시험(`READERS`)에 위젯의 시험 파일을 더했다.
- 시험: 서버(`tests/widget_admin/`)는 답에 모양 셋(`list`·`pills`·`band`)이 실리는 것과 21개 속성의 계약을 본다. 위젯은 `widgetSettings.test.ts`(스무 열쇠), `resolve.test.ts`, `WidgetExamples.test.tsx`(모양 셋, `null`, 칸 없음, 모르는 값), 위젯 e2e(모양이 답으로 닿아 알약은 가운데 정렬, 띠는 입력창 위, `null`은 세로 목록)를 더했다.

## 고친 것과 번복한 것

- `FULL_SETTINGS`는 0001 표의 열아홉 칸 그대로 둬야 했다. 0001 표에는 새 칸이 없어, 거기에 모양 칸을 넣으면 삽입이 깨진다. 그래서 새 칸은 따로 `EXAMPLE_STYLE_SETTING`으로 두고 필요한 시험에서만 합친다.
- 시험에서 "모르는 필드"로 `example_questions_style: 1`을 쓰던 사례는 이제 알려진 칸의 잘못된 모양이 되어 답 전체가 읽히지 않는다. 모르는 필드 사례는 다른 이름으로 바꿨다.
- `pnpm generate:api-client -- --target …`는 `--`를 계약 경로로 읽어 실패했다. `--` 없이 `--target widget-admin-client`로 쳤다.
- `run_checks.py`의 web 단계가 `address.test.ts`의 Prettier 서식에서 빨갰다. 파일만 `prettier --write`로 맞추고 `pnpm -C web verify`를 다시 쳐 통과했다.

## 확인한 것

아래는 이 세션이 손으로 친 명령의 결과다. 아래 시험은 뒤에 이어지는 셀프 리뷰 반영(아래 절) 이전의 판이다.

- 서버 시험(주소, 읽기, 계약)과 `ruff check`·`ruff format --check`: 통과.
- `pnpm -C web/apps/widget exec playwright test`: 58건 통과(4.9분).
- `uv run --env-file C:/project/agent/.env pytest -m llm_widget`: 2 통과(164.05초). `LLM 토큰 합계 24,057(입력 23,715, 출력 342). 트레이스 3개, 모델 호출 6건.`
- `pnpm -C web visual:widget`: 112건 통과(3.7분). 기준 그림이 그대로다.
- `uv run python tools/run_checks.py`: 첫 실행에서 web-verify가 위 서식 지적으로 빨갰고 나머지(check-ticket, lint-imports, check-notes, zizmor, check-instructions, check-type-escapes, pyright 둘, run-hooks, pytest 1634초)는 `Passed`였다. 서식을 고친 뒤 `pnpm -C web verify`: Vitest 232 파일, 4467 통과 1 건너뜀, `check:tsconfig`까지 통과했다.
- `uv run python tools/sibling_overlap.py`: 번호 겹침과 함께 고친 파일이 없다.

## 셀프 리뷰

범위: 기준 `2cddaed1`(origin/dev와의 merge-base), 20개 파일 변경, 커밋 0, 미추적 0. 표준 축은 sonnet·high, 명세 축은 세션 모델.

### 표준 축 보고

이 절과 아래 명세 축 절의 수(93개 경계 입력, 10,615개 코드 포인트, 유니코드 판 15.0과 17.0)는 서브에이전트가 스크립트로 두 판정을 대 보고 보고한 값이다. 이 세션이 다시 재지는 않았다. 아래 "고친 것"의 `%` 세 행만 이 세션이 서버의 `url_problem`을 불러 확인했다.

타입 우회와 이름 규칙의 위반은 없었다. 서버 `url_problem`과 위젯 `isAcceptedAddress`를 93개 경계 입력으로 맞대 본 결과, 표 밖에서 갈리는 입력이 있다.

- 서버는 거절하고 위젯은 받는다: 호스트의 풀리는 이스케이프(`https://%41.com`, `https://a%41.com`, `https://%2e.com`)는 `new URL`이 풀어 받는다. 유니코드 판 차이로 새 글자(U+1FAE9, U+1C89, U+10D4A)도 위젯만 받는다.
- 서버는 받고 위젯은 거절한다: 잘못된 퓨니코드(`https://xn--.com`), IPv4 꼴 호스트(`https://1.2.3.256/`, `https://1.2.3.4.5/`), 전각 `％`. `new URL`이 더 엄격하다.
- Mysterious Name(낮음): 주소 문제 글이 공백과 호스트의 `\` 거절을 말하지 않았다.
- 살아 있는 명세에 "열아홉"이 남았다고 알렸다(`.scratch/widget-admin-server/spec.md` 67·258·303줄, 같은 폴더 티켓 01의 40줄). 미래형 문장 둘(`widget-login-state` 티켓 10의 5줄, 그 명세 413줄)도 알렸다.

### 명세 축 보고

완료 조건 일곱 줄은 모두 구현되었고 범위 넘침은 없다. 판 표시를 올리지 않은 것, 모르는 값과 빈 값의 처리가 다른 모양 칸 셋과 같은 것, 부품이 그리는 모양을 바꾸지 않은 것을 확인했다. 계약 변경이 거짓으로 만든 문장(속성 20→21, 칸 열아홉)은 고쳐져 있다.

- (c) 서버와 위젯의 판정이 갈린다: `https://%41.com/`(위 표준 축과 같은 사실).
- (c) `address.ts`의 범주 주석이 파이썬 `isspace() or not isprintable()`과 같은 범주라고 적은 것이 유니코드 판이 다를 때는 거짓이다. 파이썬 3.12는 유니코드 15.0이고 Node 24는 17.0이라, 전체 코드 포인트를 훑으면 파이썬은 거절하고 JS는 받는 글자가 10,615개이고 반대는 0개다.
- (a) 칸이 아예 없는 답을 받아 모양까지 잠그는 전체 위젯 시험이 없었다.
- (a) e2e에서 모르는 값 사례는 서버 표의 `CHECK`가 막아 단위 시험만 본다(e2e 주석이 이 사실을 적었다). e2e의 "값이 없음"은 `null`뿐이다.

### 판정과 반영

고친 것:

- 호스트의 `%`: 위젯이 `new URL`로 넘기기 전에 호스트 자리 글자에서 `%`를 거절하도록 `address.ts`에 한 줄을 더했다. 대괄호는 같은 방식으로 막지 않았다(이 세션이 `uv run python`으로 서버의 `url_problem`을, `node`로 `new URL`을 불러 보니 `https://[::1]/`은 둘 다 받고 짝 없는 `https://exa[mple.com/`은 둘 다 거절했다. 서버가 받는 까닭은 `urlsplit`의 `hostname`이 대괄호를 떼기 때문이라고 코드를 읽어 짚었다). 사례 표에 `https://%41.example.com/login`, `https://a%41.example.com/login`, `https://%2e.example.com/login`을 `not_url`로 더했고, 서버의 `url_problem`이 세 행 모두 `not_url`을 내는 것을 직접 불러 확인했다.
- `address.ts`의 범주 주석에 두 언어의 유니코드 판이 다르면 새로 배정된 글자를 한쪽만 받을 수 있다는 것(파이썬 3.12는 15.0, node 24는 17.0)을 덧붙였다. 머리 주석에는 호스트 자리의 `%` 거절을 적었다.
- 주소 문제 글(`widgetSettings.ts`)이 공백, 호스트의 `\`와 `%`도 말하게 보강했다.
- 칸이 없는 답 시험(`WidgetExamples.test.tsx`)을 더했다. 기본 답에는 이 칸이 없고 세로 목록으로 서며 문제를 남기지 않는다.

남긴 것과 이유:

- 서버가 받는 잘못된 퓨니코드와 IPv4 꼴 호스트를 위젯이 거절하는 것: 위젯이 더 엄격한 쪽이라 잘못 열릴 주소는 없고, 운영자가 저장한 주소를 위젯이 조용히 버릴 수 있는 쪽이다. 서버를 더 엄격하게 고치려면 서버·화면 규칙과 사례 표를 함께 바꾸는 변경이라 이 티켓의 범위(위젯의 규칙을 서버와 맞추는 것)를 넘는다. 후속 후보로 둔다.
- 유니코드 판 차이(10,615개 코드 포인트, 파이썬 쪽이 더 엄격): 두 런타임이 다른 판을 쓰는 한 없앨 수 없다. 서버가 더 엄격한 쪽이라 위험은 작고 주석으로 사실을 적었다.
- 주소 문제 글이 받은 값을 그대로 싣는 것(2,000자를 넘는 값 포함): 서버가 이미 2,000자로 막는 값이라 보류한다(PR 직전 리뷰가 이 근거를 고쳤다. 서버가 막는 곳은 쓰기 길이고, 저장 계층에는 길이 제약이 없고 읽기 길은 다시 검사하지 않는다. 아래 "PR 직전 리뷰").
- e2e에서 "칸이 없음"을 따로 두지 않은 것: 서버가 답에 이 칸을 항상 싣고(계약의 `required`) 없는 경우는 `null`로 같은 길을 밟아, 실제 서버에서는 칸이 빠질 수 없다. 칸이 없는 답은 전체 위젯 시험이 본다.
- `.scratch/widget-admin-server/spec.md`와 그 티켓 01의 "열아홉" 서술, `widget-login-state`의 미래형 문장: 끝난 기능의 명세와 티켓은 당시의 계약을 적은 기록으로 두고 고치지 않았다. 어느 쪽이 기록인지는 `docs/constitution/operations.md` 문서 위치 절이 정한다. 이 판단은 PR 직전 리뷰가 다시 볼 수 있게 PR 본문 체크리스트에 적는다.

### 다시 돌린 것

- `pnpm -C web exec vitest run packages/widget-ui apps/widget/components/pages/WidgetExamples.test.tsx apps/widget/lib`: 23 파일 452건 통과.
- `uv run pytest tests/widget_admin/test_address.py -q`: 통과.
- `pnpm -C web/packages/widget-ui exec tsc --noEmit`: 통과.
- 나머지 손으로 치는 명령은 이 커밋의 pre-commit 결과로 갈음한다. 위젯 e2e·`llm_widget`·`visual:widget`은 위 "확인한 것"의 값이고, 고친 것은 위젯 주소 검사 한 줄과 주석, 문제 글이며 e2e가 쓰는 주소는 모두 평범한 `https://` 주소라 다시 치지 않았다.

PR 직전 리뷰가 밀 주장으로 넘길 새 문장(code-review 6단계 1): `address.ts`의 "`new URL` 은 호스트의 `%41` 을 `a` 로 풀어 받지만 서버는 호스트에 `%` 가 있으면 받지 않는다", "파이썬 3.12 는 15.0, node 24 는 17.0 이다", 위 "남긴 것"의 "서버가 이미 2,000자로 막는 값이라", "서버가 답에 이 칸을 항상 싣고(계약의 `required`)".

## 커밋

커밋 `711a2aa2`(21개 파일, 723 추가, 87 삭제)를 만들었다. 단독으로 돈 pre-commit이 17분 18초 걸렸고 pytest 977.8초, web-verify 508.0초, run-hooks 104.5초를 포함해 모두 통과했다. 훅은 건너뛰지 않았다.

앞선 네 번은 이 PC에서 다른 세션의 pre-commit이 함께 돌아 부하가 높은 때(node와 python 프로세스 합계가 200이 넘었다) 실패했다. 실패한 시험은 시도마다 달랐고(`test_serve_server_lock`, `test_mutate`, `test_check_notes`, `test_rerun_runner`, `test_release`와 `web-verify`의 메모리 부족) 우리 변경과 닿지 않았다. 마지막 실패의 다섯 파일은 단독으로 돌리면 587개가 모두 통과했다(637.95초). 사용자 승인 아래 `커밋 실패 중재 처리` 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)이 PC에서 커밋을 한 번에 한 세션씩 순서대로 하게 했고, 이 세션은 네 번째 차례로 커밋했다. 결과는 그 세션에 보고했다.

## 인계

`인계: 커밋 뒤`. 컨텍스트가 문턱을 넘어 `handoff.md`대로 새 세션에 넘긴다. 이 세션은 곁 세션이 아니고(`get_session`에 `parentSessionId`가 없다) 범위가 "PR과 병합까지"라 커밋에서 끝나지 않는다. 새 세션은 이 일지를 이어 쓴다.

남은 일은 `uv run python tools/sibling_overlap.py`, PR 직전 리뷰(위 밀 주장 목록을 넘긴다), 푸시, PR 열기, 봇 회차, 병합이다. PR 본문 체크리스트에 적을 것은 셋이다. 하나는 끝난 기능의 명세와 티켓에 남은 "열아홉"과 미래형 문장을 기록으로 두고 고치지 않았다는 판단(위 "남긴 것")이다. 다른 하나는 위젯이 서버보다 엄격한 갈래(잘못된 퓨니코드 `xn--`, IPv4 꼴 호스트, 전각 `％`)와 유니코드 판 차이이다. 마지막은 pre-commit이 부하가 높을 때 시험을 흔들어 한 번에 한 세션씩 커밋했다는 관찰이다. 로컬 모델 시험(`tools/llm_local.py`)은 이 변경이 병합 조건의 범위(`docs/constitution/operations.md` LLM 테스트)에 드는지 새 세션이 그 문서로 확인한다.

지시문(새 세션에 보낸 전문):

```
다음 작업: .scratch/portal-admin/issues/12-widget-reads-example-style-and-stricter-url-check.md 위젯이 예시 질문의 모양을 답에서 읽고 주소 검사를 좁힌다. 구현은 커밋 711a2aa2로 끝났고 PR을 열고 병합한다
다음 단계: 구현
어디서: 새 세션. 나란히 여는 3 중 3. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/12-widget-reads-example-style-and-stricter-url-check.md
브랜치: feature/12-widget-reads-example-style-and-stricter-url-check
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-16-1638-widget-reads-example-style-and-stricter-url-check.md 끝의 "커밋"과 "인계"
이어받을 상태: 인계: 커밋 뒤. docs/journal/2026-12-16-1638-widget-reads-example-style-and-stricter-url-check.md. 커밋 711a2aa2까지 끝나 구현과 셀프 리뷰와 pre-commit은 다시 하지 않는다. 푸시 전에 sibling_overlap을 다시 치고, 이 일지가 이 세션의 덧붙임으로 바뀐 채 있으니 PR 전에 함께 커밋한다. PC에서 pre-commit이 겹치면 시험이 흔들려, 커밋은 다른 세션이 pre-commit을 돌리지 않을 때 한 번씩 한다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

제목을 `feature/12-widget-reads-example-style-and-stricter-url-check (인계함)`으로 바꿨고, 이 워크트리의 잠금을 풀었다. 이 세션이 띄운 백그라운드 작업은 모두 끝났다.

open-session을 부른다 2026-12-16T13:18:00Z

## PR 직전 리뷰 (이어받은 세션)

이어받은 세션이 `uv run python tools/sibling_overlap.py`를 쳤고 번호 겹침과 함께 고친 파일이 없다고 나왔다(명령 출력). 로컬 모델 시험은 건너뛴다. 이 변경의 파일(`git diff --name-only origin/dev...HEAD`)에 `docs/constitution/operations.md` LLM 테스트의 범위 경로(`adapters/`, `core/loop.py`, `channel/` 등)가 하나도 없다(두 목록을 읽어 맞댔다).

`coderabbit-review` 서브에이전트가 CLI 0.7.5로 돌았다. `Plan: Free`, `Seat: not assigned`였지만 리뷰는 끝까지 돌아 `review_completed`, findings 4건이었다(서브에이전트가 이 PC에서 한 번 돌려 본 관찰). Critical·Major는 없다. 밀 주장 넷은 서브에이전트가 코드를 읽고 직접 돌려 확인했다.

- "`new URL`은 호스트의 `%41`을 `a`로 풀고 서버는 호스트의 `%`를 받지 않는다": 맞다(node 24.19에서 `new URL('https://%41.com/').hostname`이 `a.com`, 서버 `url_problem`이 `NOT_URL`).
- "파이썬 3.12는 15.0, node 24는 17.0": 이 PC의 두 값은 맞다(`unicodedata.unidata_version` 15.0.0, `process.versions.unicode` 17.0). 일반론으로는 과해서 주석을 시험하는 판(node 24.19)으로 좁히고 브라우저는 다를 수 있다고 적었다.
- "서버가 이미 2,000자로 막는 값이라": 쓰기 길(`site_rules._address` → `url_problem`)에서만 맞다. 저장 계층에 길이 제약이 없고 읽기 길 `GET /widget-settings/{site}`는 다시 검사하지 않는다(코드를 읽었다). 위 "남긴 것"의 문장을 고쳤다.
- "서버가 답에 이 칸을 항상 싣고(계약의 `required`)": 맞다(`openapi.json`의 `required`, `response_model=WidgetSettings`).

CLI 지적 넷의 판정은 이렇다. 둘은 오탐이다(`exampleQuestionsStyle`이 렌더에 닿지 않는다는 지적은 `resolve.ts`가 읽어 `ConnectedWidget.tsx`가 넘기고, `EXAMPLE_STYLES`에 `pills`·`band`가 빠졌다는 지적은 `examples.ts`에 셋이 다 있다). 둘은 같은 문제(주소 거절 글이 받은 값을 `console.error`에 싣는다)라 Minor 하나로 합쳤다.

- 고친 것: `address.ts`의 유니코드 판 주석(위), 일지의 보류 이유 문장.
- 보류한 것: 거절 글에 주소 값을 싣는 일(`widgetSettings.ts`의 `address`). 값을 싣는 것도 사용자 정보 자리를 지우는 것도 이 변경 전부터 있던 동작이다(`origin/dev`의 같은 줄을 읽었다). 이번 변경은 거절 범위를 넓혔을 뿐이다. 로그는 방문자 브라우저 콘솔로만 가고 서버가 쓰기 때 거르므로 서버가 이상할 때만 닿는다. 다만 `//` 없이 `https:\\user:pw@host` 꼴이면 사용자 정보가 안 가려지고 길이 제한이 없다. 후속 후보: 거절 글에는 칸 이름과 까닭만 싣고 값을 싣지 않는다(`unreadable`이 값을 싣지 않는 방침과 같게).
- 보류한 것: 전각 `％`(`https://％41.com/`)는 서버가 받고 위젯이 거절한다. 위젯이 더 엄격한 쪽이라 안전하게 실패한다. 위 "서버가 받는 잘못된 퓨니코드와 IPv4 꼴 호스트"와 같은 갈래이고 서버 `address.py`의 `_FORBIDDEN_HOST_CHARS` 보강과 사례 표 추가가 함께 가는 후속 후보다.
