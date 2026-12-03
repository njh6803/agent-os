# 2026-12-01 (20:34) widget-login-state 티켓 02 토큰을 끝나기 전까지 다시 쓰고, 돌아왔을 때 다시 묻는다

브랜치 `feature/02-token-reuse-until-expiry`, 워크트리 `.claude/worktrees/token-reuse-until-expiry`. 모델 Sonnet 5.5 / high. 기준은 `origin/dev` `c3df48f6f`다. 이 일지는 구현과 검증(마지막 pytest 한 건만 Docker 장애로 남았다)을 마치고 셀프 리뷰 직전에 컨텍스트가 문턱을 넘어 인계하며 만들었다. 커밋하지 않았고 `## 다음`은 쓰지 않았다. 이어받는 세션이 같은 파일을 이어 쓰고 커밋한다.

세션 제목(인계 전): `feature/02-token-reuse-until-expiry`.

## 사용자 프롬프트

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/widget-login-state/issues/02-token-reuse-until-expiry.md
>
> 다음 작업: .scratch/widget-login-state/issues/02-token-reuse-until-expiry.md. 위젯이 받은 토큰을 끝나기 전까지 다시 쓰고, 뜰 때와 다른 창에서 돌아왔을 때 다시 묻는다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 1. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 token-reuse-until-expiry)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/widget-login-state/issues/02-token-reuse-until-expiry.md
> 브랜치: feature/02-token-reuse-until-expiry
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-01-1630-widget-token-answer-shapes.md의 "다음". 나란히 도는 티켓은 .scratch/widget-login-state/issues/03-widget-reads-site-settings.md와 05-signed-in-dot-token.md
> 이어받을 상태: 없음. 01(토큰 답의 여섯 꼴과 까닭을 싣는 길)은 PR 673으로 dev에 병합됐다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

이 세션 안에서 사용자가 더 한 말은 없다. 나머지 사용자 칸의 알림은 모두 앱과 훅이 낸 것이다.

## 한 것

티켓 02의 수용 기준을 모두 구현하고 시험했다. 검증 명령은 아래 "검증"에 적었다.

- **보관소** `web/apps/widget/lib/keeper.ts`(새). 연결마다 하나 만든다. 받은 토큰을 메모리에만 들고(`held`), 끝(`usableUntil`)이 지나면 새로 묻는다. 물음은 한 줄(`tail`)로 차례를 지키고, 답을 기다리는 물음에는 다른 때가 합류한다(`latest`). `renew`는 든 토큰을 버리고 세대(`generation`)를 올려 앞선 물음의 이른 답이 새 물음의 답을 덮지 못하게 한다. 까닭을 실은 물음(`ask`)은 앞선 물음이 끝난 뒤 따로 묻는다. 확인(`check`)은 든 토큰이 있어도 새로 묻고, 요청이 그 답을 함께 썼는지(`claimed`)를 돌려준다.
- **끝을 재는 법** `lib/expiry.ts`(새). 끝은 `min(받은 때 + (exp−iat), exp×1000) − 10초`다. `iat`나 `exp`를 읽지 못하면 null이고 그 토큰은 한 번만 쓴다. `iss`나 `sub`를 읽지 못하는 토큰은 보관소가 아예 들지 않는다(받지 못한 것으로 친다).
- **JWT 몸통 읽기** `lib/payload.ts`(새). `lib/storage.ts`의 `bundleOf`가 이것을 쓰도록 옮겼다.
- **연결** `lib/connection.ts`. `token()`, `check()`, `renew()`, `ask(reason)`을 낸다.
- **돌아온 신호** `components/pages/useTokenWatch.ts`(새). 뜰 때 한 번(값 파일을 받은 뒤), 문서가 다시 보일 때(`visibilitychange`가 `visible`), `focus`, 되살아난 `pageshow`(`persisted`)에 `check()`를 부른다. 위젯이 떼어질 때 듣기를 그친다. 신호 사이에 간격 제한은 없다.
- **401 다시 보내기** `drivers.ts`. 네 루프(`run`, `decide`, `follow`, `reconnect`)가 `renew` 깃발로 한 번 새로 묻고 같은 요청을 다시 보낸다. 방금 받은 토큰(`fresh`)의 401은 다시 보내지 않고 "로그인 정보를 받지 못했습니다."를 보인다. 401 뒤에 받은 토큰의 주체가 다르면 질문은 새 대화의 첫 질문으로 가고, 승인 결정과 다시 붙기는 나가지 않고 대화를 비운다.
- **주체 바뀜** `useConversation.ts`. 돌아온 신호의 토큰이 앞 토큰과 주체가 다르면 열린 스트림과 기다리던 요청을 끊고(`reset`) 입력창도 비운다(`ConnectedWidget`이 넘긴 `onSubjectChange`).
- **문서** `EMBED.md`: 토큰을 묻는 때, postMessage `id`는 물음마다, 로그아웃이 위젯에 늦게 닿는 시간은 최대 토큰의 수명. `element/WidgetElement.tsx`의 `tokenProvider` 주석도 같이 고쳤다.
- **시험 하네스** `testing/signals.ts`(새), `testing/site.ts`(`timedToken`, `serveTimedTokens`), `testing/widget.tsx`(`spyRequests`를 `WidgetConversation.test.tsx`에서 옮겨 왔다), `testing/setup.ts`.
- **시험** `expiry.test.ts`, `keeper.test.ts`(14), `WidgetTokenReuse.test.tsx`(21. 가려질 때와 처음 뜬 pageshow를 둘로 갈랐다). 옛 단언을 고친 파일은 `WidgetToken`, `WidgetStorage`, `WidgetConversation`, `WidgetApproval`의 시험과 `e2e/element.e2e.ts`다.
- **변이 표** `.scratch/widget-login-state/probes/token_reuse_mutations.toml`(새, 미추적). 변이 20개가 모두 빨갛고 `expect_output` 표지가 그 시험 안에서 고른 단언의 실패 문구다(`--check`는 통과, 전체 실행 "변이 20 모두 기대대로"). 셀프 리뷰 반영 뒤 변이 둘(따라가던 구독의 401, 에이전트 없는 위젯)을 더해 22개가 됐다(아래 "셀프 리뷰 반영"). 표를 돌릴 때는 소스를 잠깐씩 바꾸므로 다른 시험을 동시에 돌리지 않는다.

