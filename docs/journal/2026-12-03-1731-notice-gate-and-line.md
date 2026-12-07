# 2026-12-03 (17:31) widget-login-state 티켓 06 고지 확인 덮개와 고지 줄

브랜치 `feature/06-notice-gate-and-line`, 워크트리 `.claude/worktrees/06-notice-gate-and-line`. 모델 Sonnet 5.5 / high. 기준은 `origin/dev` `fd92a7db1`(티켓 04가 PR 679로 병합된 판)다. 이 일지는 구현과 아래 검증을 마치고 셀프 리뷰에 들어가기 전에 쓴다. 나란히 도는 티켓은 07(로그인 상태 줄)이다.

## 사용자 프롬프트

원문은 세션 기록(`C:\Users\User\.claude\projects\C--project-agent--claude-worktrees-06-notice-gate-and-line\b01adf37-2585-47c8-bc04-31ce7c22ec9d.jsonl`)의 첫 메시지에 있다. 압축을 한 번 거쳐 이 일지에는 지시문의 칸만 옮긴다.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 인자: .scratch/widget-login-state/issues/06-notice-gate-and-line.md
>
> 다음 작업: 위젯이 고지 확인 덮개와 고지 줄을 그리고 까닭을 실어 묻는다
> 다음 단계: 구현
> 브랜치: feature/06-notice-gate-and-line
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-02-2240-overlay-menu-and-dark-mode-switch.md 의 "다음"
> 이번 요청 범위: PR과 병합까지

이 일지가 쓰이기까지 다른 사용자 메시지는 없었다.

## 한 것

