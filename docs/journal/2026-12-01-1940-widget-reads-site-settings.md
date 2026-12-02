# 2026-12-01 (19:40) widget-login-state 티켓 03 태그에 사이트 이름만 적으면 위젯이 위젯 설정을 받아 와 그린다

브랜치 `feature/03-widget-reads-site-settings`, 워크트리 `.claude/worktrees/widget-reads-site-settings`. 모델 Sonnet 5.5 / high. 기준은 `origin/dev` `c3df48f`(티켓 01이 PR 673으로 병합된 판)다. 이 일지는 구현과 검증을 마치고 셀프 리뷰 직전에 컨텍스트가 문턱을 넘어 인계하며 처음 쓴다. 새 세션이 이어 쓰고 커밋한다.

세션 제목(인계 전): `feature/03-widget-reads-site-settings`.

## 사용자 프롬프트

원문은 세션 기록(`C:\Users\User\.claude\projects\C--project-agent--claude-worktrees-widget-reads-site-settings\76fdb338-b70a-4503-97c4-822850eb3ce9.jsonl`)의 첫 메시지에 있다. 압축을 한 번 거쳐 이 일지에는 지시문의 칸만 옮긴다.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 인자: .scratch/widget-login-state/issues/03-widget-reads-site-settings.md
>
> 다음 작업: 태그에 사이트 이름(site)만 적으면 위젯이 운영자가 등록한 위젯 설정을 받아 와 그린다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2(02, 05와 나란히). 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 widget-reads-site-settings)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 브랜치: feature/03-widget-reads-site-settings
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-01-1630-widget-token-answer-shapes.md의 "다음"
> 확인할 선행 조건: 주 체크아웃 미갱신(루트는 dev). tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

이 일지가 쓰이기까지 다른 사용자 메시지는 없었다.

## 한 것

- 티켓을 `in-progress`로 바꾸고 구현했다. 새 모듈은 `lib/widgetSettings.ts`(답을 모형으로 옮긴다. 열아홉 칸), `lib/address.ts`(주소 검사 하나), `lib/resolve.ts`(`resolveWidget`: 속성, 위젯 설정, 기본값의 차례), `lib/receiving.ts`(`combineReceipts`: 두 받기를 받는 중, 다 받음, 받아 오지 못함, 올바르지 않음으로 합친다), `lib/received.ts`(받기 보관소 `ReceiveStore`와 `ReceiveStores`), `api/widget-settings/index.ts`(요청 함수), `hooks/queries/receiving/index.ts`(`useReceiving`)다.
- `lib/embed.ts`는 속성 `site`를 읽고(`.`과 `..`은 요청 없이 등록되지 않은 사이트로 다룬다), `agentGiven`을 따로 둔다. `lib/runtime.ts`의 시험 전용 길(`seedRuntimeValues`, `clearRuntimeValues`, `generation`)은 걷었다. 시험은 `testing/runtime.ts`가 사례마다 새 보관소를 주입한다. 값 파일 쪽 이름은 `WidgetRuntimeValues.test.tsx`(옛 `WidgetSettings.test.tsx`)와 `received`/`onRetryReceived`로 바꿨다.
- 테마와 밝기는 `ConnectedWidget`이 정해 `onAppearance({theme, mode})`로 알리고, 임베드가 자기 자리(문서 뿌리, 호스트 요소)에 단다. `WidgetElement.tsx`는 `site`나 `agent`가 바뀌면 위젯을 새로 띄운다.
- e2e: `web/packages/e2e-stack`에 `widget-admin.ts`(위젯 관리 서버와 DB를 띄우고 `insertSite`로 줄을 넣는다)를 더하고, 중계에 `/widget-settings/` 규칙과 시험을 더했다. 위젯 e2e는 사례 여섯(iframe 둘, 페이지 안 넷)을 더했다(CSP 사례, 다른 출처 페이지에서 답이 읽히는 사례, 등록되지 않은 이름, `site`만 준 위젯).
- 문서: `EMBED.md`(속성 표의 `site`, 앞서는 차례, `site`와 `agent`를 바꾸는 규칙, 위젯 설정을 받아 올 때의 화면 표, CSP 절의 `connect-src` 줄과 근거 문장, 지킬 것의 속성 여섯)와 `deploy/standalone/README.md` 12·13절(아직 들어오지 않았다는 말을 현재 동작으로)을 고쳤다. 3-4절의 `agent` 문장은 티켓 12의 몫이라 그대로다.
- 사진 비교: 스토리 이름을 `Receiving`, `ReceiveFailed`로 바꾸어 옛 정답 사진 넷(`receiving-settings`, `settings-failed`의 라이트·다크)을 지우고 새 이름의 넷을 `visual:widget:update`로 만들었다(눈으로 봤다). 다른 사진은 바뀌지 않았다. `web/tools/visual.ts`와 `visual.test.ts`에 새 워크스페이스 패키지(`@agent-os/widget-admin-client`)를 더했다.
- 티켓의 체크박스를 모두 채우고 `done`으로 바꿨으며 `uv run python tools/plan_table.py`를 돌렸다. 아직 커밋하지 않았고 스테이지도 일부뿐이다(사진 삭제만 스테이지됨).

