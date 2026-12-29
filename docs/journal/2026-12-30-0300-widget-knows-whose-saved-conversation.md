# 2026-12-30 (02:59) 위젯이 저장한 대화의 주인과 로그아웃 (step-up-login 04)

브랜치 `feature/04-widget-knows-whose-saved-conversation`(기준 `origin/dev` `1a630045`), 클라우드 세션이라 새 클론에서 시작했고 워크트리는 만들지 않았다. 파일 이름의 시각은 한국 시각이다. 티켓 02와 08이 나란히 돈다(지시문의 "어디서").

## 사용자 프롬프트

지시문을 open-session이 첫 메시지로 보냈다.

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md
>
> 다음 작업: .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md. 위젯이 저장한 대화가 로그인한 사람의 것인지 알고, 로그아웃하면 지운다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 2
> 시작 프롬프트: /implement .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md
> 브랜치: feature/04-widget-knows-whose-saved-conversation
> 모델: Sonnet 5.6 / high
> 읽을 것: docs/journal/2026-12-29-1613-login-names-in-events-and-tokens.md의 "다음". 나란히 도는 티켓은 .scratch/step-up-login/issues/02-tools-only-for-signed-in-people.md와 .scratch/step-up-login/issues/08-admin-shows-the-login-boundary.md
> 이어받을 상태: 없음
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지

## 한 일

- 저장 형식을 판 2로 올렸다(`verified`, 선택 `login`). 판 1과 모양이 틀린 값은 깨진 저장으로 본다.
- 주인 판정을 `web/packages/widget-ui/src/lib/owner.ts`에 모았다. 뜰 때, 돌아온 신호, 요청 직전, 저장을 되돌릴 때가 같은 판정을 쓰고, 다른 에이전트의 저장한 대화는 토큰을 받는 자리(`ConnectedWidget.tsx`의 관찰자)가 본다.
- 로그인 창을 여는 순간에만 저장한 대화를 치웠다가 곧바로 되돌린다(`useLoginWindow.ts`).
- `EMBED.md`에 티켓의 넷을 적었다.
- 디자인 시스템 확인(`sync-design-system 확인`)은 편집 훅의 알림으로 했고 결과는 `clean`이라 계속했다.

## 검사

- 구현 전 페이지 시험의 빨강: 고친 시험 파일 다섯에서 21개 실패, 141개 통과.
- 구현 뒤 `widget-pages` 503개 통과. 셀프 리뷰 전이다.
- 변이 표 `.scratch/step-up-login/probes/widget_owner_mutations.toml` 10개가 모두 기대대로 빨갛다. 처음 판에서는 "비운 뒤에 표시를 다시 세지 않는다"가 초록이었다. 돌아온 신호의 길은 `reset`이 표시를 한 번 더 세어 판정 함수의 몫이 가려졌기 때문이고, 저장을 되돌리는 길의 시험을 더해 그 변이가 겨누게 했다.
- 프로브 `login_window_copy/probe.mjs`를 다시 돌렸고 `expected.json`과 모두 같았다.
- 셀프 리뷰 전 `pnpm -C web verify`는 297개 파일 5514개 시험이 통과했다.

## 셀프 리뷰 (`/code-review`)

본 범위: base `1a630045`, 바뀐 파일 18개, 커밋 0개, 미추적 2개(`owner.ts`, 변이 표). 두 축 모두 Critical과 Major는 없었다. 두 축의 지적은 서브에이전트가 코드를 읽어 낸 것이다.

고친 것:

