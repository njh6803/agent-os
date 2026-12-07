# 2026-12-03 (22:13) widget-login-state 티켓 10 예시 질문과 문의 링크

브랜치 `feature/10-example-questions-and-contact-link`, 워크트리 `.claude/worktrees/10-example-questions-and-contact-link`. 모델 Sonnet 5.5 / high. 기준은 `origin/dev` `8f24b93b1`(티켓 06이 PR 681로 병합된 판)다. 이 일지는 구현과 검증을 마치고 셀프 리뷰(`/code-review`)에 들어가기 직전에, 컨텍스트가 인계 문턱을 넘어 인계하며 쓴다. 커밋은 아직 없다. 새 세션이 이 파일을 이어 쓰고 커밋한다.

## 사용자 프롬프트

원문은 세션 기록(`C:\Users\User\.claude\projects\C--project-agent--claude-worktrees-10-example-questions-and-contact-link\073d113f-3ff0-49d2-8343-8e5bc6907bde.jsonl`)의 첫 메시지에 있다. 압축을 한 번 거쳐 이 일지에는 지시문의 칸만 옮긴다.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 인자: .scratch/widget-login-state/issues/10-example-questions-and-contact-link.md
>
> 다음 작업: 첫 화면에 예시 질문 단추가 서고, 입력창 아래 줄의 오른쪽 끝에 "문의하기"가 선다
> 다음 단계: 구현
> 브랜치: feature/10-example-questions-and-contact-link
> 이번 요청 범위: 구현·리뷰·커밋까지

이 일지가 쓰이기까지 다른 사용자 메시지는 없었다. PR은 이 요청 범위가 아니다(사용자가 나중에 연다).

둘째 세션이 커밋(`c5b5aefe3`)을 마친 뒤, 사용자가 범위를 넓혔다.

> 사용자: PR을 열어 병합까지

## 한 것

- **예시 질문 거르기.** `lib/examples.ts`의 `selectExamples(questions, requestChars)`. 앞의 넷만 보고(걸러진 자리를 뒤 질문으로 채우지 않는다), 빈 글·공백뿐인 글·`min(100, requestChars)`코드 포인트 초과는 그리지 않고 "위젯 설정 example_questions: …" 문제 글을 낸다(질문의 글은 싣지 않는다). 모양 상수 `EXAMPLE_STYLES = list/pills/band`, 기본 `list`.
- **화면 부품.** `molecules/ExampleQuestions.tsx`(묶음 `role="group"` 이름 "예시 질문", 단추 클래스는 모양마다), `molecules/ContactLink.tsx`(`target="_blank"`, `rel="noopener"`, 글 "문의하기"+`sr-only` "(새 탭에서 열림)", 밑줄 `hover:decoration-2`), `Welcome.tsx`에 `examples` 칸, `organisms/NoticeLine.tsx`를 다시 짰다(고지는 `role="group"` 이름 "고지"의 `flex-1 min-w-0` 묶음, 링크는 그 밖의 오른쪽 끝에 줄지 않고 선다. 고지가 없으면 `justify-end`로 링크만).
- **조립.** `WidgetScreen.tsx`: `composerDisabled`와 `sendBlocked`를 그대로 읽는 `canAsk`(새 상태 없음), `examplesShown = canAsk && 질문 있음 && 대화 비었음 && !restarted`, 눌린 질문은 `examples.onAsk`로 입력창을 거치지 않고 보내고 `askedCount`를 올려 Composer `refocus`로 포커스를 입력창에 돌린다. 입력창에 적던 글은 건드리지 않는다. 띠 모양은 입력창 바로 위, 나머지 둘은 `Welcome` 안. `ConnectedWidget.tsx`: `selectExamples`를 `useMemo`로 부르고 문제를 `console.error`로 남기며 `onAsk`는 `setDenial(null); send(q)`. `resolve.ts`·`widgetSettings.ts`: `exampleQuestions`, `exampleStyle`(늘 기본값), `contactUrl`, 그리고 `DEFAULT_NOTICE_FULL_STYLE`을 `widgetSettings.ts`에 두어 `"inline"` 기본값의 세 자리 중복(06의 판단 항목)을 하나로 모았다.
- **시험.** `lib/examples.test.ts` 11개, `components/pages/WidgetExamples.test.tsx` 17개(예시 질문 11, 문의 링크 6). 스토리 아홉 개를 `WidgetScreen.stories.tsx`에 더했다: `ExamplesList`, `ExamplesPillsWide`, `ExamplesBandDark`(기본 아닌 두 모양은 `examples.style`을 직접 준다), `ExamplesLongFour`(`sa-02`: 100자 질문 넷), `ExamplesAskByKeyboard`, `ExamplesHiddenInConversation`(띠 모양, 끝난 대화), `ExamplesHiddenWhenLocked`, `ContactLinkAlone`, `NoticeLineWithContact`(`sa-05`). 이 파일의 스토리 64개가 모두 통과했고 axe가 `scrollable-region-focusable`을 내지 않았다.
- **e2e.** `e2e/widget.e2e.ts`에 셋(예시 질문 흐름, 넷까지와 100자 초과 거르기와 기록에 글이 없음, 문의 링크의 위치·`rel`·`mailto:` 거부)을 더했다.
- **문서.** `EMBED.md`에 새 절 "예시 질문과 문의 링크"(7번)를 "고지" 뒤에 두고 목차 번호를 다시 매겼다. 티켓 01의 대조 목록에서 이 티켓 몫(새로 더할 절)을 "적었다"로 고쳤다.
- **변이 표.** `.scratch/widget-login-state/probes/example_contact_mutations.toml` 열셋(예시 거르기 5, 서고 사라지는 조건과 포커스 3, 문의 링크의 `rel`·`target`·화면에 넘기기 3, 스토리로 보는 링크 위치와 단추의 줄바꿈 2). 표지는 실패 출력을 본 뒤 골랐다.
- **티켓.** 10번 수용 기준을 모두 채우고 `**Status:** done`으로 바꿨고 `uv run python tools/plan_table.py`를 돌렸으나 `.scratch/plan.md`는 바뀌지 않았다(그 표는 기능 한 줄의 상태만 들고 기능은 아직 in-progress라서다. 셀프 리뷰 세션이 `git status`와 `plan.md`로 확인했다). 08·09·11·12가 아직 열려 있어 이 티켓은 기능의 마지막이 아니다(`**끝:**` 줄을 적지 않는다).