## 결정과 고친 것

- 에이전트는 속성이 있으면(패턴 밖이어도) 속성만 쓰고 위젯 설정의 것은 보지 않는다. `agentDecided`가 거짓이면 받는 중의 틀만 그린다.
- 첫 전체 검증에서 `web/tools/visual.test.ts`가 새 워크스페이스 패키지 때문에 실패했다. 기대값과 `visual.ts`의 설명 주석을 고쳤다.
- `check-ticket`은 첫 `run_checks`에서 티켓 파일이 스테이지되지 않아 실패했다(`WidgetSettings.test.tsx` 이름 변경도 걸렸다). 모두 스테이지한 커밋의 pre-commit에서 다시 본다.
- 같은 파일을 고치는 워크트리가 있다(`token-reuse-until-expiry`가 `EMBED.md`, `ConnectedWidget.tsx`, `e2e/element.e2e.ts`, `testing/setup.ts`, `testing/widget.tsx`를, `agent-a6f8a3e38a870fe3f`가 `visual.test.ts`와 `package.json`을 만졌다. `sibling_overlap`의 출력). 나중에 병합하는 쪽이 글자 충돌을 푼다.

## 검증(셀프 리뷰 전)

아래 통과·실패와 수치는 이 세션이 그 명령을 돌려 출력에서 읽은 것이다(손으로 본 것). 정답 사진 둘은 이 세션이 이미지를 열어 눈으로 봤다. 단독 배포 e2e를 돌리지 않은 까닭은 변경한 파일의 목록을 `CLAUDE.md`의 검증 명령 절이 적은 범위와 맞대어 본 판단(코드를 읽은 것)이다.

- `uv run python tools/run_checks.py` 한 바퀴: pytest 통과(1025초), 타입·경계·훅·지침·`check-type-escapes` 통과, web은 `visual.test.ts` 하나만 실패했고 고쳐서 그 시험 6개가 통과했다(web verify 전체를 다시 치지는 않았다). `check-ticket` 실패는 위 설명대로다.
- ruff 두 명령 통과. 위젯 e2e 30개, 위젯 테스트 페이지 e2e 41개, 관리 화면 e2e 19개 통과.
- `-m llm_widget` 통과(토큰 합계 17,058: 입력 16,790, 출력 268. 트레이스 2개, 모델 호출 4건). `-m llm_portal` 통과(합계 6,997: 입력 6,925, 출력 72. 트레이스 1개, 모델 호출 2건).
- `pnpm -C web visual:widget`은 새 이름의 사진 둘이 없어 실패했고, 정답 사진을 만든 뒤 다시 돌리지는 않았다(새로 만든 사진은 눈으로 확인했다).
- 단독 배포 e2e는 `deploy/`의 배포 파일 묶음, 이미지 Dockerfile, `tools/release.py`, 서버 시작 인자, `e2e-stack`의 픽스처 플러그인을 건드리지 않아 돌리지 않았다(`deploy/standalone/README.md`는 안내 문서다). `tools/llm_local.py`는 병합 조건의 범위를 건드렸는지 `docs/constitution/operations.md` LLM 테스트로 확인하지 못했다. 새 세션이 그 범위를 보고 정한다.