- **고지의 글.** `lib/notice.ts`(`noticeParagraphs`: CRLF를 `\n`으로 맞추고 빈 줄로 가르며 빈 문단을 버린다. `noticeGateProblem(site, full)`: 전문이 없거나 공백뿐이면 `site`가 있을 때 "위젯 설정 notice_full", 없을 때 "속성 site"를 든 문제 글을 돌려준다), `lib/resolve.ts`에 `noticeSummary`·`noticeFull`·`noticeFullStyle`(기본 `inline`).
- **보관소의 관찰자.** `lib/keeper.ts`의 `createKeeper(channel, observe?)`. 통로가 답할 때마다(요청이 쓴 물음 포함) 그 답을 물은 차례대로 알린다. 까닭: `useTokenWatch`는 요청이 함께 쓴 답(`claimed`)을 넘기지 않아, 질문을 보내려고 물은 때 받은 `notice-required`를 화면이 알 길이 없었다. `lib/connection.ts`의 `connect(embedded, allowedOrigins, observe?)`가 넘긴다.
- **쓰지 못한 답의 기록.** `lib/answer.ts`의 `receiveTokenAnswer`는 `notice-required`에 기록을 남기지 않는다(위젯이 그리는 답이라).
- **화면 부품.** `molecules/TextButton`(글자 단추), `molecules/NoticeText`(문단을 글자 그대로. 놓이는 자리 `inline`·`fill`·`flow`), `organisms/NoticeLine`(고지 줄), `organisms/NoticeGate`(확인 덮개의 안쪽), `organisms/NoticeFull`(전문의 덮개와 카드).
- **덮개를 모달이 아니게 바꿨다.** 04의 일지 "다음"이 넘긴 과제다. `organisms/Overlay`에서 `aria-modal`과 Tab 가두기를 걷고, 열리면 안쪽 첫 조작 요소(스크롤하는 `tabindex=0` 칸 포함)로 포커스를 보낸다. 위쪽 띠는 덮지 않아 설정 메뉴는 덮개가 서도 쓸 수 있다(덮인 자리는 틀이 `inert`로 막는다). `TABBABLE` 선택자는 단추·링크·입력·`[tabindex]:not([tabindex="-1"])`로 맞췄다.
- **화면 조립.** `WidgetScreen`에 `overlay`(부르는 쪽이 준 덮개)와 `notice` 칸. 덮개 차례는 고지 확인, 부르는 쪽의 덮개, 전문의 덮개다. `ConnectedWidget`이 관찰자로 `notice-required`를 잡아 덮개를 세우고, "확인하고 질문하기"가 `connection.ask("notice-acknowledged")`를 부른다. 전문이 없거나 `site`가 없으면 `misconfigured`가 되어 알림과 `console.error`를 낸다.
- **시험.** `lib/notice.test.ts`, `lib/keeper.test.ts`(관찰자 셋), `lib/answer.test.ts`·`element/token.test.ts`·`WidgetToken.test.tsx`(기록 목록에서 `notice-required`를 뺐다), `lib/resolve.test.ts`, `WidgetNotice.test.tsx`(덮개 7, 고지 줄 8), `element/WidgetElement.test.tsx`, `organisms/Overlay.test.tsx`(비모달로 다시 썼다). 스토리 열여섯을 더했다(`NoticeLine*` 4, `NoticeInline*` 3, `NoticeFull*` 3, `NoticeGate*` 6. `git grep`이 아니라 `grep -c "^export const Notice"`로 센 값). 04의 `Covered`는 비모달로 고쳤고 `CoverCycleAndClose`는 `CoverAndClose`로 바꿨다.
- **e2e.** 시험 사이트(`e2e/site.ts`의 질의 `notice=1`, `e2e/element-site.ts`의 질의 `answer=notice`)가 까닭 `notice-acknowledged`를 받기 전에는 `notice-required`를, 받은 뒤에는 토큰을 준다. 위젯 e2e에 iframe 방식의 덮개 사례, 고지 줄의 펼침·접힘, 덮개·카드 모양 사례, 페이지 안 방식의 덮개 사례 하나를 더했다.
- **문서.** `EMBED.md`에 "고지"(위젯 설정의 항목 셋, 고지 줄, 전문을 보이는 법)와 그 아래 "고지 확인"(덮개, 까닭을 싣는 때, 사이트가 그 물음에서 확인을 기록한다는 것, 전문이 없을 때)을 더했고, 토큰 답의 표와 `reason` 문장 둘과 공개 표면 목록을 고쳤다. 목차에 "고지"를 더하며 04가 빠뜨린 "밝기 스위치"도 넣었다. 01의 대조 목록에서 이 티켓에 걸린 넷(목차, `tokenProvider` 줄, 토큰 답의 꼴, 공개 표면 목록)을 고쳤다.
- **사진 비교.** 새 정답 서른세 장(`git status`로 센 값. 고지 스토리 열여섯 가운데 `notice-gate-wide-dark`는 다크 한 장이라 서른한 장, `cover-and-close` 둘)을 더했고 옛 `cover-cycle-and-close` 둘을 지웠다. 기존 정답 사진은 바뀐 것이 없다(`git status`에 수정 표시가 없다). 눈으로 본 것: `notice-gate-open`(mk-02 자리, 라이트), `notice-gate-wide-dark`, `notice-full-overlay`(라이트), `notice-inline-open`(라이트), `notice-inline-open-long`(다크), `notice-full-card`(다크). 첫 판에서 전문 칸의 포커스 링이 글자와 겹쳐 칸에 안쪽 여백(`p-1`)을 주고 정답을 다시 만들었다.

## 결정과 고친 것