## 결정과 고친 것

- 문의 링크의 이름은 CSS 유무에 따라 공백이 끼거나 빠진다. 링크가 `inline-flex`라 글 사이의 공백이 배치에서 사라지고, 스토리의 실제 CSS에서는 `sr-only`가 절대 위치가 되어 둘 사이가 떨어진다. 그래서 `(새 탭에서 열림)`을 공백 없이 쓰고 시험은 `/^문의하기\s?\(새 탭에서 열림\)$/`로 본다(`ContactLink.tsx` 주석).
- 예시 질문 단추의 올림 클래스는 `hover:bg-hover`가 아니라 `hover:bg-bg-hover`다. 처음 쓴 `hover:bg-hover`를 스토리의 클래스 판정이 "규칙 없는 클래스"로 막았다(`web-design.md`의 "bg-hover"는 토큰 이름이고 유틸리티는 `bg-bg-hover`).
- 변이 6(대화가 비었는지 보지 않는 변이)은 처음 세로 목록 시험으로는 등가였다. 세로 목록은 대화가 있으면 `Welcome` 자체가 그려지지 않아서다. 이 규칙이 실제로 일하는 곳은 띠 모양이라 스토리 `ExamplesHiddenInConversation`을 띠 모양과 끝난 대화(보내기가 막히지 않은 상태)로 바꿔 잡았다.
- 스토리의 chai 단언은 실패 메시지가 비어 표지가 못 된다(06 일지와 같다). 위치와 줄바꿈은 jest-dom `toHaveStyle`(`justifyContent: flex-end`, `overflowWrap: anywhere`)을 앞에 두어 표지를 얻었다.
- 이 세션은 `ConnectedWidget`의 `useNoticeGate` 추출(06이 넘긴 이월 정리)을 하지 않았다. 이번 변경으로 `ConnectedWidget`이 조금 커졌으나 같은 줄을 고치는 정도가 아니라서 두었다. 보고에 적는다.

## 새로 잰 것

- **변이 표**: `uv run python tools/mutate.py .scratch/widget-login-state/probes/example_contact_mutations.toml`가 "변이 13 모두 기대대로"를 찍었다. `--check`는 "변이 13 모두 원문이 한 번씩 있다". 도는 동안 이 체크아웃의 파일을 고치지 않았다.

## 검증(이 세션이 그 명령을 돌려 출력에서 읽은 것)