- `EMBED.md`의 옛 문장 셋(로그인 상태를 저장하지 않는다, "로그인 없이 계속"이 주체가 바뀐 것으로만 지운다, 같은 사람의 토큰이 오면 대화가 이어진다)에 이번 동작을 적었다.
- `EMBED.md`의 새 문장 셋을 좁혔다. 새 창이 사본을 "받고"를 "받을 수 있고"로(프로브에서 Firefox의 iframe 방식은 `noopener` 없이도 사본이 없었다), 다른 에이전트의 저장을 "모두"로 읽히던 것을 같은 사람이 로그인해 나눈 대화로, 빠졌던 조건 "그대로 두면"을 더했다.
- 견주면서 옮기고 `boolean`을 돌려주던 `Session.meet`를 질의 `changeFor`와 명령 `take`로 나눴다(CQS). 갈래를 고르는 `boolean` 칸은 문자열 유니온 `ConversationChange`로 바꿨다.
- `owner.ts`의 `identityOf`는 `answer.ts`의 같은 이름과 겹쳐 `tokenIdentity`로 바꿨다. `withConversationsSetAside`의 `finally`에 쌓인 일을 함수 둘로 뺐다. 낡은 주석 셋(다른 에이전트 저장은 다시 쓰이지 않는다, 다른 에이전트에는 로그아웃 판정만 댄다, "들어 둔 묶음")을 고쳤다.
- 시험 빈틈 둘을 메웠다. 만료 알림의 "다시 로그인"도 여는 순간에 저장이 없는지, 구독이 404로 끝나 비운 뒤에도 표시를 다시 세는지. 변이 표에 구독 404만 빼는 변이를 더해 11개다.

남긴 것:

- 대화를 비우는 동작을 `useConversation.ts`의 `begin`이 동작 이름으로 가려 다시 세는 것(Repeated Switches). 비우는 동작은 둘이고 reducer에 표시를 옮기면 화면 밖의 주인 상태가 reducer로 들어간다.
- `meet`, `recount`라는 이름(Nit).

반영 뒤 `widget-pages` 506개가 통과했고 변이 11개가 모두 기대대로였다(`tools/mutate.py`).

반영하며 `drivers.ts`의 `ConversationChange` import를 빠뜨렸다. 페이지 시험은 통과해 타입 확인 없이 긴 검증을 띄웠고, `eslint`와 e2e 셋의 위젯 빌드가 빨개진 뒤에 알았다.

## 반영 뒤 검증 (커밋 전)

- `pnpm -C web verify`: 297개 파일 5516개 시험 통과, 종료 코드 0.
- 위젯 e2e 58개, 위젯 테스트 페이지 e2e 62개, 위젯 관리 화면 e2e 13개 통과.
- `pnpm -C web visual:widget`: 112개 통과.
- 위 검증 뒤에 `origin/dev`를 `0066b55f`까지 빨리 감기로 들였다. 들어온 변경은 하네스와 문서뿐이다(`git diff --name-only`로 봤다). `tools/sibling_overlap.py`는 겹침 없음을 냈다.

첫 커밋은 pre-commit의 변이 표 검사에서 막혔다. 다른 검사는 모두 통과했다(`parallel-checks` 980초, pytest와 `web-verify` 포함). 코드를 고친 뒤 옛 변이 표를 `tools/mutate.py --check`로 보지 않아, 표 넷의 변이 여섯이 원문을 잃은 것을 커밋에서야 알았다. 여섯을 새 코드에 맞춰 고치고 그 여섯만 돌려 모두 기대대로 빨강을 봤다. 두 번째 커밋 `2a0983bd`는 pre-commit을 모두 통과했다.

## 인계 (커밋 뒤)

세션 컨텍스트가 인계 문턱을 넘어 `next-session` `handoff.md`대로 새 클라우드 세션에 넘긴다. 넘길 때의 세션 제목은 `feature/04-widget-knows-whose-saved-conversation`이었다. 아직 답을 받지 못한 질문은 없고, 사용자의 PC에는 붙어 있지 않았다.

남은 일:

- 실제 모델 e2e `-m llm_widget`은 아직 치지 않았다. 이 컨테이너에는 환경 변수 `ANTHROPIC_API_KEY`가 없다. `.env`는 열어 보지 않았다(그 파일을 함께 보던 명령이 거부됐다).
- 티켓의 수용 기준 칸을 채우고 `Status`를 `done`으로 바꾼 뒤 `tools/plan_table.py`를 돌려 같은 커밋에 싣는다. "검증 명령이 모두 초록이다" 칸은 코드 커밋이 통과했으므로 그 커밋에서 표시할 수 있다(`-m llm_widget`을 못 돌렸으면 그 사정을 적는다).
- `dev`로 PR을 열고(PR 템플릿), PR 직전 리뷰(`coderabbit-review`가 돌지 못하면 `bug-perf-review`와 `/security-review`)를 돌린다.
- 병합은 사용자에게 먼저 묻는다.