- 덮개를 비모달로 정했다. 위쪽 띠를 덮으면 고지 확인 중에도 다크 모드를 못 바꾸고, 덮지 않으면서 `aria-modal`을 두면 보조기기와 마우스가 어긋난다. 그래서 `aria-modal`을 걷고 덮인 자리만 `inert`로 막는다. 변이 표 `mode_mutations.toml`의 Tab 순환 변이 셋을 걷고 "모달이라고 알리면"·"스크롤 칸 첫 포커스" 변이를 더했다(열아홉).
- 고지 확인을 알아채는 길은 관찰자 하나로 정했다. 요청 경로가 받은 `notice-required`를 `useTokenWatch`가 넘기지 않기 때문이다.
- `noticeGateProblem`과 `e2e/site.ts`의 `page`가 불리언 매개변수 규칙(ESLint)에 걸려 값 `site`와 옵션 객체로 바꿨다.
- 스토리의 chai 단언(`toBeLessThanOrEqual`)은 실패 메시지가 출력에 남지 않아 변이의 표지가 못 된다. 높이 상한을 jest-dom의 `toHaveStyle({ maxHeight: "200px" })`로 먼저 단언해 표지(`- maxHeight: 200px;`)를 얻었다.
- 변이 표 첫 판의 9번은 `fullOpen`의 `gate === null` 조건이 덮개 모양에서는 덮개 차례가 이미 막아 지워도 초록이었다(등가 변이). 실제로 효과가 나는 곳(줄 안 펼침의 `aria-expanded`)을 보는 스토리 `NoticeGateBeatsFull`을 더해 잡았다.
- 열린 문제(받아들였다): 질문을 보내려고 물은 때 `notice-required`를 받으면 덮개가 서고 그 질문의 자리에 "로그인 정보를 받지 못했습니다." 알림도 남는다. 대화 상태의 `no-token` 길을 고치지 않았다(`EMBED.md`에 적었다). 저장한 대화를 되돌리는 중에 받으면 `restore === "unauthorized"`로 남았으나, PR 리뷰 1회차에서 고지를 확인하면 되돌리기를 다시 열게 고쳤다(아래 "PR 리뷰 1회차"). 결정·재접속 경로의 `notice-required`는 기존 `no-token` 처리 그대로다.

## 새로 잰 것(근거의 종류와 함께)

- **변이 표** `.scratch/widget-login-state/probes/notice_mutations.toml`: 열여섯 모두 기대대로 빨개졌다(`tools/mutate.py`가 "변이 16 모두 기대대로"를 찍었다). 표지는 `expect_output`을 임시 값으로 두고 돌려 실패 출력을 본 뒤 골랐다. `mode_mutations.toml`은 열아홉 모두 기대대로였다. 두 표 모두 `--check`가 "모두 원문이 한 번씩 있다"를 냈다. 변이 도구가 도는 동안 이 체크아웃의 파일을 고치지 않았고, 끝난 뒤 `git status`가 변이를 남기지 않았다.
- **e2e 첫 판.** 위젯 e2e 새 사례 넷 가운데 둘이 실패했다. 하나는 뜰 때 까닭 없는 물음이 두 번 나가 `data-reasons`가 `-,-`였다(물음의 수는 위젯 내부 사정이라 정규식으로 단언하게 고쳤다). 하나는 카드가 `대화` 영역 밖에 서서 찾는 자리를 넓혔다.

## 검증(아래는 이 세션이 그 명령을 돌려 출력에서 읽은 것)

- `uv run ruff check .`과 `uv run ruff format --check .`: 통과(2767개 이미 형식에 맞음).
- `uv run python tools/run_checks.py`: 첫 판에서 `lint-imports`·`zizmor`·`check-instructions`·`check-type-escapes`·`pyright`·`pyright-linux`·`run-hooks`·`pytest`(580.9초)가 `Passed`였다. `check-notes`도 통과했다. `check-ticket`은 아직 스테이지하지 않아 실패했고(삭제한 사진과 티켓), `web-verify`는 불리언 매개변수 린트 둘로 실패했다. 린트를 고치고 `pnpm -C web verify`를 따로 다시 돌려 통과했다. 커밋의 pre-commit이 `check-ticket`을 다시 본다.
- 위젯 e2e(`pnpm -C web/apps/widget exec playwright test`): 36개 통과(2.0분). 셀프 리뷰 반영(카드 포커스) 뒤 다시 돌려 36개 통과(1.2분). 위젯 테스트 페이지 e2e(`pnpm -C web/apps/portal exec playwright test`): 41개 통과(48.4초, 셀프 리뷰 반영 전. 카드 포커스는 위젯 요소 안의 일이라 다시 돌리지 않았다).
- `pnpm -C web visual:widget`: 정답을 다시 만든 뒤 통과. 셀프 리뷰 반영 뒤 `notice-full-card` 하나가 빨개져(20,374픽셀) 정답을 다시 만들었다.
- `sync-design-system` `확인`: 구현 세션은 돌리지 않았고, PR 세션이 dev를 합친 뒤 돌렸다. 경로 확인과 판정이 모두 깨끗해("clean") 웹에서 고친 것이 없었다. `web/packages/ui`는 이 티켓이 고치지 않았다.