- 위젯 `tsc --noEmit`: 통과.
- `pnpm -C web exec vitest run --project widget-pages …WidgetExamples.test.tsx`: 17개 통과. `--project node …examples.test.ts`: 11개 통과. `--project widget-storybook …WidgetScreen.stories.tsx`: 64개 통과.
- 위젯 e2e(`pnpm -C web/apps/widget exec playwright test`): 47개 통과(2.5분). 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`): 41개 통과(1.4분).
- `uv run --env-file ../../../.env pytest -m llm_widget -q`: 1개 통과, 375.13초. LLM 토큰 합계 17,045(입력 16,785, 출력 260), 트레이스 2개, 모델 호출 4건.
- `pnpm -C web visual:widget:update`(Docker): 89개 통과. 새 정답 사진 열일곱 장(`git status`로 센 값. 예시 질문 스토리와 문의 링크 스토리의 라이트·다크 쌍이고 `examples-band-dark`는 다크 한 장), 기존 사진은 바뀐 것이 없다. 눈으로 본 것: `examples-list-light`(세로 목록이 안내 아래에 선다), `examples-pills-wide-light`(알약이 가운데부터 감긴다), `examples-band-dark-dark`(입력창 위 띠, 위 테두리), `examples-long-four-light`(100자 질문이 단추 안에서 줄을 바꾸고 대화 자리가 잘려 스크롤된다), `notice-line-with-contact-light`(링크가 고지 묶음 오른쪽 끝에 서고 첫 줄과 기준선이 맞는다), `contact-link-alone-dark`(링크 하나가 오른쪽 끝에 선다).
- `sync-design-system` `확인`: 이 세션 앞쪽에서 돌려 깨끗했다("clean"). `web/packages/ui`는 고치지 않았다.

## 셀프 리뷰(`/code-review`, 새 세션이 2026-12-03에 돌렸다)

범위: base `8f24b93b1`(origin/dev와 같다), 커밋 0개, 수정 11개 파일, 미추적 소스 일곱 개와 새 사진 열일곱 장. 표준 축은 sonnet·high, 명세 축은 세션 모델이다. Critical은 없었다.

고친 것:
- **Major, `EMBED.md` 속성 앞섬 단락의 "나머지 항목(… 문의 링크, 예시 질문 …)은 아직 화면에 쓰지 않는다"가 거짓이 됐다.** 문의 링크와 예시 질문을 그 문장에서 빼고 새 절로 안내했다. 01 대조 목록에 이 문장을 넣어 07·08·09와 탭 제목을 그리는 티켓이 자기 항목을 빼 가게 했다(01의 목록에 이 문장 자체가 없어 놓쳤다).
- `EMBED.md`의 주소 검사 문장이 `.localhost`로 끝나는 호스트를 빠뜨렸다. `lib/address.ts`의 `isLocalHost`(`localhost` 또는 `.localhost` 끝)대로 고쳤다.
- `EMBED.md`가 "걸러진 항목마다"라고만 적었으나 코드는 넷 뒤의 질문에도 글 하나씩 남긴다. 글을 "그리지 않은 항목마다(넷 뒤의 질문도 포함한다)"로 맞췄고 `examples.ts` 머리 주석에도 적었다. 코드를 지우지 않은 까닭은 티켓 시험 항목의 "거른 항목마다 console.error"와 운영자가 다섯째 질문이 왜 안 서는지 기록에서 볼 수 있어서다.
- `EMBED.md`의 "키보드로도 스크롤할 수 있다"를 지웠다. 그 문장을 보는 시험이 없고, 스토리의 axe는 `scrollable-region-focusable`이 나지 않는 것만 본다.
- `EMBED.md`에 서버가 되돌려 보낸 예시 질문이 입력창의 적던 글을 대신한다는 예외를 적었다(`useConversation`의 `onReturn`이 `setDraft`다. 기존 규칙이라 고치지 않았다).
- `EMBED.md`의 "입력창이 막혀 있는 동안" 괄호가 닫힌 목록처럼 읽혀, 답이 오는 중이거나 멈춘 경우와 "등"을 더했다.
- e2e 문의 링크 위치 단언의 `?? 0` 대체값을 없앴다(자리를 못 재면 던지고, 비교는 `toBeGreaterThanOrEqual`로 해 실패 값이 보인다).
- 글자 수 셈 `codePoints`(`examples.ts`)를 `chars.ts`의 `charCount`로 합쳤다(`charNote`도 그것을 쓴다).
- `WidgetScreen.stories.tsx` 주석의 "lib 의 ContactLink 주석"을 실제 위치로 고쳤다.
- 이 일지 위의 plan.md 문장(위)을 고쳤다.
- **검증이 드러낸 것.** `lib/resolve.test.ts`의 두 시험이 `resolve`가 더한 세 칸(`exampleQuestions`, `exampleStyle`, `contactUrl`)을 기대값에 두지 않아 빨갰다(`pnpm -C web verify`의 vitest 출력에서 읽었다. 앞 세션은 이 파일을 돌리지 않았다). 기대값에 세 칸을 더하고, 두 번째 시험은 `example_questions`와 `contact_url`을 실제 값으로 주어 `resolve`가 그 값을 옮기는 것까지 본다. Prettier가 `WidgetExamples.test.tsx`와 `WidgetScreen.stories.tsx`의 서식을 지적해 `prettier --write`로 맞췄다.
- **변이 표 다섯 건의 원문을 새 코드에 맞췄다**(`mutate.py --staged`가 "원문이 0번 있다"로 알렸다). `conversation_mutations.toml`(UTF-16 단위 변이는 `chars.ts`의 `charCount`로, 멈춘 동안 입력창 변이는 `composerDisabled`의 들여쓰기로), `widget_app_mutations.toml`(설정이 잘못돼도 입력을 막지 않는 변이), `notice_mutations.toml`(고지 덮개 변이), `mode_mutations.toml`(`refocus={closedCount + askedCount}`를 `refocus={askedCount}`로 바꾸는 변이), 이 티켓의 표(`>= limit` 변이는 `charCount`로, UTF-16 변이는 `chars.ts`로 옮겼다). 손으로 돌려 본 결과: `mutate.py`로 `conversation_mutations.toml` 14·22번, `widget_app_mutations.toml` 17번, `notice_mutations.toml` 7번, `mode_mutations.toml` 18번이 모두 "기대 빨강, 결과 빨강"이었고("변이 2 모두 기대대로", "변이 1 모두 기대대로" 셋), 이 티켓의 표는 "변이 13 모두 기대대로", 그 뒤 `mutate.py --staged`가 "문제 0"이었다.

남긴 것과 까닭:
- 예시 질문이 `!restarted`로도 숨는 것(명세 축 지적 2). `Welcome`과 `WidgetScreen`의 `empty`가 이미 "대화가 비었다"를 `exchanges.length === 0 && !restarted`로 쓰므로 같은 정의다. 명세 "대화가 비어 있고"의 해석이고 범위 넘침이 아니다.
- 되돌아온 예시 질문이 적던 글을 덮는 것(지적 4)은 기존 `onReturn`의 규칙이라 이 티켓에서 바꾸지 않았다. 문서에만 적었다.
- 호버 밑줄 2px의 단언이 없는 것, 덮개 아래 링크가 덮이는 것을 직접 보는 시험이 없는 것: `WidgetFrame`의 `inert`와 `hover:decoration-2` 클래스가 코드에 있다(두 리뷰 서브에이전트가 코드를 읽어 보고했고 이 세션은 직접 열지 않았다). 사진과 스토리가 못 보는 마우스 올림이라 Minor로 남긴다.
- `BUTTON.pills`와 `BUTTON.band`의 같은 문자열, `ConnectedWidget`의 `setDenial(null); send(x)` 세 번, `exampleList` 이름, `refocus` 합산: 판단 항목(Nit)이라 남긴다. `WidgetScreen.tsx`가 커지는 것은 06이 넘긴 `useNoticeGate` 추출과 함께 별도 정리 후보다.
- 프로브 표의 표지 `"expected [] to deeply equal [ Array(1) ]"`가 약할 수 있다는 지적은 변이 13이 모두 기대대로 잡혔다고 위 "새로 잰 것"이 적었으므로(이 세션은 그 표를 다시 돌리지 않았고, 아래 `mutate.py --staged` 결과가 나오면 이어 적는다) 남긴다.

## 둘째 세션이 마친 것과 남은 것(2026-12-04, 셋째 세션에 인계한다)

마친 것: 위 "셀프 리뷰"까지와 커밋 `c5b5aefe3`(pre-commit 통과), 그 뒤 `origin/dev`(`#682`가 들어왔다)를 합친 커밋(pre-commit 통과, 충돌 없음)이다.