PR 본문에 적을 것(스크래치패드에 써 둔 초안의 요지):

- 왜: 로그아웃해도 `sub`이 바뀌지 않는 사이트에서 로그인해 나눈 대화가 남을 수 있었다. 로그인 창은 저장한 대화의 사본을 받을 수 있어(프로브 `login_window_copy`) 여는 순간에만 치운다. `noopener`로 여는 길은 창이 닫혔는지 알 수 없게 해 택하지 않았다.
- 남긴 위험: 저장 형식의 판이 올라 새로 고친 탭은 저장한 대화를 한 번 잃는다. WebKit에서는 드물게 사본이 남는다. 대화를 비우는 동작이 늘면 `useConversation.ts`의 `begin`에도 더해야 한다.
- 계약 영향과 올릴 때 운영자가 손댈 것: 없음.

## 이어받은 세션: 티켓 닫기와 PR

인계를 받은 새 클라우드 세션(`Sonnet 5.6 / high`)이다. 첫 메시지는 아래 지시문이다.

> .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `/home/user/agent-os`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md
>
> 다음 작업: .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md. 구현과 셀프 리뷰를 커밋해 푸시했고, 티켓 닫기·PR·리뷰·병합이 남았다
> 다음 단계: 구현
> 어디서: 새 세션. 파일을 읽거나 고치기 전에 git fetch origin feature/04-widget-knows-whose-saved-conversation, git switch feature/04-widget-knows-whose-saved-conversation, git merge --ff-only origin/feature/04-widget-knows-whose-saved-conversation 를 차례로 치고 하나라도 실패하면 아무것도 고치지 말고 사용자에게 알린다
> 시작 프롬프트: /implement .scratch/step-up-login/issues/04-widget-knows-whose-saved-conversation.md
> 브랜치: feature/04-widget-knows-whose-saved-conversation
> 모델: Sonnet 5.6 / high. 2의 잇는 지시문
> 읽을 것: docs/journal/2026-12-30-0259-widget-knows-whose-saved-conversation.md의 "인계 (커밋 뒤)"
> 이어받을 상태: 인계: 커밋 뒤. 구현, 검증, 셀프 리뷰, 코드 커밋과 푸시까지 했고 PR은 아직 없다. 남은 것은 -m llm_widget, 티켓을 done으로 바꾸는 커밋, PR, PR 직전 리뷰, 병합이다. 일지 docs/journal/2026-12-30-0259-widget-knows-whose-saved-conversation.md
> 확인할 선행 조건: 없음
> 이번 요청 범위: PR과 병합까지. 병합은 사용자에게 먼저 묻는다


- `-m llm_widget`은 이 컨테이너에서도 돌리지 못했다. 환경 변수 `ANTHROPIC_API_KEY`가 없고, `uv run --env-file .env pytest -m llm_widget`은 `No environment file found at: .env`로 멈췄다. 티켓의 "검증 명령이 모두 초록이다" 칸을 비워 두고 사정을 티켓에 적었다.
- 나머지 수용 기준 칸을 채우고 `Status`를 `done`으로 바꿨다. 근거는 위의 검사와 셀프 리뷰 절이고, 이 세션이 코드를 다시 검증하지는 않았다.

## PR 직전 리뷰 (PR #829)

CodeRabbit CLI는 이 컨테이너에 없어(`which coderabbit cr`가 아무것도 찍지 않았다) PR 서식대로 `/security-review`와 `bug-perf-review`를 돌렸다. `/security-review`는 `origin/HEAD`가 없어 한 번 실패했고, `git remote set-head origin dev` 뒤에 돌았다.