## 이 세션이 번복하거나 새로 정한 것

- **e2e 사이트의 기본 주체를 서버가 뜰 때 정한 하나로 고정했다**(`web/apps/widget/e2e/site.ts`). 원래는 `/token`을 부를 때마다 무작위 `sub`이라, 뜰 때와 창이 포커스를 받을 때 다시 묻자 같은 사람이 계속 바뀐 것으로 읽혀 입력창이 지워졌다. 위젯 e2e 아홉이 보내기 버튼이 눌리지 않아 빨개졌고 이 고침으로 24개가 모두 통과했다(`sub` 질의가 있는 사례는 그대로다).
- **위젯 테스트 페이지 e2e 셋을 새 동작에 맞췄다**(`web/apps/portal/e2e/`).
  - `acknowledge.e2e.ts` 쿠키를 지우는 사례: 위젯이 받은 토큰을 다시 쓰므로 쿠키를 지운 것은 돌아온 신호로 다시 물을 때 닿는다. 쿠키를 지운 뒤 `window`에 `focus`를 내고 401을 기다린 다음 질문한다. 시험 이름도 바꿨다.
  - `acknowledge.e2e.ts` 출력에 토큰이 없는지 보는 사례: 위젯이 뜰 때 하는 첫 물음이 고지 확인 전이라 401이다. 응답을 상태 200으로 좁혔다.
  - `sites.e2e.ts` 정보 글 사례: **제품 동작이 바뀐 것이다.** 포털의 "사이트를 바꿨다" 정보 글은 사람이 위젯을 만진 뒤 위젯이 토큰 함수를 부를 때 거둬졌다(`web/apps/portal/browser/portal.ts`의 `tokenProviderOf`와 `touched`). 이제 첫 요청이 뜰 때 받아 둔 토큰을 다시 써 함수가 불리지 않으니 글이 남는다. 시험은 그 사실을 단언하도록 고쳤고(`not.toBeEmpty`) 이름을 바꿨다. 페이지 코드는 건드리지 않았다. 거두는 규칙은 티켓 12(`12-portal-follows-widget-settings`)가 페이지를 위젯 설정에 맞추며 다시 정할 일로 본다. **PR 본문에 이 동작 변화를 적고, 이 일지의 `## 다음`에도 남긴다.** 티켓 12 파일은 이 티켓이 고치지 않았다(나란히 도는 티켓과 겹치지 않으려고).
- **끝을 읽지 못하는 토큰의 보관 규칙**을 `bundleOf(answer.token) === null`이면 아예 들지 않는 것으로 정했다(티켓 02의 수용 기준 둘째 줄이 `iss`나 `sub`를 읽지 못하는 토큰은 지금처럼 받지 못한 것으로 치라고 한다).
- 시험 파일의 `toBe(true)` 한 줄(`든 토큰을 버리고 새로 물으면 …`의 `endsWith`)을 `toMatch(/\.late$/)`로 바꿨다. 변이 7의 표지(`expected false to be true`)가 다른 단언의 실패와 섞이지 않게 하려는 것이다(`.claude/rules/probes.md` 첫 항목).