## 셀프 리뷰

범위: base `fd92a7db1`(`origin/dev`와의 merge-base), 바뀐 파일 25개, 커밋 0개, 미추적 파일 약 60개(사진 서른세 장 포함). 표준 축(sonnet·high)과 명세 축을 병렬로 돌렸다.

**고친 것(Major 셋과 Minor 일곱).**

- **변이 표 원문 어긋남(표준 축 Major, 명세 축 Major).** `noticeGateProblem(embed.site !== null, …)`을 값 `site`로 바꾼 뒤 표를 맞추지 않아, "전문이 없는데 덮개를 세워도 빨갛다" 변이가 적용되지 않았다. `mutate.py --check`가 "원문이 0번 있다"를 냈다. 표를 고쳤고, 이어 아래 문단 정규식을 바꾸며 한 변이의 원문이 또 어긋나 그것도 맞췄다. 그 뒤 `--check`가 "변이 16 모두 원문이 한 번씩 있다"를 냈고 표 전체 실행이 "변이 16 모두 기대대로"였다. 앞서 이 일지에 적은 "`--check`가 모두 원문이 한 번씩 있다"는 그 시점에 맞았으나 불리언 린트를 고친 뒤 다시 보지 않아 틀어졌다(고친 뒤 표를 다시 부르지 않은 것이 원인이다).
- **`EMBED.md` `tokenProvider` 줄의 옛 말(표준 축 Major, 명세 축 Major).** "늘 빈 객체(`{}`)를 준다"를 "보통 빈 객체이고 고지 확인 단추 뒤의 물음에만 `{ reason: "notice-acknowledged" }`"로 고쳤고, `notice-required`는 콘솔 기록을 남기지 않는다는 말과 "뜰 때나 돌아온 신호의 물음이 `notice-required`를 받으면 덮개가 선다"는 말을 더했다. 01 티켓의 대조 목록이 이 줄을 고쳤다고 적었으나 이 줄만 빠져 있었다.
- **옛 말이 남은 주석과 시험 이름(표준 축 Minor).** `drivers.ts`와 `WidgetToken.test.tsx` 머리의 "상태 답 넷"을 "상태 답 셋"과 `notice-required`의 덮개 설명으로 고쳤고, 시험 이름 "이 판의 위젯은 어느 물음에도 까닭을 싣지 않는다"를 "고지 확인 단추 뒤가 아닌 물음에는 까닭을 싣지 않는다"로 고쳤다.
- **`noticeParagraphs`의 경계(표준 축 Minor, 명세 축 Nit).** 공백만 든 줄이 홀수 개 이어지면(`"a\n \n \nb"`) 다음 문단 앞에 공백 줄이 남았다. 정규식을 `/\n(?:[ \t]*\n)+/`로 바꾸고 앞뒤 공백 줄 제거를 맞춘 뒤 시험 둘을 더했다(`lib/notice.test.ts` 12개 통과).
- **카드로 보이기에 포커스 처리가 없었다(명세 축 Minor).** 카드가 대화 끝에 서므로 대화가 길면 눌러도 화면 밖이고, 닫기를 누르면 포커스가 몸통으로 빠졌다. 카드가 서면 포커스를 받고(`tabIndex={-1}`, 포커스가 스크롤을 따라온다), 닫히면 포커스가 입력창으로 가게 했다. 시험 둘을 더했고(`WidgetNotice.test.tsx` 카드 사례), 사진 비교의 `notice-full-card` 정답이 바뀌었다. 옛 정답은 "닫기" 단추가 잘려 있었고 새 정답은 카드가 화면 안에 들어와 단추까지 보인다(받은 사진을 눈으로 봤다).
- **명세의 옛 결정(명세 축 Minor).** `spec.md` "화면의 뼈대와 덮개"의 "포커스는 덮개 안에서 돈다"를 비모달 결정에 맞게 고쳤고, 06 티켓에 그 결정과 카드 포커스를 수용 기준 한 줄로 적었다. 04 티켓의 "모달 대화상자 패턴" 줄은 그때의 기록이라 두었다.