남은 것(사용자가 이 세션에 "PR을 열어 병합까지"라고 청했다. 이 일지 맨 위 "사용자 프롬프트"에 옮겼다):
1. PR 직전 리뷰. PR 서식의 체크리스트대로 `coderabbit-review` 서브에이전트를 돌린다(CLI가 돌지 못하면 `/security-review`와 `bug-perf-review`). 이 변경은 셀프 리뷰 두 축은 거쳤으나 PR 직전 리뷰는 아직 안 했다.
2. 푸시하고 PR을 연다. 제목은 `feat: 첫 화면에 예시 질문 단추가 서고 문의하기 링크가 선다 (widget-login-state 10)`(커밋 제목과 같다. 72자 안). 느낌표는 붙이지 않는다. 운영자가 올릴 때 손댈 것이 없다(위젯 설정 칸 `example_questions`와 `contact_url`은 03이 이미 받고, 안 쓰면 아무것도 서지 않는다). 기능 단락(`docs/release-notes/features/`)도 없다. 08·09·11·12가 열려 있어 이 티켓은 기능의 마지막이 아니다.
3. 봇 회차(`merge.md` 2)와 병합(`merge.md` "워크트리에서 병합할 때"). 병합은 사용자에게 묻지 않는다. 로컬 모델 시험(`llm_local`)은 이 변경이 `docs/constitution/operations.md`의 병합 조건 범위에 드는지 그 절로 가른다(위젯 화면 파일이라 들지 않을 것으로 어림했고, 열어 보지 않았다).
4. 병합 뒤 "주 체크아웃 미갱신" 한 줄을 보고에 남긴다(루트는 이 워크트리가 병합하는 동안 낡은 `8f24b93`이다).