## 검증

- 초록: `pnpm -C web verify`(176개 파일, 3380 통과, 1 skip. e2e 고침 앞의 것이라 e2e 파일 수정 뒤 `run_checks`의 `web-verify`가 다시 통과했다), `uv run ruff check .`, 위젯 e2e 24개, 위젯 테스트 페이지 e2e 전부(고친 셋을 따로 다시 돌려 통과), `-m llm_widget`(1 통과, 토큰 17,050), `-m llm_portal`(1 통과, 토큰 6,997), 변이 표 20/20.
- `uv run python tools/run_checks.py`(718초): 열한 단계 가운데 `check-notes`, `check-ticket`, `lint-imports`, `zizmor`, `check-instructions`, `check-type-escapes`, `pyright`, `pyright-linux`, `run-hooks`, `web-verify`가 통과했다. `pytest`는 8960 통과, **1 오류**다. 그 오류는 `tests/tools/test_database_for_tests.py::test_질의_문자열이_든_값은_받지_않고_글에_값을_싣지_않는다[빈_질의]`의 `ConnectionRefusedError: [WinError 1225]`이고, 같은 때 Docker Desktop이 `500 Internal Server Error`(`dockerDesktopLinuxEngine`)를 돌려 엔진이 흔들렸다. 변경과 무관한 환경 장애로 보지만 **다시 돌려 초록을 본 뒤 커밋해야 한다**(skip이 아니라 오류였다).
- PR에 올린 뒤: `origin/dev`를 합친 상태에서 `run_checks`가 모두 통과했고(pytest 1125초, web-verify 882초), PR 봇 첫 회차 반영 뒤 위젯 페이지 시험 251개, 위젯 e2e 24개, `-m llm_widget` 1개(토큰 합계 17,048, 입력 16,785, 출력 263, 모델 호출 4건)가 통과했다. 반영 커밋의 pre-commit도 모두 통과했다. 변이 23번은 빨강과 고친 파일의 초록을 둘 다 봤다(명령을 쳐서 출력 끝줄에서 읽었다).
- 돌리지 않은 것: `pnpm -C web visual:widget`(위젯의 모양을 바꾸지 않았다. `ConnectedWidget`은 입력창 비우기 콜백만 넘긴다. 이것은 코드를 읽은 판단이고 사진을 대 보지 않았다).
- 근거의 종류: 위 통과·실패 수는 모두 이 세션이 명령을 쳐 그 출력 끝줄에서 읽은 것이다(손으로 봤다). 변이 표는 `uv run python tools/mutate.py`의 출력("변이 20 모두 기대대로")이다. Docker 장애가 원인이라는 것은 같은 때 `docker ps`가 500을 돌려준 것과 `ConnectionRefusedError`를 함께 본 데서 나온 어림이고, 아직 다시 돌려 확인하지 않았다. 위젯 테스트 페이지 정보 글이 남는 것은 `portal.ts`의 `touched`와 `tokenProviderOf`를 읽은 것에, 고친 시험이 통과한 것을 더한 판단이다.

## 인계 시점의 작업 트리

커밋하지 않은 변경이다. 수정: `.scratch/widget-login-state/issues/02-token-reuse-until-expiry.md`(체크박스 모두 `[x]`, `**Status:** done`), `.scratch/**` 표(`tools/plan_table.py`를 돌렸고 바뀐 파일이 없었다), `web/apps/portal/e2e/{acknowledge,sites}.e2e.ts`, `web/apps/widget/{EMBED.md, components/pages/*, e2e/{element.e2e.ts,site.ts}, element/WidgetElement.tsx, lib/{connection,storage}.ts, testing/*}`. 새 파일은 `docs/journal/2026-12-01-2034-widget-token-reuse.md`(이 일지), `.scratch/widget-login-state/probes/token_reuse_mutations.toml`, `web/apps/widget/components/pages/{WidgetTokenReuse.test.tsx,useTokenWatch.ts}`, `web/apps/widget/lib/{expiry,keeper,payload}.ts`와 그 시험, `web/apps/widget/testing/signals.ts`다.

## 남은 단계(이어받는 세션)