**남긴 것과 이유(PR 본문 "남긴 것"에 싣는다).**

- 고지 확인 중 `signed-out`·`expired`·`denied`·읽지 못한 답이 와도 덮개가 걷히고 입력창이 열린다(마지막 답이 `notice-required`가 아니면 걷는다). 티켓은 "답이 토큰이면 닫는다"만 정했다. 알림은 없다(명세 축 Minor, 받아들인다. 이 답들의 화면은 07·09의 몫이다).
- 사용자가 연 "고지 전문" 덮개도 Esc로 닫히지 않는다. 주석은 고지 확인만 이유로 든다(명세 축 Minor, 받아들인다. 04의 덮개가 Esc를 다루지 않는 결정을 그대로 따른다).
- 전문을 보이는 법의 기본값 `"inline"`이 `widgetSettings.ts`, `resolve.ts`, `WidgetScreen.tsx` 세 곳에 있다(표준 축 Duplicated Code, 판단 항목). `TextButton`의 `expanded`·`controls`·`popup` 칸이 모드 하나로 묶일 수 있다(Primitive Obsession). `style`이라는 이름이 React의 `style`과 헷갈린다(Mysterious Name). `NoticeText`의 포커스 링 `-outline-offset-2`와 인라인 `maxHeight`는 `web-design.md`의 "모두 `outline-offset-2`"와 공통 크기 단계 밖이다(주석이 까닭을 적었다). 모두 판단 항목이라 이 PR에서는 두고, 위젯 고지 줄을 다시 건드릴 때 정리한다.
- 대기열 항목 `story-chai-assertion-no-marker`의 머리가 "chai 단언은 실패 메시지를 출력에 남기지 않는다"고 적었다. 표준 축은 chai 단언도 보통 "expected N to be…"를 찍으니 "표지로 못 쓴다"가 더 정확할 수 있다고 짚었다. 이 세션에서 본 것은 스토리의 `toBeLessThanOrEqual` 하나의 실패 출력이고 chai 전체의 성질을 잰 것이 아니다. 항목 머리를 그 범위로 좁혔다.

다시 돌린 것: `uv run ruff check .`과 `uv run ruff format --check .` 통과(2770개). `uv run python tools/run_checks.py` 전부 `Passed`(`pytest` 579.0초, `web-verify` 627.4초, `check-ticket`은 스테이지한 뒤 통과). `mutate.py` 두 표는 위대로 기대대로. 사진 비교는 `notice-full-card` 정답을 다시 만든 뒤 다른 사진이 바뀐 것은 없었다(`git status`로 봤다).

## PR 직전 CodeRabbit CLI

`coderabbit-review` 서브에이전트가 CLI 0.7.5로 돌렸다(`Seat: not assigned`, `Plan: Free`였고 좌석 거절 없이 `review_completed`로 끝났다. 변경 파일 74개라 150개 한도에 걸리지 않아 좁히지 않았다). 지적 3건, 유효 1(Major)·오탐 2였고 즉시 고칠 것은 없었다. 아래 판정의 근거는 서브에이전트가 코드를 읽고 내린 것이고 이 세션이 호출부를 다시 읽은 것은 아니다. 유효 1건이 `EMBED.md`에 이미 적혀 있다는 것만 이 세션이 `grep`으로 봤다(156번 줄).

- **유효(처음에는 보류, PR 리뷰 1회차에서 고쳤다): 저장한 대화가 있는 채로 뜰 때 첫 물음이 `notice-required`를 받으면 고지를 확인한 뒤에도 화면이 풀리지 않는다.** `restore`가 `unauthorized`로 끝나 다시 돌지 않기 때문이다. 이 PR을 열 때는 "열린 문제"로 받아들였으나 같은 지적을 PR의 CodeRabbit도 Major로 냈고, 고칠 길이 작아(`useConversation`에 `resumeRestore`를 더한다) 이번 PR에서 고쳤다.
- **오탐: `keeper.ts`의 `observe?.(answer)`가 던지면 `tail`이 거부 상태가 된다.** 관찰자는 `connect`의 호출부 하나이고 React `setState`뿐이라 던지지 않는다.
- **오탐: 설정이 오기 전에 요청이나 고지 확인을 우회한다.** `ConnectedWidget`이 값 파일과 위젯 설정을 둘 다 받은 뒤에만 `connection`을 지어 그 전에는 토큰을 묻지 않고 입력창도 막혀 있다.