PR 본문에 옮길 것(이 일지에서): `-m llm_widget`·위젯 e2e·위젯 테스트 페이지 e2e·`visual:widget:update`는 첫 세션이 코드를 짠 직후에 돌렸고(위 "검증"), 둘째 세션의 셀프 리뷰 고침(문서, `charCount` 합침, e2e 단언, `resolve.test.ts` 기대값)은 그 뒤다. 그 고침 뒤에는 `pnpm -C web verify`의 vitest 전체와 e2e 한 건만 다시 돌렸고 `-m llm_widget`과 사진 비교는 다시 돌리지 않았다. 고침이 위젯 화면의 그림이나 서버 경로를 건드리지 않았다는 판단은 코드 diff를 읽은 것이다.

## 셋째 세션: PR 직전 리뷰(2026-12-04)

- `coderabbit-review` 서브에이전트가 `coderabbit review --agent --committed --base origin/dev`를 돌렸다(CLI 0.7.5, `Plan: Free`, `Seat: not assigned`). 변경 파일 41개로 150개 한도에 걸리지 않았고 종료 코드 0, `review_completed`, 지적 0건이었다. 유효·보류·오탐 모두 0이라 고칠 것이 없다. 이 수치는 서브에이전트의 보고에서 옮겼고 이 세션이 CLI를 직접 돌리지는 않았다.
- 서브에이전트가 CLI 밖에서 소스를 읽은 소견: 문의 링크의 `rel="noopener"`와 주소 검사, 예시 질문을 텍스트로만 그리는 것(`dangerouslySetInnerHTML` 없음), 문제 글에 질문 본문이 실리지 않는 것, 코드 포인트 100자와 요청 글자 수 가운데 작은 쪽으로 거르는 것. 눈에 띄는 문제는 없었다(그 소견은 CLI 결과가 아니다).
- `llm_local`: 변경 경로에 `src/`, `pyproject.toml`, `uv.lock`, `tools/llm_local*`가 하나도 없어(`git diff --name-only origin/dev...HEAD`로 대조했다) 병합 조건의 범위 밖이다. 돌리지 않는다.

## 봇 첫 회차(PR 683, 헤드 `f9c7bd8d4`)

`wait_ci.py`의 끝 줄이 "모두 통과. CodeRabbit: Finished"였다(출력에서 읽었다). CodeRabbit은 "No actionable comments were generated"였고 claude-review는 코멘트 하나에 Minor 하나와 Nit 하나를 냈다(`gh pr view 683 --json comments`로 읽었다).

