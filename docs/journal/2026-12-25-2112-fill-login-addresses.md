# 2026-12-25 로그인 서버를 고르면 로그인 주소와 로그아웃 주소가 채워진다 (portal-login-admin 11)

## 사용자 프롬프트

> 사용자: `.claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 C:\project\agent이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/portal-login-admin/issues/11-fill-login-addresses-from-the-login-server.md`
>
> `다음 작업: .scratch/portal-login-admin/issues/11-fill-login-addresses-from-the-login-server.md. 로그인 주소와 로그아웃 주소가 채워진다`
> `다음 단계: 구현`
> `어디서: 새 세션. 나란히 여는 2 중 1. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 브랜치의 마지막 토막)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다`
> `시작 프롬프트: /implement .scratch/portal-login-admin/issues/11-fill-login-addresses-from-the-login-server.md`
> `브랜치: feature/11-fill-login-addresses-from-the-login-server`
> `모델: Sonnet 5.6 / high`
> `읽을 것: docs/journal/2026-12-25-1455-site-picks-a-login-server.md의 "다음". 나란히 도는 티켓은 .scratch/portal-login-admin/issues/12-close-sites-without-a-login-server.md`
> `이어받을 상태: 무거운 실행(pytest, vitest, 커밋, 변이, e2e, 사진 비교. 서브에이전트 것도 포함)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"(예상 시간 함께)을 보내 "[커밋 시작]"이나 "[선택 시험 시작]"을 받은 뒤 돌리고 "슬롯 반납"(성공 여부, 해시, 걸린 시간)을 보낸다. 공용 agent-os-test-postgres 컨테이너는 내리지 않는다. 티켓 08은 다른 세션(feature/08-login-server-edit-screen)이 진행 중이고 같은 위젯 관리 화면을 고친다`
> `확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다`
> `이번 요청 범위: PR과 병합까지`

세션 제목은 `feature/11-fill-login-addresses-from-the-login-server`로 바꿨다(사용자 제출 훅의 지시).

## 시작할 때 한 것

- `tidy-checkouts`: 주 체크아웃 dev를 `07f0ba46`에서 `3f1c6d15`로 당겼다. 지운 것은 없다. `끝낸다` 2건(워크트리 `04-sites-point-at-a-login-server`, `05-test-page-server-reads-login-servers`. 쉬는 세션의 프로세스만 쥐고 있다)은 자동 모드의 "자기가 띄운 프로그램만 끈다" 규칙 때문에 치지 않았다. 이것은 마지막 보고에서 사람에게 알린다.
- 새 워크트리에서 브랜치를 `origin/dev`(`3f1c6d15`) 기준으로 땄다. `uv sync`와 `pnpm -C web install --frozen-lockfile`은 종료 코드 0이었다. `sync-design-system 확인`은 웹 편집 없음(`continue`)이었다.
- 티켓의 `**Status:**`를 `in-progress`로 바꿨다. 아직 커밋하지 않았다.

## 구현 (셀프 리뷰 직전까지)

아래 시험과 검사 결과는 이 세션에서 친 명령(`pnpm -C web exec vitest run`, `typecheck`, `lint`, `format`, `uv run python tools/mutate.py --check`)의 출력을 손으로 본 것이다.

구현 전에 실패 시험을 먼저 봤다. `SitePage.login-fill.test.tsx`와 `NewSitePage.login-server.test.tsx`의 29건 가운데 20건이 빨강이었고 9건이 초록이었다. 초록 가운데 7건은 "건드리지 않는다"와 "알리지 않는다"를 지키는 시험이라 변이로 빨강을 봐야 한다.