## 이어받기(2026-12-02, 새 세션)

이 세션은 앞 세션이 남긴 변경을 이어 받았다. 인계는 하지 않았다. 앞 세션의 인계가 분류기에 막힌 기록이 아래 "인계"에 있고, 컨텍스트가 크지만 자동 압축이 이어 받기 때문이다. 워크트리에 들어가 `git status`와 `git log origin/dev..HEAD`를 보니 앞 세션의 변경이 커밋 없이 남아 있었고, 사용자에게 이어 쓸지 물었다.

> 사용자: 이어 쓴다 (Recommended)

선택지의 설명은 "남은 변경을 그대로 두고 origin/dev(티켓 02가 병합된 판)를 합친 뒤 셀프 리뷰, 커밋, 사진 비교, PR, 병합 순으로 잇는다. 같은 파일 일곱이 겹쳐 글자 충돌이 날 수 있고 그것은 내가 푼다"였다.

- 첫 커밋(`ca4ee8a87`)은 pre-commit의 `check-mutations`가 막았다. 변이 표의 원문 넷이 바뀐 코드와 맞지 않았다(`WidgetScreen.tsx`의 `disabled=` 줄 둘, 이름 고르기 줄 둘). 표를 고치고 변이 9·10·17(위젯 앱)과 22(대화)를 `tools/mutate.py`로 돌려 모두 기대대로 빨개지는 것을 본 뒤 커밋했다. 프로브 README의 "마지막 판정" 칸에 같은 내용을 옮겼다.
- `origin/dev`를 합쳤다(`afedddec9`). 글자 충돌은 둘이었다. `testing/setup.ts`는 dev의 `resetSignals`와 이 브랜치의 `resetStores`를 둘 다 부르게 합쳤고, `ConnectedWidget.tsx`는 이 브랜치의 받는 상태와 dev의 토큰 재사용을 함께 서게 합쳤다. 글자 충돌은 아니지만 dev의 `token_reuse_mutations.toml` 22번 원문(`embed.agent === null`)이 합친 코드와 맞지 않아 `resolved.agent === null`로 고치고 22를 다시 돌려 기대대로 빨개지는 것을 봤다.
- `sync-design-system 확인`: 화면 코드를 처음 고친 뒤 돌렸고 결과는 `clean`, 할 일은 `continue`였다.

## 셀프 리뷰(`/code-review`, 기준 `origin/dev`)

두 축을 서브에이전트로 돌렸다. 둘 다 타입 우회(`Any`·`as`·`!`·`@ts-ignore` 등)는 없다고 보고했다.

**명세 축.** 고친 것: (a1) 위젯 설정만 늦을 때 토큰을 묻지 않는다는 시험이 없었다, (a2) 페이지 안 방식의 시험이 부분적이었다(속성 우선순위, 에이전트 규칙, `..`, 404, 실패와 다시 시도가 빠졌다), (a3) "다시 시도"가 값 파일만, 또는 둘 다 실패한 때에도 맞게 다시 받는 시험이 없었다. 모두 시험을 더해 닫았다(아래 "고친 것"). 거절한 것: (b) 보관소가 문서 안에서 한 번만 받고 실패한 답을 `retry`가 지울 때까지 두는 것은 이 브랜치가 더한 동작이 아니라 dev에 이미 있는 `runtime.ts`의 동작이다(그 머리 주석이 적는다). 남긴 것: (c) 위젯 설정을 받는 동안 이름과 테마가 바뀌는 모양은 명세가 말하지 않는다. `site=""`는 `/widget-settings/` 로 요청이 나가는데 명세가 막는 것은 `.`과 `..`뿐이고 서버가 그 요청에 어떻게 답하는지는 재지 않았다.