`/security-review`: High·Medium 지적이 없다(서브에이전트가 코드를 읽어 낸 것이고, 시험이나 프로브는 돌리지 않았다). 기준에 못 미쳐 뺀 것은 다음과 같다. 모두 서브에이전트의 설명이다.

- `useLogout.ts`가 여는 로그아웃 창은 대화를 치우지 않아 사본을 받을 수 있다. 이 변경 전부터의 동작이다.
- `drivers.ts`에서 `denied`로 저장 되돌리기가 멈추면 저장이 남지만 화면에 그리지 않는다.
- `signed-out` 답은 다른 에이전트의 저장한 대화를 지우지 않는다.
- 결정이나 다시 붙기에서 로그아웃을 알아채면 입력창의 글은 남는다(명세의 동작).
- `login_verified`를 적지 않는 사이트 등에서는 로그아웃을 알 수 없다(`EMBED.md`에 적은 한계).
- WebKit의 사본(문서에 적은 한계), 저장을 되돌리지 못하면 다른 에이전트의 대화를 잃는 것(노출은 아님).

`bug-perf-review`: Critical과 Major가 없고 Minor 둘이다(서브에이전트가 코드를 읽어 낸 것이고, 함수·시험·변이는 돌리지 않았다).

- 고침: `EMBED.md`는 로그아웃으로 보는 토큰이 오면 입력창의 글도 지운다고 적었지만, 질문·결정·다시 붙기 때문에 받은 토큰이면 지우지 않는다. `drivers.ts`가 그 길에서 `session.forget()`(`reset`)만 부르는 것을 읽어 확인했고, 문장을 좁혔다. 동작은 티켓의 "그 토큰을 왜 받았는지에 따라 다르다"와 맞아 코드는 그대로 뒀다.
- 티켓 05로 넘김: `denied`로 되살리지 못한 저장은 뒤에 로그아웃한 토큰을 받아도 지워지지 않는다. 티켓 05의 되살리기 칸에 그 시험을 적었다.

claude-review 첫 회차(`65fd589c`): Minor 둘과 Nit 둘이다. CodeRabbit은 무료 리뷰 한도에 걸려 이 회차의 리뷰가 없다(PR의 요약 코멘트에서 봤다).

- 고침(Nit): `testing/widget.tsx`의 `storageKeyOf`가 제품의 키 식을 다시 적은 까닭을 주석에 적었다.
- 남김(Minor): `receive`가 `changeFor`와 `take`를 잇달아 불러 `meet`를 두 번 계산한다. 셀프 리뷰에서 질의와 명령을 나눈 모양이고, 두 호출은 한 동기 흐름이라 사이에 주인이 바뀌지 않는다(코드를 읽은 것이다).
- 남김(Minor): 대화를 비우는 동작이 늘면 `begin`의 목록도 고쳐야 한다. PR 본문의 남긴 위험에 이미 있다.
- 남김(Nit): `useConversation.ts`의 긴 주석 줄은 그 파일 머리 주석부터의 모양이다.

## 리뷰 반영 커밋의 첫 실패

리뷰 반영을 담은 커밋의 pre-commit이 두 가지로 빨갰다(`commit.log`의 출력에서 봤다).

- 일지 이름 시험: 그사이 dev에 들어온 `2026-12-30-0259-admin-shows-the-login-boundary.md`와 시각이 겹쳤다. 이 일지를 `0259`에서 `0300`으로 옮기고 티켓 04의 인용을 고쳤다. 위에 옮긴 지시문 원문의 `0259` 경로는 그때의 글자 그대로 둔다.
- `web-verify`: `WidgetTokenReuse.test.tsx`의 "로그인한 사람의 대화를 든 채 돌아왔을 때 …" 한 개가 실패했다(5529개 중 1개). 그 파일만 `pnpm -C web exec vitest run --project widget-pages`로 다시 돌리니 종료 코드 0이었다. `implement` 스킬대로 코드를 고치지 않고 한 번 더 커밋한다. 코드를 읽어 보면 저장을 비우는 것은 `useConversation.ts`의 저장 효과(`useEffect`)인데, 시험은 화면에서 대화가 사라지자마자 저장을 바로 본다. 그 사이에 효과가 아직 돌지 않았을 수 있다는 추측이고, 재현해 보지는 않았다.