- 채우는 규칙은 새 `lib/site-form/fill.ts`에 순수 함수로 두었다. "지금 쓰는 로그인 서버"는 칸이 보일 때 고른 이름이고, 그 값이 바뀌는 고침에서만 채우거나 비운다.
- 주소의 틀과 항목의 로그아웃 방식을 알아야 해서 `LoginServerChoices`의 `ready` 모양을 `names`에서 `servers`(이름과 로그아웃 방식)와 `addresses`로 바꿨다. `state.ts`의 edit 동작은 `loginServers`를 선택 값으로 받는다(기존 시험의 호출 23곳 때문).
- 알리는 글의 자리는 새 `atoms/FillStatus.tsx`(`role="status"`, 글이 없어도 그려 둔다)이고 셋이다(담는다 체크박스, 신원 확인 방식, 로그인 서버 칸 아래). 글자색은 화면 디자인 `mk-site-tab`대로 흐리지 않게(`text-text`) 했다.
- 스토리 둘을 더했다(`PortalTabFilledAddresses`, `PortalTabAddressMismatch`). 스토리가 나눠 쓰는 값은 새 `testing/loginServerChoices.ts`다. `PortalTab`의 사이트는 고른 항목과 주소가 맞게 바꿨고, 도움말에 문장이 늘어 설명 단언을 고쳤다.
- 변이표 `.scratch/portal-login-admin/probes/login_server_fill_mutations.toml`(7건)과 README 줄을 더했다. 아직 돌리지 않았다. README의 결과 칸은 "(돌린 뒤 적는다)"이다.
- `.scratch/portal-admin/probes/site_failure_mutations.toml`의 "되돌려도 오류를 지우지 않으면" 변이의 원문이 `state.ts`의 되돌리기가 여러 줄이 되면서 옮겨 갔다. 원문을 고쳤고 `tools/mutate.py --check`가 26개 모두 맞음을 냈다. 다시 돌리지는 않았다.

이 세션이 고친 실수: `molecules/LoginServerField.tsx`가 생성 클라이언트의 타입을 import해 층 경계 린트가 빨갰고(`LoginServerChoices`에서 뽑게 바꿨다), `fill.ts`의 `noteText`가 불리언 매개변수라 빨갰고(객체 매개변수로 바꿨다), 시험의 불필요한 `??`가 빨갰다. 지금은 `pnpm -C web typecheck`, `lint`, `format`이 모두 초록이다.

아직 하지 않은 것: 구현 뒤의 vitest(관련 파일 전부), 변이 돌리기, `/code-review` 셀프 리뷰, e2e, 사진 비교, 커밋, PR.

PR 본문의 "남긴 위험"에 적을 것: "담는다"를 다시 켤 때는 로그인 서버 칸 아래의 알림 자리가 글과 함께 새로 생겨, 화면 읽기 프로그램이 그 글을 읽지 않을 수 있다.

## 셀프 리뷰 (`/code-review`, 기준 `3f1c6d15`, 커밋 0개, 수정 13개와 새 파일 6개)

명세 축(세션 모델 상속)의 지적과 판정. 리뷰어는 코드를 읽었고 시험을 돌리지 않았다.

1. [Major] 맞지 않을 때의 글이 `text-text`다. 명세는 "흐린 글로 알린다"다. **고친다**(`text-text-muted`).
2. "담는다"를 다시 켜면 로그인 서버 칸 아래의 알림 자리가 글과 함께 새로 생기고, `SitePanels.tsx`의 주석은 반대로 말한다. 명세("그 칸이 보이는 동안")에는 어긋나지 않지만 화면 읽기 프로그램이 읽지 못할 수 있어 **고친다**(자리를 조건 밖에 둔다). 위의 "남긴 위험"은 이것으로 없어진다.
3. "건드린 칸이 없으면 글을 바꾸지 않는다"를 지키는 시험이 없다. **고친다**(시험과 변이).
4. `fill.ts`의 "건드린 칸이 없는 고침은 null" 주석이 직접 지우라는 글의 갈래에서 거짓이다. **고친다**.
5. 일지의 "기존 시험의 호출 30곳"은 23곳이다(`state.test.ts` 22, `new-site.days.test.ts` 1. 이 세션에서 Grep으로 셌다). **고친다**.

표준 축(sonnet, high)의 지적과 판정. 리뷰어는 `tools/mutate.py --check`와 `node` 호출을 썼고 시험을 돌리지 않았다.

1. [Major] `site_edit_mutations.toml`의 원문 둘이 이 변경으로 0번이 됐다. **고쳤다**. 이 브랜치가 고친 파일을 겨누는 변이표 여덟을 `--check`해 모두 원문이 한 번씩 있음을 봤다(이 세션에서 친 명령의 출력).
2. `noteText`의 불리언 칸 둘은 `CODING_STANDARDS.md`의 "불리언 칸은 열거로 둔다"를 피한 것이다. **고쳤다**(건드린 주소만 든 `Partial<SiteForm>`을 받는다).
3. 넷째부터 여섯째 변이의 표지 "to be null"이 두 단언을 가르지 못한다. **고쳤다**(단언에 메시지를 달고 그 머리를 표지로).
4. 주석 셋(`SitePanels`, `fill.ts`, 일지 30곳)은 명세 축의 것과 같다. 위에서 고쳤다.
5. 스멜(판단). `touched`라는 이름은 `newAddress`로 바꿨다. "채울 수 있는가"를 `fill.ts`와 `LoginServerField.tsx`가 따로 보는 것은 **남긴다**(하나는 값을, 하나는 까닭의 글을 낸다. 칸의 조건이 바뀌면 둘을 함께 본다). `STORY_LOGIN_SERVERS.addresses`와 `ADDRESSES`의 호스트 차이도 **남긴다**(스토리의 사이트가 쓰는 호스트에 맞춘 것).