**표준 축.** 문서화된 표준 위반은 없었다. 고친 것: `useReceipt`를 `lib/received.ts`에서 `hooks/queries/receiving/index.ts`로 옮겼다(`web-workspace.md`가 훅은 `hooks/queries`에 두라고 한다. 이제 이 파일 안에서만 쓰는 이름이라 내보내지 않는다). 머리 주석 셋(`WidgetElement.tsx`, `WidgetPage.tsx`, `resolve.ts`)이 위젯 설정을 받는 현재 동작과 어긋나 고쳤다. 남긴 것(판단 항목이라 커밋을 막지 않는다): `widgetSettings.ts`의 닫힘 함수 `text`·`choice`·`texts`·`flag`의 꼴이 비슷하다. `e2e-stack/src/widget-admin.ts`가 칸 이름 검사를 TS와 인라인 파이썬에서 두 번 한다. `received`라는 이름이 여러 층에 퍼져 있다. `ElementSetup.stores?`는 시험만 쓰는 인자다.

## 고친 것(시험 보강)

- `WidgetSiteSettings.test.tsx`: 시험 셋을 더했다. "위젯 설정만 늦어도 받기 전에는 부모 창에 토큰을 묻지 않고, 받은 뒤에 저장한 대화를 되살린다", '값 파일만 실패하면 "다시 시도"는 값 파일만 다시 받는다', '둘 다 실패하면 한 번 누른 "다시 시도"가 둘 다 다시 받는다'.
- `WidgetElement.test.tsx`: 시험 다섯을 더했다. 속성이 위젯 설정보다 앞서고 속성에 없는 항목은 위젯 설정이 서는 것, `agent` 속성이 있으면 위젯 설정의 틀린 에이전트를 보지 않고 없으면 올바르지 않은 것, `site=".."`가 요청 없이 올바르지 않게 서는 것, 404의 알림과 `console.error`와 "다시 시도" 없음, 실패 뒤 "다시 시도"가 위젯 설정만 다시 받는 것.
- 변이로 본 것: 새 토큰 시험에서 `ConnectedWidget.tsx`의 `|| resolved.agent === null`만 빼도 시험은 초록이었다(손으로 변이를 넣고 그 시험 하나만 돌렸다. 되돌렸다). 위젯 설정이 아직이면 받는 상태(`receiving.status`)가 `ready`가 아니라 `values`가 이미 `null`이기 때문이다. 곧 그 길은 두 막(받는 상태, 에이전트 없음)이 겹쳐 지키고 있어 하나를 빼서는 시험이 빨개지지 않는다. `useReceiving`의 `combineReceipts(values, site === null ? null : settings)`를 `combineReceipts(values, null)`로 바꾸면 빨개지지만, 위젯 설정을 아예 무시하는 변이라 첫 부분(처음 대화를 만드는 곳, `도착 예정입니다.`를 찾는 줄)에서 이미 실패해서 시험이 지키려는 뒷부분을 따로 가르지는 못했다. 그래서 "받기 전에 토큰을 묻지 않는다"가 이 시험 하나로 변이를 통해 확인되었다고는 적지 않는다. 표를 짓지는 않았다.

## 다시 돌린 명령(셀프 리뷰 뒤)

아래는 이 세션이 그 명령을 돌려 출력에서 읽은 것이다.