claude-review 둘째 회차(`44295c6`): Critical과 Major는 없고 Minor 하나와 Nit 하나다. CodeRabbit은 이 회차에도 무료 리뷰 한도에 걸렸다(`tools/wait_ci.py`의 끝 줄이 `Review rate limited`를 찍었다). 검사는 모두 통과했다. 둘 다 고치지 않는다: 대화를 비우는 동작의 목록(Minor)은 뒤 작업의 몫이라 "다음"에 적었고, 긴 주석 줄(Nit)은 그 파일의 모양이다.

## 회고

후보 일곱, 승인 셋, 기각 넷, 넘김 없음.

1. 승인(고침, 이 PR에서 반영): `WidgetTokenReuse.test.tsx`의 "로그인한 사람의 대화를 든 채 돌아왔을 때 …"가 커밋의 `web-verify`에서 한 번 빨갰다. 저장 효과를 `setTimeout` 100ms로 늦춰 재현했다(늦춘 저장에서 고치기 전 시험은 종료 1, `untilSaved`로 고친 시험은 종료 0, 원래 코드에서 고친 시험도 종료 0. 스크래치 스크립트가 돌린 `vitest`의 종료 코드다). 그 시험을 겨누는 변이(`widget_owner_mutations.toml` 3번)는 고친 뒤에도 빨갛다. 0472와 같은 꼴이라 `widget-test-reads-storage-before-effect`(0472의 2회차)를 새로 썼다. 처음의 그 실패가 이 늦음 때문이었다는 것은 어림이다.
2. 승인(회차): 클라우드 클론에 `origin/HEAD`가 없어 `/security-review`가 한 번 실패했다. `cloud-session-clone-has-no-origin-head`에 12회차를 더했다(10회차와 11회차는 그사이 dev에 들어온 #828과 #832의 것이다).
3. 승인(회차): 코드를 고친 뒤 변이 표를 `--check`로 보지 않아, 11분을 넘긴 검사 끝에서 커밋이 막혔다. `precommit-cheap-checks-after-slow`에 15회차를 더했다.
4. 기각: 나란히 돈 두 세션의 일지 시각이 겹친 것은 일지 이름 시험이 커밋에서 막았다.
5. 기각: 클라우드 컨테이너에서 `-m llm_widget`을 못 돌린 것은 실수가 아니고, dev에서 main으로 가는 PR의 CI `llm` 잡이 돌린다.
6. 기각: `ConversationChange` import를 빠뜨린 것은 `eslint`와 위젯 빌드가 잡았다.
7. 기각: 맨 `python3`와 하위 폴더 `cd`는 기존 훅이 막았다.

회고를 담은 첫 커밋은 `web-verify`의 `eslint`에서 빨갰다(`commit.log`의 출력). 시험을 고치며 쓰지 않게 된 `STORAGE_KEY` import를 남겼고, 커밋 전에 린트를 돌리지 않았다. 지우고 `pnpm -C web lint`와 `format`, `typecheck`를 돌린 뒤 다시 커밋했다. 6번과 같이 검사가 잡은 것이라 대기열에는 올리지 않는다.

## 다음

- PR #829의 병합은 사용자에게 먼저 묻는다(이 세션을 연 지시문).
- `-m llm_widget`은 이 티켓에서 돌리지 못했다. 다음 출시 PR(dev에서 main)의 CI `llm` 잡이 처음 돌린다.
- 뒤 작업으로 넘긴 것: 대화를 비우는 동작을 더하면 `useConversation.ts`의 `begin`이 `recount()`를 부르는 목록도 함께 고친다(05가 비우는 길을 늘릴 수 있다). `denied`로 되살리지 못한 저장의 시험은 티켓 05에 적었다.