## LLM 테스트

- `uv run --env-file ../../../.env pytest -m llm_widget -q`: 1개 통과, 159.20초. 출력의 합계는 LLM 토큰 17,050(입력 16,785, 출력 265), 트레이스 2개, 모델 호출 4건이다.
- `-m llm_portal`은 돌리지 않았다. 위젯 테스트 페이지의 앱 코드와 서버의 최종 사용자 경로를 건드리지 않았다(위젯 앱과 e2e 시험 사이트, 문서, 변이 표뿐). 로컬 모델 시험(`tools/llm_local.py`)도 병합 조건의 범위(서버·플러그인)에 닿지 않아 돌리지 않았다.

## 회고

후보 여덟을 냈다. 승인 둘(모두 대기열), 기각 여섯, 넘김 없음.

- **승인: 스토리의 chai 단언 `toBeLessThanOrEqual`은 실패 출력에 표지로 쓸 문구가 없다**(대기열 `story-chai-assertion-no-marker`, 1회차. chai 전체의 성질을 잰 것은 아니다). 사건: 높이 상한 변이의 실패 출력에 표지로 쓸 문구가 없어 jest-dom `toHaveStyle`을 앞에 더해서야 표지를 얻었다. 층: 이 사실은 검사로 잡을 수 없고(어떤 단언이 메시지를 남기는지는 돌려 봐야 안다) `probes.md` 지침이 맞다. 되돌림: 한 문장이라 PR 하나로 되돌린다. 더하는 것이라 5회차에 반영한다. 0290이 정한 절차(실패 출력을 먼저 본다)를 따랐고 어긋나지 않아 0290·0579의 회차로 세지 않았다. 0465(긴 기대 글 잘림)와 원인이 다르다.
- **승인: `EMBED.md` 목차가 본문 `##` 제목을 뒤따르지 못한다**(대기열 `embed-toc-lags-headings`, 1회차). 사건: 04가 "밝기 스위치" 절을 더하며 목차에 넣지 않은 것이 이 티켓에서 손으로 읽다가 드러났다. 층: 제목과 목차의 일치는 시험 하나로 판정할 수 있어 검사로 승인한다. 더하는 검사라 5회차에 반영한다.
- **승인(회차로 센다): 코드를 고친 뒤 고친 파일을 가리키는 다른 변이 표를 보지 않았다**(대기열 `mutation-table-checked-late`의 4회차. 티켓 07이 먼저 병합되며 3회차를 가져가 이 세션의 회차는 4로 이었다). 사건: 이 세션이 지은 변이 표 둘만 `--check`로 맞추고 커밋을 쳤다. 전체 검증(`run_checks.py`)이 모두 초록이었고, 약 10분 걸린 pre-commit의 `check-mutations`가 그 끝에서 다른 표 셋(`conversation_mutations.toml`, `widget_app_mutations.toml`, `token_answer_mutations.toml`)의 원문 넷이 이 커밋에 깨졌다고 막았다. 처방은 항목의 것이고(코드를 고친 뒤 `mutate.py --staged`를 먼저 돌려 고친 파일을 가리키는 다른 표까지 본다) 지침 한 줄을 더하는 것이라 5회차에 반영한다. 고친 뒤 `--staged`가 "문제 0"을 냈고 고친 변이 넷을 돌려 모두 기대대로였다.
- **일지에만 적는다(받아들여 닫은 종류의 새 사례): 부하에서만 빨간 시간 시험.** 첫 커밋 시도의 pre-commit에서 `tests/tools/test_rerun_runner.py::test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`가 `assert 1 == 2`로 빨갰다(두 회차가 겹쳐 돌았는지를 가르는 단언이다). 그 시험을 건드리지 않은 커밋이고, 직전 `run_checks.py`는 같은 시험이 통과했으며(pytest 579.0초), 빨간 판은 다른 세션과 겹쳐 pytest가 877.5초 걸렸다. 혼자 다시 돌리면 2개 통과(89.8초). 대기열 0306(11회차, 이 종류를 받아들이고 닫았다)에 잇지 않는다.
- **기각: 불리언 매개변수 린트 둘**(`noticeGateProblem`, `e2e/site.ts`의 `page`). ESLint가 그 자리에서 막았고 값과 옵션 객체로 고쳤다.
- **기각: 변이 표의 임시 표지(`TODO`) 거부, 등가 변이(9번)가 초록**. `mutate.py --check`와 표 실행이 알렸고, 표지는 실패 출력을 본 뒤 정하는 절차대로 했다. 등가 변이는 스토리 `NoticeGateBeatsFull`을 더해 잡았다. 검사가 제 몫을 했다.
- **기각: 영어 문장에 걸린 한국어 훅 경고, 같은 내용을 되풀이한 편집(변화 없음) 거부.** 훅과 도구가 그 자리에서 막았고 손상이 없다.
- **기각: `check-ticket`이 스테이지 전에 실패.** 삭제한 사진과 티켓이 아직 스테이지되지 않은 때의 예상된 실패이고 커밋의 pre-commit이 다시 본다.