- `pnpm -C web/apps/widget exec tsc --noEmit`: 출력 없이 끝났다.
- `pnpm -C web exec vitest run --project widget --project widget-pages`: 13개 파일, 305개 시험 통과(종료 코드 0). 정정: `widget`이라는 프로젝트는 없다(2026-12-02에 `--project widget`만 주었을 때 `The filter matched no projects: widget`으로 멈췄다). 위 실행은 그 이름을 무시하고 `widget-pages`만 돌았다고 보는 것이 맞다. 위젯 화면·요소 시험은 `widget-pages`, `lib/*.test.ts`는 `node` 프로젝트다. 같은 날 `pnpm -C web exec vitest run --project node apps/widget`을 쳐 17개 파일, 387개 시험 통과를 봤다(CodeRabbit 반영 뒤). 전체는 커밋의 pre-commit `web-verify`가 돌린다.
- `tools/mutate.py --check`: `widget_app_mutations.toml` 34개, `conversation_mutations.toml` 25개, `token_reuse_mutations.toml` 23개 모두 원문이 한 번씩 있다.
- 나머지(`pytest`, `pyright`, `lint-imports`, `web verify`, `ruff`)는 커밋(`c69f777c1`)의 pre-commit 결과로 갈음한다. 첫 시도는 `web-verify`의 Prettier 서식 검사가 `WidgetSiteSettings.test.tsx`에서 막았고(출력의 `Code style issues found`), `prettier --write`로 고쳐 다시 커밋하니 통과했다. pre-commit이 건너뛴 것은 `ruff` 둘(`.py` 없음), 카나리아 명세, 헌법 판 검사(해당 파일 없음)뿐이다.
- `pnpm -C web visual:widget`: 46개 통과(1.5분). 앞 세션이 만든 새 이름의 정답 사진 둘(`pages-widgetscreen--receiving`, `--receive-failed`의 라이트·다크)이 정답과 같다고 나왔다.
- 위젯 e2e(`pnpm -C web/apps/widget exec playwright test`) 30개 통과(1.6분), 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`) 41개 통과(1.0분). 테스트 컨테이너(`compose.test.yaml`)는 이미 떠 있었다.
- `uv run --env-file ../../../.env pytest -m llm_widget`: 1개 통과(5분 5초). LLM 토큰 합계 17,050(입력 16,785, 출력 265), 트레이스 2개, 모델 호출 4건. `-m llm_portal`: 1개 통과(54초). 토큰 합계 6,997(입력 6,925, 출력 72), 트레이스 1개, 모델 호출 2건. 첫 `llm_widget` 실행은 워크트리에 `.env`가 없어 `--env-file .env`로 uv가 종료 코드 2로 멈췄고(출력의 `No environment file found`), 문서대로 `../../../.env`로 바꿔 다시 쳤다.
- `tools/llm_local.py`는 돌리지 않았다. `git diff --name-only origin/dev...HEAD`의 변경이 `web/`, 문서, 변이 표, 사진, `web/pnpm-lock.yaml`뿐이고 `docs/constitution/operations.md`가 적은 범위(`src/agent_os/adapters/`, `core/loop.py`·`model.py`·`run.py`, `channel/`, `main.py`, 로컬 모델 시험 자신, `langchain-openai`·`openai` 판)에 든 경로가 없다. 병합 뒤 `llm_local.py sweep`도 하지 않는다.

## PR 직전 리뷰(`coderabbit-review` 서브에이전트)

CodeRabbit CLI 0.7.5가 끝까지 돌았다(`review_completed`, 지적 7건, 기준 `origin/dev`). `Seat: not assigned`(Plan Free)였는데도 리뷰는 정상으로 끝났다. 아래 판정은 서브에이전트가 코드를 읽어 낸 것이고, 고친 한 건은 이 세션이 `lib/embed.ts`와 `lib/resolve.ts`로 다시 확인했다.

- **고친 것(Minor, 맞음).** `web/apps/widget/EMBED.md`의 `agent` 행이 "`site`가 있으면 위젯 설정의 에이전트를 쓴다"고만 적어, 속성 `agent`를 패턴 밖의 값으로 준 경우와 어긋났다. 코드는 속성을 준 때(`agentGiven`)에는 패턴 밖이어도 그 값만 보고 위젯 설정의 에이전트를 보지 않는다(`lib/embed.ts`의 `agentGiven: agentValue !== null`, `lib/resolve.ts`의 `embed.agentGiven` 갈래를 읽었다). 문서도 같은 문서 아래 문단과 맞게 "`agent`를 생략했을 때만 위젯 설정의 에이전트를 쓰고, 준 값이 패턴 밖이면 `site`가 있어도 같은 알림을 보이고 입력창을 막는다"로 고쳤다.
- **오탐(서브에이전트가 코드로 확인한 것).** (1) `site`가 a에서 b로 바뀔 때 a의 받은 것이 새는 문제: 열쇠가 `[base, site]`라 b는 시작 전에 받는 중이고 `connection`이 null이다. (2) 재연결 때 이전 설정이 보인다: 문서에 한 번만 받는 것이 명세이고 `lib/received.ts` 머리와 `EMBED.md`가 그렇게 적는다. (3) 제한 시간과 `AbortSignal` 지적: `#run`의 10초 타이머가 취소하고 두 받기 함수가 `try/catch`로 `UNAVAILABLE`을 돌려주며 `retry`는 `unavailable`일 때만 다시 받는다. (4) 자격 증명과 머리 지적: `createPublicClient`가 `credentials: "omit"`을 쓰고 머리를 더하지 않는다. (5) 거부한 주소 원문을 `console.error`에 싣는다는 Critical 지적은 응답이 토큰 없이 읽히는 공개 설정이고 원문을 싣는 것이 파일 머리가 적은 설계라 Nit으로 보았다.
- **남긴 것.** 사용자 정보 자리(`https://user:pw@host`)를 `address.ts`가 받는다. 티켓 03의 수용 기준과 `address.ts` 머리가 그 규칙과 2,000자 상한을 portal-admin이 같은 함수에 더한다고 적어(`.scratch/widget-login-state/issues/03-widget-reads-site-settings.md`, `web/apps/widget/lib/address.ts`) 받는 쪽에 이미 있다. Nit 둘: `.`·`..` 검사가 `hooks/queries/receiving` 한 곳에만 있어 `readSiteSettings`에도 두면 더 안전하다. `#run`의 `.then`에 `.catch`를 두면 방어가 된다(지금은 두 `Receive` 구현이 던지지 않아 닿지 않는다). 둘 다 이 PR이 고치지 않았다.
- **직접 겨눈 5곳**(서브에이전트가 코드를 읽어 확인했다): 경로 탈출은 생성 클라이언트가 `encodeURIComponent`를 써서 막혀 있고 `.`·`..`만 요청 없이 막는다. 위젯 설정의 값은 이 PR에서 화면에 쓰이지 않는다. 경쟁은 재시도가 `LOADING`으로 바꿔 한 번만 받는다. 받기 전이나 실패 때 토큰을 묻는 길은 닫혀 있다. `widget-admin.ts`는 값이 stdin의 JSON을 거쳐 바인드 파라미터로 간다.