- **Minor 반영:** `WidgetScreen.tsx`의 `NO_EXAMPLES`가 `style: "list"` 리터럴을 써서, `lib/examples.ts`의 `DEFAULT_EXAMPLE_STYLE`과 어긋날 수 있었다. 그 상수를 쓰도록 고쳤다(`tsc --noEmit` 통과, `prettier --write`로 서식을 맞췄다. 값은 그대로 `"list"`다).
- **Nit 보류:** `ExampleQuestions.tsx`의 `BUTTON.pills`와 `BUTTON.band`가 같은 문자열이다. 셀프 리뷰가 이미 판단 항목(Nit)으로 짚어 남긴 것과 같은 지적이고(위 "남긴 것과 까닭"), 첫 회차의 Nit이라 고칠지 판단했으나 고치지 않았다. 동작이 같고 합치면 두 모양의 클래스가 한 상수에 묶인다. 뒤로 넘기는 일이 아니라 두는 것이라 일지 "다음"에는 적지 않는다.

## 회고

후보 다섯, 승인 둘, 기각 셋, 넘김 없음. 사건은 모두 셋째 세션에서 난 것이고, 만료할 항목은 `tools/queue_open_rows.py`가 "(없음)"으로 냈다.

- **승인, 회차로 센다: 문서만 바꾼 커밋의 pre-commit이 600초를 넘겼다.** 일지만 바꾼 커밋 `f9c7bd8d4`가 Bash의 600초 제한을 넘겨 백그라운드로 넘어갔다. 훅 출력에서 web-verify 750.7초, pytest 773.7초를 읽었다. 나란히 돈 다른 세션의 부하는 재지 않았다. `docs-only-commit-precommit-slow-again`에 33회차를 더했다(이미 열린 항목이고 처방이 같다).
- **승인, 회차로 센다: 백그라운드 커밋을 띄운 직후 인계 계기가 왔다.** 봇 첫 회차의 Minor를 반영한 커밋을 띄운 직후 `커밋 뒤` 계기(209,317 토큰)가 왔다. 이 세션의 지시문이 `인계: 커밋 뒤`로 시작해 `handoff.md` 1의 셋째 항목대로 넘기지 않았고 커밋이 끝난 뒤 확인했다. `handoff-trigger-before-background-commit-ends`에 27회차를 더했다.
- **기각: 워크트리 가드가 복합 명령을 거부했다.** `git add … && cat > … && git commit …`을 한 번에 쳤다가 "너무 복잡해 검증할 수 없다"며 거부당했다. 단일 명령으로 나눠 바로 풀었고, `CLAUDE.md` 환경 함정이 이 모양을 이미 적고 있다. 가드가 그 자리에서 막았다.
- **기각: 앞 세션이 바꾼 코드가 다른 시험과 변이 표를 깼다.** `lib/resolve.test.ts`의 기대값과 변이 표 원문 다섯 건이 어긋났던 일이다(위 셀프 리뷰 절). 앞의 것은 `pnpm -C web verify`의 vitest가, 뒤의 것은 `mutate.py --staged`가 잡았다. 자동 검사가 제 몫을 했다.
- **기각: 예시 모양의 기본값을 리터럴로 쓴 중복.** `NO_EXAMPLES`가 `"list"`를 직접 썼다는 claude-review의 Minor다. 심각도 정의(`CODING_STANDARDS.md` 6행)가 Minor에 "중복"을 이미 들고 있어 리뷰가 잡도록 둔 기준이다. 리뷰가 제 몫을 한 사건이라 회차로 세지 않는다.

## 다음

티켓 10(예시 질문과 문의하기 링크)은 PR 683으로 병합하면 끝난다. `widget-login-state`의 열린 티켓은 08(위젯에서 로그아웃), 09(만료 안내와 되살린 질문), 11(주소 방식 창), 12(위젯 테스트 페이지가 위젯 설정을 따른다)이고 모두 `ready-for-agent`다(`**Status:**` 줄을 읽었다). 08과 12는 워크트리와 세션이 이미 있고(`git worktree list`), 08은 이 PR과 같은 파일(`ConnectedWidget.tsx`, `WidgetScreen.tsx`, `resolve.ts`, `EMBED.md` 등)을 고치고 있어 나중에 병합하는 쪽에서 글자 충돌이 날 수 있다(`sibling_overlap.py`가 낸 목록이다). 기능의 마지막 티켓이 아니므로 `**끝:**` 줄과 기능 단락은 아직 쓰지 않는다. `ConnectedWidget`의 `useNoticeGate` 추출(06이 넘긴 정리)은 하지 않았고 별도 정리 후보로 남는다.

이 세션의 제목은 `feature/10-example-questions-and-contact-link`(인계하며 `<브랜치> (인계함)`으로 바꾼다).
open-session을 부른다 2026-12-03T13:14:42Z
open-session을 부른다 2026-12-03T19:53:45Z