1. Docker Desktop이 살아 있는지 본다(`docker ps`). 죽었으면 사람에게 한 줄로 알린다. 살아 있으면 `docker compose -f compose.test.yaml up -d --wait` 뒤 위 pytest 한 건과 `tests/tools/test_database_for_tests.py` 전체를 다시 돌려 초록을 본다.
2. 셀프 리뷰 `/code-review`(고정점 `origin/dev`)를 Skill 도구가 아니라 `.claude/skills/code-review/SKILL.md`를 Read로 열어 따른다. Critical·Major를 고친다. 이 세션은 리뷰를 시작하지 않았다.
3. 일지에 리뷰의 보고와 반영을 옮기고 `## 다음`을 쓴다(`merge.md` 4).
4. 커밋 직전 `git branch --show-current`와 `uv run python tools/sibling_overlap.py`. 커밋은 `git commit -F`, 끝에 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
5. 푸시, PR(본문 끝 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`). PR 본문에 위의 "정보 글" 동작 변화와, 위젯 e2e의 사이트 주체 고정을 적는다. 연 뒤 `mcp__ccd_pr__get_status`, 보고되지 않으면 `bind_pr`, CI는 읽고 Auto-fix를 권한다(스스로 CI를 기다리는 일은 하지 않는다).
6. 병합은 `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 02는 03, 05와 나란히 도는 티켓이라 기능 계획의 `**끝:**` 줄은 02가 마지막 열린 티켓이 아니므로 더하지 않는다(`docs/agents/issue-tracker.md` 규칙을 확인한다).
7. 병합 뒤 일지를 마무리하고(`## 다음`), 다음 작업 지시문을 낸다.

최종 보고에 적을 것: `tidy-checkouts`가 휴지통에 남긴 항목(node.exe pid 52872이 쥐고 있었다), `signed-in-dot-token` 이름의 흩어진 폴더를 사람에게 넘긴 것.

## 인계 기록

- 이 세션 제목을 `feature/02-token-reuse-until-expiry (인계함)`으로 바꾸고 `open-session`으로 새 세션을 연다. 백그라운드 작업은 없다.
- 이 세션은 곁 세션이 아니다(`get_session`의 `self`에 `parentSessionId`가 없다. 손으로 봤다).

## 지시문(인계: 셀프 리뷰 직전)

```
다음 작업: .scratch/widget-login-state/issues/02-token-reuse-until-expiry.md. 위젯이 받은 토큰을 끝나기 전까지 다시 쓰고, 뜰 때와 다른 창에서 돌아왔을 때 다시 묻는다(구현과 검증을 마쳤고 셀프 리뷰부터 이어 간다)
다음 단계: 구현
어디서: 새 세션. 같은 브랜치·워크트리라 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/widget-login-state/issues/02-token-reuse-until-expiry.md
브랜치: feature/02-token-reuse-until-expiry
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-01-2034-widget-token-reuse.md의 "남은 단계"와 "이 세션이 번복하거나 새로 정한 것". 나란히 도는 티켓 .scratch/widget-login-state/issues/03-widget-reads-site-settings.md와 05-signed-in-dot-token.md의 범위는 건드리지 않는다
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-01-2034-widget-token-reuse.md다. 일지의 남은 단계 1(Docker와 pytest 한 건 다시 돌리기)을 셀프 리뷰와 함께 한다
확인할 선행 조건: Docker Desktop 엔진이 인계 직전 500을 돌려줬다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

- open-session을 부른다 2026-12-01T11:36:31Z

- 인계 못함 셀프 리뷰 직전: 분류기가 거부했다(Unsanctioned Communication). open_session.ps1 호출이 돌지 않았고 세션은 생기지 않았다. 제목을 인계 전 값(feature/02-token-reuse-until-expiry)으로 되돌렸고 워크트리 잠금은 이미 풀렸다. 이 세션이 셀프 리뷰부터 이어 간다. 위 "open-session을 부른다" 줄은 이 거부 앞의 것이다.

## 셀프 리뷰(`/code-review`, 고정점 `c3df48f6f`, 수정 19 + 미추적 10 + 커밋 0)

인계 열기가 분류기에 막혀 이 세션이 이어서 했다. 표준 축은 sonnet / high, 명세 축은 이 세션의 모델로 돌렸다. 지적마다 근거를 코드로 대 본 뒤 판정했다(손으로 읽었다).

표준 축 보고와 판정:
- Major, `drivers.ts`의 `authorize(session, { renew })`는 옵션 객체로 옮겨 지나간 불리언 플래그다(`CODING_STANDARDS.md` 첫 항목). **고친다.** 둘로 가른다.
- Minor, 변이 표지가 다른 시험의 실패와 섞인다. **남긴다.** 변이마다 `-t`로 그 시험 하나만 돌리고, 그 시험 안에서 고른 단언 하나만 낼 수 있는 문구로 골랐다(변이 7은 이 때문에 `endsWith` 단언을 `toMatch`로 바꿨다). 일지의 "모두 해당 단언의 실패 문구"는 "그 시험 안에서"를 붙여 고친다.
- 냄새, `renew` 깃발과 `renewable()` 확인이 네 루프에 되풀이된다. **남긴다.** 네 루프가 요청의 종류마다 다른 흐름(`run`, `decide`, `follow`, `reconnect`)이라 한 함수로 합치면 흐름이 뒤섞인다. 옛 코드도 루프마다 같은 꼴을 갖고 있었다.
- 주장 검증: `keeper.ts`의 두 주석(`generation`이 오르는 때, 주체를 읽지 못하는 토큰의 처리), `payload.ts` 독스트링("JSON 객체"인데 배열도 통과한다), `lib/token.ts:5`와 `web/apps/portal/server/token.ts:7`과 `element/token.test.ts:41`의 옛 "요청마다" 서술이 맞지 않다. **고친다.**
- 시험: `timedToken("late")`를 단언 시점에 다시 만들어 시계가 넘어가면 흔들린다. 시험 이름은 입력창을 단언하지 않는데 "입력창은 그대로"라 한다. `useTokenWatch` 주석이 시험에 없는 동작을 말한다. 오타 "싣은". **고친다.**
- Nit, `useCallback` 의존성이 헛일이다. **고친다**(작다).

명세 축 보고와 판정:
- (a1) "열린 응답 스트림은 토큰이 끝나도 끊지 않는다"는 시험이 없다. **고친다.** 위젯 전체 시험을 더한다.
- (a2) 티켓의 "검증 명령이 모두 초록"이 `[x]`인데 pytest 한 건이 남았다. **고친다.** 다시 돌려 초록을 볼 때까지 그 칸과 `Status`를 되돌려 둔다.
- (a3) 정보 글을 거두는 규칙을 티켓 12가 정한다고 적었으나 12 파일에 그 항목이 없다. **고친다.** 12의 수용 기준에 더한다.
- (b1) `agent`가 없거나 틀린 위젯도 뜰 때 사이트에 토큰을 묻는다(보고한 서브에이전트가 임시 시험으로 재현했다). `useConversation.ts` 머리 주석도 거짓이 됐다. **고친다.** 설정 오류인 위젯은 묻지 않는다.
- (b2) 상태 답의 `console.error`가 질문 없이도 뜰 때와 포커스마다 남는다. **남긴다.** 01이 정한 기록을 같은 길에서 더 자주 부를 뿐이다.
- (c) 401 뒤 주체 바뀜을 `claimed`한 요청의 세션이 끊긴 경우 한 요청 늦게 잡힌다. **남긴다.** 다음 `authorize`의 `switched`가 잡는다.
- (c) `EMBED.md`의 세 문장("한 번만 쓰이고", "서버에 닿기까지", `token: null`의 곧바로 알림)이 정확하지 않다. **고친다.**
- `follow`와 `reconnect`의 401 뒤 주체 바뀜 시험이 없다. 이 세션이 시험을 더할 수 있는지 보고 정한다(아래 반영).

## 셀프 리뷰 반영

고친 것:
- `drivers.ts`: `authorize(session, { renew })`를 `authorize(session)`과 `reauthorize(session)`으로 갈랐다(둘이 `settle`을 나눠 쓴다). 루프 넷은 `renew ? await reauthorize(session) : await authorize(session)`으로 부른다.
- `ConnectedWidget.tsx`: 에이전트가 없는 위젯은 길(`connection`)을 세우지 않아 뜰 때도 신호에도 토큰을 묻지 않는다. `useConversation.ts` 머리 주석도 그에 맞게 고쳤고, 헛 의존성 `useCallback`을 걷었다(`useTokenWatch`가 처리기를 ref로 들어 듣기를 다시 세우지 않는다).
- 주석·문서: `keeper.ts`의 `generation`·읽지 못하는 토큰 두 문장과 머리, `payload.ts` 독스트링(배열도 지난다), `lib/token.ts`와 포털 `server/token.ts`의 옛 "요청마다" 서술, `EMBED.md` 세 문장, 시험 파일 오타("싣은").
- 시험 셋을 더했다. 열린 스트림이 토큰이 끝나도 끊기지 않는 시험, 결정이 409라 따라가던 구독이 401을 받고 주체가 바뀌는 시험, 에이전트 없는 위젯이 묻지 않는 시험이다. 흔들리던 `timedToken("late")`는 한 번만 만들게 했고, 이름이 말한 입력창 단언은 "받은 답이 토큰이 아니면" 시험에 더했다.
- 변이 표에 둘을 더해 22개가 됐다(따라가던 구독의 401, 에이전트 없는 위젯). 코드가 옮겨져 `old` 원문이 바뀐 셋(`useConversation.ts`)은 고쳤다.
- 티켓 12의 수용 기준에 정보 글(`#pp-switched`)이 거둬지는 때를 다시 정하는 항목을 더했다. 티켓 02는 검증이 끝나기 전까지 `in-progress`로 두었다가 아래 명령이 초록이어서 `done`으로 되돌렸다.

남긴 것과 이유:
- `reconnect`(`after-reload` 포함)의 401 뒤 주체 바뀜 시험은 더하지 않았다. 그 길은 `decide`·`follow`와 같은 `reauthorize`와 `switched` 처리를 나눠 쓰고, 둘은 시험으로 닫았다. 새로 고친 뒤 다시 붙는 흐름을 시험에서 세우는 비용이 커서 남긴다.
- 열린 스트림이 끊기지 않는 시험은 변이로 겨누지 못했다. 스트림을 끊는 코드가 없어, 깨뜨릴 소스 줄이 없는 회귀 가드다.
- 상태 답의 `console.error`가 뜰 때와 포커스마다 남는 것, `claimed`한 요청의 세션이 끊긴 경우 주체 바뀜이 한 요청 늦게 잡히는 것, 네 루프의 `renew` 깃발 되풀이는 앞의 판정대로 남긴다.

다시 돌린 명령과 결과(모두 이 세션이 쳐 끝줄에서 읽었다):
- 변이 표 22개 모두 기대대로 빨강(`--check`도 통과). 22번은 표지를 실제 실패 문구(`to have a length of +0 but got 2`)로 고친 뒤 다시 돌려 통과했다.
- `pnpm -C web verify` 통과(처음엔 `settle`의 `async`가 `require-await`에 걸려 동기 함수로 고쳤다), `uv run ruff check .`와 `ruff format --check .` 통과.
- 위젯 e2e 24개, 위젯 테스트 페이지 e2e 41개, `-m llm_widget`(토큰 17,050), `-m llm_portal`(토큰 6,997) 통과.
- `tests/tools/test_database_for_tests.py` 48개 통과(앞서의 오류는 Docker 엔진 500 때문이었고 지금은 `docker ps`가 정상이다). 전체 `run_checks`는 커밋의 pre-commit이 다시 돈다.
- 돌리지 않은 것: `pnpm -C web visual:widget`(모양을 바꾸지 않았다는 코드를 읽은 판단이다).

PR 직전 리뷰에 밀 주장(이 반영이 새로 쓴 사실 문장):
- `EMBED.md`: "`iat`나 `exp`를 읽을 수 없는 토큰은 들지 않는다. 그 물음을 기다린 요청 하나에만 쓰이고 다음 요청은 다시 묻는다. 뜰 때나 돌아온 신호에 받은 그런 토큰은 요청이 그 물음에 함께 서지 않으면 쓰이지 않고 버려진다."
- `EMBED.md`: "뜰 때나 돌아온 신호의 물음이 이 답을 받으면 알림 없이 든 토큰을 버려, 다음 요청이 새로 묻는다."
- `keeper.ts` 머리: "주체(`iss`, `sub`)나 끝(`iat`, `exp`)을 읽지 못하는 토큰은 들지 않는다. 앞의 것은 받지 못한 토큰과 같게 다뤄지고(drivers 의 `authorize`), 뒤의 것은 그 물음의 요청 한 번에만 쓰인다."
- `payload.ts`: "JSON 객체(배열 포함)가 아니면 null 이다. 배열도 객체로 지나가며, 칸을 읽는 쪽이 `iss` 같은 이름이 없는 것으로 다룬다."

## PR 직전 리뷰(`coderabbit-review`, CLI 0.7.5)

`coderabbit review --agent --committed --base origin/dev`가 파일 33개로 끝까지 돌았다(`review_completed`, 지적 6건, `Seat: not assigned`/Free였지만 돌았다). 서브에이전트가 직접 읽은 것이 하나 더해졌다. 즉시 고칠 Critical·Major는 없다.

- 유효·Minor, 남긴다(직접 읽고 찾은 것, `drivers.ts`의 `renewable`과 네 루프): "방금 받은 토큰은 다시 보내지 않는다"는 `reauthorize`가 돌려준 그 한 바퀴에서만 `fresh: true`다. renew한 토큰이 보관소에 든 뒤의 다음 바퀴(404 `retry`와 `restart`, 재접속 `cut`)에서는 같은 토큰이 `fresh: false`로 오고, 그 바퀴의 401이 한 번 더 새로 묻는다. 한 요청이 3번 이상 나갈 수 있으나 `runStep`의 재시도 1회와 재시작 1회로 묶여 무한 반복이 아니고, 서버가 401로 돌린 요청이라 실행이 중복되지 않는다. 고치려면 네 루프에 "이 일이 이미 renew했다"를 넣고 시험과 변이를 더해야 해서 값이 작지 않다. PR 체크리스트에 판정과 값을 적는다.
- 보류, `EMBED.md:135` 근처 `token: null` 설명이 다른 설명과 맞는지: 이 반영이 그 줄을 이미 질문 시점별로 갈랐다. 표의 나머지 칸 대조는 하지 않았다.
- 오탐 다섯: `EMBED.md:158`의 "계정이 바뀌면 다시 띄우라" 안내(구현이 신호로 받은 주체 변화를 보고 위젯이 스스로 비우므로 안내가 어긋난다는 지적이었으나, 지금 문장은 그렇게 말하지 않는다. 서브에이전트가 오탐으로 가름), `onSubjectChange` 의존성(처리기를 ref에 담는다), 오래된 답이 `bundle.current`를 되돌림(물음이 `tail`로 줄 서서 뒤집히지 않는다), 통로가 안 끝나 `tail`이 막힘(두 통로 모두 10초 제한), `spyRequests`의 `Request` 가정(시험 보조).
- 집중 요청 넷의 판정: keeper 경쟁 상태 문제 없음, 루프의 무한 반복 없음(위 Minor 외), 토큰·페이로드가 로그에 실리는 곳 없음, 리스너·타이머 정리됨.
- 근거의 종류: 위 판정은 서브에이전트가 코드를 읽은 것이고 CLI 출력의 지적 6건과 합친 것이다. 이 세션이 코드로 다시 열어 본 것은 `renewable`·`reauthorize`·`keeper.use`의 `fresh` 값뿐이다(읽었다).

## PR 봇 첫 회차(PR 676, CodeRabbit 인라인 5건 + claude-review 3건, 모두 Minor 이하)

첫 회차라 Minor도 지적마다 판단했다. 둘째 회차부터는 Critical·Major만 고친다(`merge.md` 2).

- 고쳤다, 구독 404 뒤 401 갱신에서 `notFound`가 남는 것(`drivers.ts` `reconnect`): `404 → 401 → 새 토큰 → 404`에서 마지막 404가 "또 404"로 읽혀 재접속이 끝났다. 갱신 분기에서 `notFound = false`로 지운다. 시험(`WidgetReconnect.test.tsx`)과 변이 23번을 더했고, 변이를 넣으면 빨갛고 고친 파일은 초록이다(코드를 읽고 시험으로 재 봤다).
- 고쳤다, `EMBED.md`의 알림 설명(50·88·203행): 뜰 때와 돌아온 신호의 물음이 토큰을 받지 못하면 알림 없이 든 토큰을 버린다(`useConversation`의 `onAnswer`). 알림은 질문을 보내려고 묻는 때에만 선다고 한정했다.
- 보류, `token_reuse_mutations.toml`의 `to have a length of 1 but got 2` 표지가 같은 시험의 다른 단언과 같은 문구라는 것: 두 시험(`처음 뜬 pageshow`, `가려질 때`)의 앞 단언은 신호를 쏘기 전의 `waitFor` 안이라 그 변이가 건드리는 코드가 닿지 못한다(코드를 읽었다. 앞 단언을 따로 빨갛게 만들어 보지는 않았다). 변이가 기대한 단언이 아닌 곳에서 빨개질 길이 없다.
- 보류, 401 재시도 한도가 요청 하나를 넘을 수 있다는 것: 위 "PR 직전 리뷰"의 유효 Minor와 같은 일이다. 티켓 09가 본다.
- 보류, 복귀 확인의 답을 요청이 함께 써서(`claimed`) 주체가 바뀌면 `run`이 `switched`만 보내 입력창 초안이 남을 수 있다는 것: 다시 보내기를 누른 같은 순간에 돌아온 신호의 확인이 겹치고 그 답의 주체가 다를 때만 난다. 초안을 비우려면 `onSubjectChange`를 세션에 넘기는 배관이 든다. 02의 수용 기준은 돌아온 신호가 직접 받은 답의 경우다. 티켓 09(재접속)가 `reconnect`의 주체 바뀜과 함께 본다.
- 보류, claude-review의 Minor 둘과 Nit 하나(`fresh`·`claimed` 불리언 칸, 네 루프 복사, `Pending.claimed` 가변 칸): 루프 복사는 티켓 09가 공통 단계로 모은다. 불리언 칸은 `reauthorize`와 `authorize`로 인자를 가르며 이미 한 번 줄였고 문자열 유니온으로 바꾸면 보관소와 네 루프와 시험이 함께 움직여 값이 작지 않다. `claimed`의 `claim()`은 Nit이다.

## 회고

후보 넷을 냈다. 승인 하나, 기각 셋, 넘김 없음. 일지의 "한 것"과 "번복", 위 두 리뷰 절, PR 봇 첫 회차를 읽었다.

- 승인(1회차, 대기열 `widget-vitest-wrong-workdir`): 사건은 이 티켓의 시험을 처음 돌릴 때 `pnpm -C web/apps/widget exec vitest`로 쳐 `window`가 없는 환경에서 빨개진 것이다. 층은 지침이다(검사가 잡는 길은 `package.json` 스크립트가 가장 높은 층이나, 한 번의 사건이라 다섯 번째까지 회차만 센다). 같은 일을 다룬 항목은 대기열 찾기(`vitest`, `window`, `widget.pages`)에서 나오지 않았다.
- 기각, 변이 표지가 같은 시험의 다른 단언과 같은 문구라는 PR 봇 지적: 열린 대기열 `0579`(290·517 계열, 6회차)가 처방하는 일이다. 이 세션은 표지를 단언 하나에 닿는 문구로 골랐고, 지적한 두 변이는 신호를 쏘기 전의 단언에 닿지 못해 기대한 단언 밖에서 빨개질 길이 없다(위 "PR 봇 첫 회차"). 사건이 아니라 오탐이라 회차를 더하지 않는다.
- 기각, 다른 기능의 변이 표(`approval_mutations.toml`) 원문이 이 티켓의 `drivers.ts` 들여쓰기 바꿈으로 어긋나 첫 pre-commit이 막힌 것: `mutate.py --check`가 그 자리에서 잡았다(이미 있는 검사가 막았다). 재번호 항목 `0437`의 처방이 같은 일이다.
- 기각, `EMBED.md`의 알림 설명 세 곳이 한 문장 바꿈을 따라가지 못해 PR 봇이 잡은 것: 셀프 리뷰가 놓치고 PR 봇이 잡아, 리뷰 층이 제 몫을 한 사건이다(`code-review`의 주장 검증 3번이 이미 그 기준이다). 회차로 세지 않는다.
- 일지에만 남기는 것: 열린 새 세션의 분류기 거부로 인계하지 못한 일(위 "인계 기록")은 사람의 권한 몫이고 이 세션이 반영할 일이 없다.

## 다음

- 이 티켓(02)은 코드·시험·e2e·실제 모델 시험·변이 표(23개)까지 마쳤고 PR로 병합한다. PR 직전 `coderabbit-review`는 Critical·Major 없이 끝났다(위 "PR 직전 리뷰").
- 풀린 티켓은 03(위젯 설정 읽기)과 05(`signed-in` 점 토큰)이고 둘 다 다른 세션이 맡고 있어 02의 일이 아니다. 04(덮개 메뉴와 다크 모드 스위치)는 03이 병합돼야 풀리고, 06(고지 덮개)은 02·03·04가 모두 병합돼야 풀린다. 03이 병합되면 04를 연다.
- 02가 넘긴 일:
  - 티켓 12(위젯 테스트 페이지)가 정보 글(`#pp-switched`)이 거둬지는 때를 다시 정한다(12의 수용 기준에 항목을 더해 두었다).
  - 06이 `EMBED.md`의 "다녀왔다는 신호"와 "까닭을 실은 물음" 서술을 넓힌다. 02는 까닭을 싣는 길(`keeper.ask`)과 단추 뒤 두 길(`renew`, `ask`)을 단위 시험으로만 닫았다. 화면에서 부르는 것은 06·07이다.
  - 남긴 Minor: 404 재시도·재시작·재접속 뒤 바퀴에서 `renew`로 받은 토큰이 다시 쓴 토큰으로 보여 401 한 번이 새로 묻기를 더 부를 수 있다. 요청은 `runStep`의 재시도 1회와 재시작 1회로 묶인다(위 "PR 직전 리뷰"). 값이 작지 않아 지금은 두고, 재접속 흐름(`reconnect`)을 다루는 티켓(09)이 `reconnect`의 401 뒤 주체 바뀜 시험과 함께 다시 본다. 같은 티켓이 PR 봇 첫 회차에서 보류한 둘도 본다. 하나는 복귀 확인의 답을 요청이 함께 쓸 때 주체가 바뀌면 입력창 초안이 남을 수 있다는 것이고, 다른 하나는 네 루프(`run`·`decide`·`follow`·`reconnect`)의 `renew` 처리를 공통 단계로 모으는 것이다(위 "PR 봇 첫 회차").
- 위젯의 모양(사진)은 바꾸지 않았다. `pnpm -C web visual:widget`은 돌리지 않았고 코드를 읽은 판단이다. 03·04가 위젯 모양을 바꾸면 그 사진이 처음 보이는 자리다.
- 로컬 모델 시험(`llm_local`)은 이 PR의 변경이 병합 조건의 범위에 들지 않아 돌리지 않는다(`docs/constitution/operations.md` LLM 테스트, 위젯 웹 코드뿐이다).