## PR 봇 첫 회차(2026-12-02, PR 678)

`wait_ci`가 낸 결과는 모든 점검 통과였다(`CodeRabbit`, `claude-review`, `e2e`, `e2e-portal`, `e2e-standalone`, `e2e-widget`, `python`, `ticket`, `title`, `verify`, `visual`, `web` 성공, `llm` 건너뜀). 점검이 초록이어도 코멘트를 따로 읽었다.

- `claude-review`: 지적 없음. 참고로 `ReceiveStore.#run`의 `.then`에 `.catch`가 없는 것을 적었고 요구하지 않았다.
- CodeRabbit 인라인 코멘트 하나(Critical, `web/apps/widget/lib/widgetSettings.ts:114`): 거부한 주소의 원문을 `console.error`에 싣는데, `http://alice:비밀번호@shop.example/login` 같은 주소는 비밀번호까지 실린다는 지적. 앞의 PR 직전 리뷰에서는 Nit으로 보았다(응답이 토큰 없이 읽히는 공개 설정이라서). 다시 보니 로그에 비밀번호를 싣지 않는다는 헌법 원칙 V가 있고, 고치는 값이 싸서(주소 문제에서 `//사용자:암호@` 자리만 지운다) 고쳤다. 새 시험 "받지 못한 주소의 문제는 사용자 이름과 암호 자리를 지우고 싣는다"를 더했고, 고친 줄을 되돌려 그 시험이 빨개지는 것을 손으로 봤다(실패 출력의 `Received` 줄에 `alice:secret-pw@`가 있었다. 다시 고쳐 통과). 파일 머리 주석도 고쳤다.
- 정규식 `/\/\/[^/?#]*@/`는 첫 `//`와 그 뒤 첫 `/`·`?`·`#` 앞의 `@`까지를 지운다. `mailto:` 같은 `//`가 없는 주소는 그대로 싣는다(사용자 정보 자리가 없다). `address.ts`가 받아 주는 `https://user:pw@host`는 거부 대상이 아니라 이 문제로 나오지 않고, 그 규칙은 portal-admin이 더한다.