만료: `tools/queue_open_rows.py`의 "만료할 항목"은 없음이었다(`--ref origin/dev`로는 돌리지 않았다. 이 출력이 비었기 때문이다).

## 커밋과 PR

- 구현 커밋 `07bc38513`, 일지 커밋 `a347a5491`. 푸시 뒤 PR [#681](https://github.com/njh6803/agent-os/pull/681)을 dev로 열었다(본문에 "남긴 것"과 사진 변경 안내를 실었다). 첫 `@coderabbitai review`는 한도에 걸려 "Review rate limited"(NEUTRAL)로 끝났고, claude-review는 통과했다.
- 그 사이 티켓 07이 먼저 PR #680으로 병합되어 `wait_ci`가 "충돌"로 끝났다. `origin/dev`를 이 브랜치에 합쳐(병합 커밋) 열다섯 파일의 충돌을 풀었다. 풀이의 원칙은 둘의 뜻을 모두 살리는 합집합이다. 겹친 곳은 이렇다.
  - `keeper.ts`: 두 관찰자 설계를 하나로 합쳤다. `Observer` 타입을 내보내고, `start()`에서 답을 보관한 뒤 관찰자를 한 번만 부른다.
  - `ConnectedWidget.tsx`: 07의 `last`/`denial` 관찰자를 그대로 쓰고, 06의 `noticeRequired` 상태는 없앴다. 마지막 답이 `notice-required`인지에서 곧바로 구한다.
  - `WidgetScreen.tsx`와 스토리, `resolve.ts`, `EMBED.md`: 양쪽 필드와 절을 모두 두고 목차와 표를 다시 매겼다.
- 합친 뒤 `mutate.py --staged`가 변이 표 둘의 원문 넷이 깨졌다고 알렸다. 입력창 `disabled` 줄이 합쳐지며 줄 들여쓰기와 조건 순서가 바뀌었고, `noticeRequired`의 코드가 사라졌기 때문이다. 표를 고친 뒤 `--staged`가 "문제 0"을 냈고, 고친 변이 넷(고지 표 6·7번, 대화 표 22번, 위젯 앱 표 17번)이 모두 기대대로 빨개졌다.

## PR 리뷰 1회차

헤드 `621e47c`의 봇 결과: CI 전부 초록(`llm`만 건너뜀). CodeRabbit이 `ConnectedWidget.tsx`에 Major 둘을 냈고, `claude-review`는 앞 커밋(`a347a54`)에서 Minor 넷과 Nit 둘을 냈다. 판정과 처리는 아래와 같다. 근거는 코드를 읽은 것이고, 고친 둘은 시험과 변이로 빨강을 봤다.

- **고침(Major, CodeRabbit): 고지 확인 답이 대화의 주체 비교를 거치지 않았다.** 로그인 단추 뒤의 물음은 답을 `receive`로 넘기는데 고지 확인의 답만 `observe`로 갔다. 확인하는 사이에 다른 주체의 토큰이 오면 앞 사람의 대화와 입력창의 글이 남았다. `onAcknowledge`가 답을 `receive`에 알리게 했다(훅 호출보다 먼저 만들던 `gate`를 `useConversation` 호출 뒤로 옮기고, 렌더마다 바뀌는 처리기는 ref로 든다). 시험 "확인하는 사이에 주체가 바뀌면 앞 사람의 대화와 입력창의 글이 비워진다"를 더했고, `receive`를 지우는 변이(17번)가 이 시험만 빨갛게 했다.
- **고침(Major, CodeRabbit): 저장한 대화를 되돌리다 `notice-required`에 막히면 확인한 뒤에도 풀리지 않았다.** `useConversation`에 `resumeRestore`를 더해, `restore`가 `unauthorized`일 때만 되돌리는 효과를 다시 돌린다. 저장은 지워지지 않았으므로 묶음 견주기부터 다시 한다. 확인의 답이 토큰이면 부른다. 시험 "뜰 때 저장한 대화가 있어도 고지를 확인하면 저장한 대화가 되살아나고 입력창이 열린다"를 더했고, `resumeRestore()`를 지우는 변이(18번)가 이 시험만 빨갛게 했다. `EMBED.md`와 티켓 06에 한 줄씩 적었다.
- **받아들이지 않음(Minor, claude-review): `observe`가 세대 검사 앞이라 `renew` 뒤 늦은 답도 알린다.** 의도한 것이다. `keeper.ts`의 주석이 "버린 뒤 늦게 온 답도 알린다. 그 답도 사이트가 실제로 한 답이다"로 적었고, 물음은 `tail`로 한 줄에 서서 답이 물은 차례대로 오므로 옛 답이 새 답을 덮지 못한다. 합친 뒤의 `ConnectedWidget`은 `last`를 마지막 답으로 덮는 하나뿐이다.
- **이번 PR에서 두지 않음(Minor·Nit, claude-review): 기본값 `"inline"`의 세 자리, `ConnectedWidget`의 고지 상태를 훅으로 빼기, `TextButton`의 모드 묶기, `style` 이름, `overlay` 칸이 `null`만 받는 것.** PR 본문이 이미 판단 항목으로 올렸고 09가 `overlay`를 쓴다. 위젯 고지 줄을 다시 건드릴 때 정리한다. 훅으로 빼기는 이번 고침으로 `ConnectedWidget`이 더 커져 다음에 같은 파일을 만질 때 먼저 할 일이다.

## 다음

- 티켓 07이 같은 파일(`ConnectedWidget.tsx`, `WidgetScreen.tsx`, `answer.ts`, `keeper.ts`, `EMBED.md` 등 열셋)을 나란히 고치고 있어 먼저 병합되는 쪽에 맞춰 나중 쪽이 글자 충돌을 푼다(`tools/sibling_overlap.py`가 알렸다).
- 티켓 09가 06과 07이 함께 닿는 두 자리를 짓는다: `notice-required`에 실린 `signedIn`·`name`으로 덮개 위에 이름 줄을 그리는 것과, 로그인 전 `signed-out`에는 고지 줄을 그리지 않는 예외다. 이 판의 06은 이름 줄 없이 덮개만 서고 고지 줄은 로그인 전에도 선다.
- 질문 요청 경로가 받은 `notice-required`에 알림이 함께 남는 것(위 열린 문제의 앞쪽. 저장한 대화의 되돌리기는 리뷰 1회차에서 고쳤다)은 대화 상태의 `no-token` 길을 가르는 변경이라 따로 다룬다(요청을 되돌려 입력창에 넣는 처리와 함께).
- 티켓 12가 위젯 테스트 페이지의 덮개를 위젯의 것으로 바꾼다.

인계: 커밋 뒤(컨텍스트가 인계 문턱을 넘었다). 커밋 07bc38513까지 마쳤고 푸시와 PR은 새 세션이 한다. 이 일지는 새 세션이 이어 쓴다.
open-session을 부른다 2026-12-03T09:52:22Z