새로 쓴 주장(PR 직전 리뷰에 밀 것): `SitePanels.tsx`의 "로그인 서버 칸 아래의 알림 자리는 담는다를 끈 동안에도 남겨 두어, 다시 켜거나 신원 확인 방식을 바꿔 칸이 다시 설 때의 글을 화면 읽기 프로그램이 읽게 한다. 담지 않는 동안의 묶음은 화면 밖(sr-only)에 있어 칸 사이의 간격을 만들지 않는다." `fill.ts`의 "null 이면 앞의 글이 남는다. 채우지 못하는 때에 쓰던 항목을 내려놓아 직접 지우라고 알리는 고침은, 건드린 칸이 없어도 글이 있다."

### 반영 뒤에 돌린 것

아래는 이 세션에서 친 명령의 출력을 손으로 본 것이다.

- `pnpm -C web typecheck`, `lint`: 종료 코드 0. `prettier --write`는 바꾼 파일이 없었다.
- `pnpm -C web exec vitest run apps/widget-admin-ui`: 파일 64개, 시험 980개 통과(21:37:53~21:38:51).
- `login_server_fill_mutations.toml`: 변이 9개 모두 기대대로 빨강.
- `site_edit_mutations.toml`의 옮긴 둘, `site_failure_mutations.toml`의 옮긴 하나: 기대대로 빨강.
- `pnpm -C web visual:widget-admin:update`와 `visual:widget-admin`: 둘 다 종료 코드 0. 정답이 바뀐 것은 `PortalTab`, `PortalTabUnknownLoginServer`, `AskingLoginOnly`(도움말 문장이 늘었다)이고 새 것은 `PortalTabFilledAddresses`, `PortalTabAddressMismatch`다. 사진은 채운 직후(1280 라이트), 맞지 않는다는 글(320 다크), 담는 탭(1280 라이트), 확인 창(1280 라이트)을 손으로 열어 봤다.
- `pnpm -C web/apps/widget-admin-ui exec playwright test`: 12개 통과(1.8분).
- 그 뒤 티켓 08(PR 785)이 `dev`에 병합돼 `git merge --ff-only --autostash origin/dev`로 들였다(충돌 없음). 들인 뒤 `typecheck`, `lint`, `format` 종료 코드 0이고 관련 변이표 일곱이 `--check`를 지났다.
- CI의 `e2e-standalone`과 다른 앱의 e2e, 사진 비교는 건드린 범위가 아니라 돌리지 않았다.

## 인계 지시문 (셀프 리뷰 직전)

```
다음 작업: .scratch/portal-login-admin/issues/11-fill-login-addresses-from-the-login-server.md. 로그인 주소와 로그아웃 주소가 채워진다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-login-admin/issues/11-fill-login-addresses-from-the-login-server.md
브랜치: feature/11-fill-login-addresses-from-the-login-server
모델: Sonnet 5.6 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-25-2112-fill-login-addresses.md
이어받을 상태: 인계: 셀프 리뷰 직전. 커밋하지 않은 변경이 워크트리에 있고 셀프 리뷰(/code-review)부터 한다. 일지는 docs/journal/2026-12-25-2112-fill-login-addresses.md 이고 돌린 것과 돌리지 않은 것이 거기 있다. 무거운 실행(pytest, vitest, 커밋, 변이, e2e, 사진 비교. 서브에이전트 것도 포함)은 "커밋 실패 중재 처리" 세션(local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0)에 "슬롯 요청"(예상 시간 함께)을 보내 "[커밋 시작]"이나 "[선택 시험 시작]"을 받은 뒤 돌리고 "슬롯 반납"(성공 여부, 해시, 걸린 시간)을 보낸다. 앞 세션의 요청은 거뒀다. 공용 agent-os-test-postgres 컨테이너는 내리지 않는다. 티켓 08은 다른 세션(feature/08-login-server-edit-screen)이 진행 중이고 같은 위젯 관리 화면을 고친다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-25T12:13:03Z