## PR 직전 리뷰에 밀 주장

셀프 리뷰를 반영하며 새로 쓴 사실 문장이다. 다음 층이 겨누게 둔다.

- `hooks/queries/receiving/index.ts`와 `lib/received.ts`: `useReceipt`는 이 파일 안에서만 쓰고 내보내지 않는다.
- `lib/resolve.ts` 머리: "위젯 설정의 항목 가운데 임베드 속성이 있는 것은 `agent`, `heading`, `intro`, `theme`, `mode` 다섯뿐이고 나머지 항목에는 임베드 속성을 더하지 않는다". 닫힌 주장이라 `lib/embed.ts`의 `EMBED_NAMES`와 맞대 본다.
- `WidgetElement.tsx` 머리: 번들의 기준 주소가 없으면 위젯 설정도 받지 않는다. 속성 `site`가 있으면 같은 출처의 위젯 설정도 받는다(`hooks/queries/receiving`).
- `WidgetPage.tsx` 머리: 질의 `site`가 있으면 그 사이트의 위젯 설정도 받고, 둘을 받기 전에는 토큰을 묻지 않는다.
- `EMBED.md`의 `agent` 행: "`agent`를 생략했을 때만 위젯 설정의 에이전트를 쓴다. 준 값이 패턴 밖이면 `site`가 있어도 같은 알림을 보이고 입력창을 막는다". `lib/embed.ts`와 `lib/resolve.ts`의 `agentGiven` 갈래와 맞대어 본다.

## 남은 단계

1. (끝) 커밋 `c69f777c1`.
2. (끝) 사진 비교, e2e 둘, `-m llm_widget`·`-m llm_portal`: 위 "다시 돌린 명령".
3. 이 일지를 커밋하고 푸시한다.
4. PR을 열고(본문 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`), `merge.md`를 Read로 열어 봇 회차와 병합을 따른다. 워크트리에서 병합하므로 "워크트리에서 병합할 때"를 따른다.
5. 이 일지의 `## 다음`과 retro는 그 뒤 새 세션이 한다.

## 인계

open-session을 부른다 2026-12-01T10:41:05Z (경계: 셀프 리뷰 직전. 제목은 `feature/03-widget-reads-site-settings (인계함)`으로 바꿨고 워크트리 잠금은 풀었다)

인계 못함 셀프 리뷰 직전: 분류기가 거부했다(Destructive or Unwanted Actions). open_session.ps1 호출이 자동 모드 분류기에 막혀 세션은 생기지 않았다. 제목은 `feature/03-widget-reads-site-settings`로 되돌렸고, 워크트리 잠금은 다시 잠그지 않았다. 이 세션이 셀프 리뷰부터 잇는다. 지시문 전문은 스크래치패드의 `open-03-directive.txt`에 있고 내용은 일지 앞의 "이어받을 상태" 줄과 같다.
