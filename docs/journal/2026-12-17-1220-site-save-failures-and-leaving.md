# 2026-12-17 (12:20) 위젯 관리 화면의 사이트 화면에서 저장 실패의 표시와 바뀐 채 떠날 때의 확인을 더한다 (portal-admin 티켓 08)

브랜치 `feature/08-save-failures-and-leaving-with-changes`, 워크트리 `.claude/worktrees/08-save-failures-and-leaving-with-changes`. 모델 Sonnet 5.5. 한 세션이 컨텍스트 압축을 한 번 거치며 구현부터 셀프 리뷰까지 했다.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. … 인자: .scratch/portal-admin/issues/08-save-failures-and-leaving-with-changes.md

범위는 "PR과 병합까지"다. 병합은 워크트리 사본의 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 따른다. 티켓 11이 같은 화면의 사진 정답을 건드리므로 08이 병합된 뒤에 간다. 무거운 실행(전체 pytest, 전체 pre-commit, 사진 정답 갱신)은 중재 세션에 순서를 청해서 한다는 지시도 있었다. 중간에 "작업 중에 문제가 발생했습니다. 중단된 지점부터 이어서 계속해 주세요."라는 이어가기 요청이 한 번 있었다. 사용자의 정정이나 방향 전환은 없었다.

## 셀프 리뷰(`/code-review`)와 고친 것

범위는 base `754a3be4`(`origin/dev`), 수정한 파일 21, 커밋 0, 미추적 파일 31(사진 정답 12장 포함). 표준 축(sonnet, high)과 명세 축을 서브에이전트로 나란히 돌렸다. 전체 시험과 전체 검사는 중재 세션이 순서를 쥐고 있어 두 축에 돌리지 말라고 했고, 두 축은 읽기와 파일 단위 확인만 했다. 아래 판정은 보고의 말을 코드와 소스에서 직접 열어 확인한 뒤 한 것이다.

- **고쳤다, Major: 새로 읽기가 실패해도 양식이 낡은 값으로 다시 섰다(표준 축).** `SitePage.reload()`가 `site.mutate()`의 반환값이 `undefined`가 아닌지로 성공을 가렸다. swr 2.5.1의 `internalMutate`는 재검증이 끝난 뒤 `get().data`를 돌려주어 읽기가 실패해도 낡은 캐시가 돌아온다(소스를 읽었다. `config-context-ext53wcz.mjs` 285행, 세션이 직접 열어 확인했다). 그러면 `generation`이 올라 운영자가 고친 값이 사라진다. `hooks/queries/site`에 `useReloadSite`를 더해 `readSite`를 직접 부르고, 성공해야 읽은 값을 넣고 `true`를, 예외면 `false`를 돌려주게 했다. 새 시험 "새로 읽지 못하면 바뀜을 버리지 않고 저장 띠의 글과 새로 불러오기가 그대로 남는다"가 단언한다(`SitePage.failure.test.tsx` 10건 통과, 손으로 쳤다). 변이 19번(`catch`가 `true`를 돌려준다)을 넣으면 그 시험이 `Unable to find an accessible element with the role "textbox"`로 빨갛다(손으로 먼저 넣어 출력을 보고 표지를 정했고, `mutate.py … 19`가 기대대로 빨강이라고 알렸다).
- **고쳤다, 주소 판정 주석이 사실보다 넓었다(표준 축 Minor).** `address.ts`의 "세 자리가 같은 판정"은 사례 표에 든 입력에만 맞는다. `https://999.1.1.1/`, `https://1.2.3.4.5/`, `https://xn--/`는 서버 `url_problem`이 받고(`uv run --project widget-admin python`으로 쳤다) 화면은 `not_url`로 막는다(`node`로 `address.ts`를 불러 쳤다). 주석을 표에 든 입력으로 한정하고 갈리는 입력을 적었다. 사례 표에 넣으면 서버를 읽는 시험이 빨개지므로 넣지 않고 티켓 08에 메모로 넘겼다. 같은 자리의 "`trim()`은 그 반대"는 `trim()`이 U+001C~001F와 U+0085를 자르지 않고 U+FEFF를 자른다고 고쳤다(시험 파일의 주석도 같게 고쳤다. 서버 쪽은 05 일지의 진술이고 이번에 다시 재지 않았다).
- **고쳤다, 접근성(표준 축 Minor).** `RadioGroup`의 `<fieldset aria-invalid>`는 암묵적 역할이 `group`이라 허용되는 속성이 아니다. 걷고 오류 글은 `aria-describedby`로만 잇는다(코드를 읽은 판단이고, 라디오 묶음의 오류는 스토리의 axe가 밟지 않아 돌려 보지 않았다).
- **고쳤다, Nit 셋.** "청한 자리"를 "요청한 자리"로(`state.ts`, `SiteEditor.tsx`, `state.test.ts`의 글), `address.test.ts`의 보이지 않는 U+FEFF를 `﻿` 이스케이프로, `signedout.test.tsx`의 `visibilityState` 정리를 `afterEach`로 옮겼다. 위치가 밀린 변이 표지를 `114:11`로 고치고 변이 17·18을 번호를 골라 돌려 기대대로 빨강을 봤다(손으로 쳤다). 프로브 README 새 행의 "한 줄씩"은 "한 곳씩"으로 바로잡고 열아홉으로 고쳤다.
- **고쳤다, 티켓 표기(명세 축 a1).** 다른 done 티켓 열은 수용 기준이 `[x]`이고 07만 `[ ]`였다(`grep`으로 셌다). 08의 수용 기준을 `[x]`로 바꿨다.
- **남겼다, 뒤로 가기(`popstate`)는 막지 않는다(명세 축 a2).** 명세 "바뀜, 저장 띠, 떠날 때"는 이 예외를 적지 않았다. 링크 누름만 가로채는 설계라 뒤로 가기는 새 방식이 필요하다. 티켓 08 끝에 "08이 남긴 메모"로 적었고 PR 본문에도 적는다. 시험이 없는 것은 막지 않는 동작이라서다.
- **남겼다, `unverified`에서도 화면을 지킨다(명세 축 b).** 명세는 로그인이 끝난 답만 말하지만 양식을 잃지 않는 쪽이라 두었고, 시험(`signedout.test.tsx` 넷째)이 단언한다. 티켓 메모에 같이 적었다.
- **남겼다, `name_taken` 글(명세 축 a3).** 사이트 이름 칸이 이 화면에 없어 닿지 않고, 글은 09 티켓의 수용 기준에 이미 있다(`09-site-register-and-delete.md` 23행을 열어 확인했다).
- **남겼다, 시험 틈(표준 축 Minor).** `Dialog`의 "Esc는 포커스가 창 밖이어도 닫는다"와 "막을 눌러도 닫지 않는다", leaveGuard의 "내려받기와 같은 주소 링크는 막지 않는다"를 밟는 시험이 없다. 동작은 구현이 하고 있으나 단언이 없다는 보고를 받았고 이번에는 시험을 더하지 않았다.
- **남겼다, 냄새(표준 축, 판단 항목).** `Dialog.tsx`는 관리 화면 앱의 사본이다(주석이 밝혔고 앱 사이 import를 막는 층 경계가 까닭이다). 주소 상한 2000과 `PORTAL_ONLY`의 되풀이, `focusOn`의 id 문자열, `visibleErrors`와 `changed.size`의 되풀이, `useUnsavedHold`·`useUnsavedHeld`의 이름 차이, `SiteEditor`가 맡은 일의 수는 모두 읽을 만한 크기라 두었다. `SitePage.stories.tsx`의 `leaving?: boolean`은 스토리 전용 칸이라 두었다.
- **남겼다, 엣지.** 거절 줄이 모두 가려진 칸에만 있으면(포털에 담지 않는 사이트) 저장 띠가 "칸 0개를 고친다."로 뜰 수 있다는 보고다. 서버가 담지 않는 사이트의 포털 칸을 거절하는 길이 있는지 열어 보지 않았고 어림이다.

반영으로 새로 쓴 사실 문장(PR 직전 리뷰에 밀 주장): 'swr 2.5.1의 `mutate()`는 다시 읽기가 실패해도 낡은 값을 돌려주어 성공과 실패를 가를 수 없다'(`hooks/queries/site/index.ts` 머리 주석. 소스를 읽은 것이고 돌려 재지 않았다), '`https://999.1.1.1/`·`https://1.2.3.4.5/`·`https://xn--/`는 서버가 받고 화면은 `not_url`이다'(`address.ts` 머리 주석과 티켓 메모. 두 쪽에 넣어 돌렸다), '`trim()`은 U+001C~001F와 U+0085를 자르지 않고 U+FEFF를 자른다'(`address.ts`와 `address.test.ts` 주석. 서버 쪽 `strip()`과의 비교는 코드 주석이 05 일지를 따른 것이고 이번에 재지 않았다), '`fieldset`(역할 `group`)에는 `aria-invalid`를 달 수 없다'(`RadioGroup.tsx` 주석. WAI-ARIA 1.2의 허용 역할 목록을 기억으로 적은 것이고 원문을 열어 보지 않았다), '뒤로 가기는 막지 않는다. 막는 길은 기록을 건드리는 방식이라 짓지 않았다'(티켓 메모. 설계 판단이고 재지 않았다).

## PR 직전 리뷰(`coderabbit-review`)와 고친 것

CLI 0.7.5, `Seat: not assigned`(`Plan: Free`)에서도 `coderabbit review --agent --include-untracked --dir web/apps/widget-admin-ui`가 종료 0으로 `review_completed`를 냈다. findings 3건이고 서브에이전트가 앱 코드를 직접 읽어 6건을 더 냈다. `--dir`가 닿지 않은 몫은 앱 밖의 변경인데, `git diff --stat 754a3be4 HEAD -- web/packages tests`가 `tests/fixtures/url_cases/`와 `tests/widget_admin/test_address.py`뿐이라고 알려(손으로 쳤다) 대체 둘(`/security-review`, `bug-perf-review`)은 돌리지 않았다. 그 파이썬 쪽 시험(`test_address.py`)은 첫 커밋 시도의 pytest가 지났다. 보고는 Critical·Major 없이 유효 2건(둘 다 Minor), 보류 6건, 오탐 5건이었다. 보고의 말은 코드를 직접 열어 확인한 뒤 판정했다.

- **고쳤다, 유효(Minor): 확인 창이 뜬 채 바뀜이 0이 되면 다음 편집에서 낡은 창이 저절로 뜬다.** `hooks/leaveGuard/index.ts`의 효과 정리가 `asking`과 멈춘 링크(`stopped`)를 지우지 않았다. 반환값이 `asking && active`라 창은 사라지지만 `asking`이 참인 채 남아, `active`가 다시 참이 되면 창이 바로 선다. 효과 정리에서 `stopped.current = null; setAsking(false);`를 부른다. 시험 "확인 창이 뜬 채 바뀜이 없어졌다가 다시 고쳐도 낡은 확인 창이 저절로 뜨지 않는다"(`SitePage.leave.test.tsx`)를 먼저 더해 마지막 단언에서 빨강을 본 뒤 고쳤고, 위젯 관리 화면 앱의 시험 33파일 602건이 통과했다(손으로 쳤다). 변이 20번(그 두 줄을 지운다)이 기대대로 빨갛다.
- **고쳤다, 유효(Minor): `address.test.ts`가 U+FEFF가 아니라 글자 `FEFF`를 검사하고 있었다.** 위 셀프 리뷰 절의 "보이지 않는 U+FEFF를 이스케이프로 고쳤다"는 들어가지 않은 채 적혀 있었다. 커밋된 파일을 `od -c`로 보니 평범한 글자 `F E F F`였다. 이 도구의 Edit는 새 글에 쓴 `﻿`를 이스케이프 글자가 아니라 실제 보이지 않는 글자(바이트 357 273 277)로 바꿔 넣는 것을 같은 방법으로 봤다. 그래서 파이썬 스크립트로 그 바이트 셋을 `﻿` 글자 여섯 개로 바꿨고, `grep`으로 세 곳이 이스케이프가 됐음을 확인했다. 시험은 그대로 통과한다(두 기대값은 `trim()`이 U+FEFF를 자르고 `\p{C}`가 `not_url`로 거르는 것과 맞다).
- **보류(Minor): `leave()`가 세운 `passing`이 활성 상태가 끊길 때까지 풀리지 않는다.** 떠나는 길이 같은 화면에 남는 경우(브라우저 앞뒤 캐시, 다른 처리기가 이동을 막음)에만 가드가 꺼진 채 남는다. 보고도 손으로 재현하지 못했다. 고치려면 `setTimeout(0)` 뒤 되돌려야 하는데 하드 이동의 `beforeunload`와 겹쳐 시험이 필요해 이번 범위 밖으로 둔다.
- **보류(Minor): `new URL(link.href)`가 던질 수 있다.** `link.href`는 브라우저가 풀어 준 값이라 풀 수 없는 `href`에서만 해당하고, 이 화면의 링크는 모두 고정 경로다.
- **보류(Minor): `target="_top"`·`"_parent"`와 SVG 안의 `<a>`를 놓친다.** 이 화면에 그런 링크가 없다.
- **보류(Minor): 새로 불러오기가 실패하면 표시가 없다.** `useReloadSite`는 맞게 가르고 저장 띠의 글과 단추가 그대로 남아 값은 잃지 않는다(시험이 단언한다). 다만 운영자는 눌렀는데 아무 일도 없는 것으로 본다. 읽는 동안 단추를 막고 실패 글을 더하는 일이 10줄쯤이고 명세 "충돌" 절의 수용 기준 밖이라 뒤로 넘긴다(아래 "다음").
- **보류(Minor): 거절된 칸이 모두 가려진 칸이면 "칸 0개를 고친다."가 뜬다.** 셀프 리뷰가 이미 같은 엣지를 어림으로 남겼다. 서버가 포털에 담지 않는 사이트의 포털 칸을 거절하는지 여전히 열어 보지 않았다.
- **보류(Minor): "버리고 떠나기"가 멈춘 링크를 `click()`할 때 그 링크가 문서에서 떨어졌으면 아무 일도 하지 않는다.** 어느 링크가 그런지 보지 못했다.
- **오탐.** (CLI Major) 이전 사이트의 늦은 새로 읽기가 다른 사이트의 화면을 다시 세운다는 지적은 `app/sites/[name]/page.tsx`가 동적 세그먼트라 `name`이 바뀌면 페이지가 새로 마운트되어 늦은 `setGeneration`이 지워진 컴포넌트에 걸린다(코드와 Next의 동작으로만 판단했고 손으로 재지 않았다). 그 밖에 `useReloadSite`의 성공·실패 가름, 주입 위험(`dangerouslySetInnerHTML`·`innerHTML`이 화면 코드에 없다), 이벤트 정리의 짝, 긴 입력에서의 정규식 비용은 모두 맞거나 해가 없다고 보고가 밝혔다.

반영으로 새로 쓴 사실 문장(밀 주장): '효과 정리에서 `stopped`와 `asking`을 지우지 않으면 바뀜이 0이 된 뒤 다시 고칠 때 낡은 확인 창이 뜬다'(시험과 변이 20이 밟았다), 'Edit는 새 글의 `﻿`를 실제 보이지 않는 글자(바이트 357 273 277)로 바꿔 넣는다'(`od -c`로 봤다).

## PR 봇의 첫 리뷰(PR #732)와 고친 것

PR #732를 열고 `@coderabbitai review`를 달자 CodeRabbit과 claude-review가 첫 리뷰를 냈다. 첫 회차라 지적마다 판정했다.

- 고쳤다(CodeRabbit Major 둘). "새로 불러오기"를 누르고 읽는 동안 칸이 열려 있어 그 사이에 고친 값이 읽기가 끝나며 조용히 사라지고, 단추를 한 번 더 누르면 읽기가 겹쳤다. `SiteEditor`가 `onReload`를 기다리며 `reloading`을 들고(`onReload`는 이제 `Promise<void>`), 그동안 칸을 잠그고 "되돌리기"와 "저장"을 막고 "새로 불러오기"는 불러오는 중으로 보인다. `SitePage.failure.test.tsx`에 막은 읽기(`msw`가 응답을 쥔다)를 두고 그동안의 잠금, 두 번째 누름이 읽기를 늘리지 않는 것, 읽은 뒤 서버의 값으로 서는 것을 보는 시험을 더했다. 변이 21~23이 각각 잠금, "되돌리기" 막기, "저장" 막기를 빼서 시험이 빨간 것을 봤다.
- 고쳤다(CodeRabbit Minor, `address.ts`). 앞뒤 공백을 정규식(`/^[…]+|[…]+$/`)으로 자르면 글 한가운데에 공백이 길게 이어질 때 제곱으로 느려진다. 스크래치 스크립트로 옛 정규식을 손으로 재 보니 그 꼴(글, 공백, 글)에서 4만 자가 1.3초, 8만 자가 5.3초였고 앞뒤에만 공백이 있는 글은 0ms였다. 글자를 앞뒤에서 하나씩 훑는 `trimLikeServer`로 바꿨다(같은 글자 집합). 시험(`address.test.ts`)은 처음 4만 자의 입력이 약해 변이 24(정규식으로 되돌림)가 살아남았고, 글 한가운데에 공백 10만 자를 두는 입력과 1초 한계로 고친 뒤 빨강을 봤다(정규식 판은 8.3초).
- 고쳤다(CodeRabbit Minor, `violations.ts`). 서버의 "고지 전문은 비울 수 없다"(`required`)는 위젯 테스트 페이지에 담을 때만 맞는데, 담기를 끈 뒤에도 그 오류가 남아 있었다. `visibleErrors`가 담기를 끄면 그 글(`NOTICE_REQUIRED_TEXT`)의 오류도 거른다. 너무 길다는 오류(`too_long`)는 담지 않아도 맞아 남긴다. 시험을 더했고 변이 25가 빨갛다.
- 고쳤다(claude-review, `leaveGuard`). `new URL(link.href)`가 풀 수 없는 주소(`http://[`)에서 던져, 문서 전체의 누름을 받는 처리기에서 던지면 그 누름이 깨진다. `try/catch`로 떠나는 링크가 아니라고 보고 지나보낸다. 시험은 창의 `error` 이벤트를 받아 비었는지 본다(던져도 jsdom이 시험을 빨갛게 하지 않고 처리하지 않은 에러로만 알려, 변이 26이 처음에는 "처리하지 않은 에러"로 알려져 단언으로 바꿨다). 변이 26이 빨갛다.
- 보류(CodeRabbit Minor, 로그인 확인의 `unverified`). 저장이 성공한 뒤에도 `OperatorScreen`이 `unverified`를 쥐고 있을 수 있다는 지적이다. 로그인 질의를 저장 성공 때 다시 확인하려면 07이 만든 `hooks/unsaved`와 `api/operator/session.ts`의 경로에 닿고, 이 티켓의 수용 기준(저장 실패 표시, 떠날 때의 확인) 밖이다. `unverified`에서도 화면을 지키는 쪽으로 서 있어 값을 잃지는 않는다. 다음 일에 둔다.
- 보류(claude-review). `leave()`의 `passing` 되돌리기는 지킬 일이 다시 시작될 때 효과가 `false`로 되돌리고, 이 화면에서 `leave()`가 누르는 링크는 같은 탭 이동이라 화면이 사라진다. 다른 보류(`_top`·`_parent`·SVG 링크, 떨어진 링크의 `click()`, 화면 쪽에서 서버와 갈리는 주소 셋을 고정하는 시험, `Dialog`의 Esc·뒷배경 누름 시험 틈, "칸 0개를 고친다." 대체 글)는 "PR 직전 리뷰"에서 보류한 것과 같은 까닭이라 PR에 코멘트로 까닭을 남기고 "다음"에 둔다.
- 확인함(CodeRabbit Minor, 변이 표 1·2의 표지). 표지는 위치(`파일:줄:열`)가 아니라 고른 단언의 머리 줄(`AssertionError: …`)이고 `mutate.py --check`가 시험 파일에서 글자 그대로 찾는다. 처음 돌렸을 때 모두 기대대로 빨간 것을 이미 봤고(위 "변이 확인"), 다른 단언이 같은 문구를 내는지는 이번에 다시 보지 않았다. 코멘트로 알린다.

반영으로 새로 쓴 사실 문장(밀 주장): '옛 정규식 `trimLikeServer`는 글 한가운데에 공백이 길게 이어지면 제곱으로 느려진다(4만 자 1.3초, 8만 자 5.3초를 스크래치 스크립트로 손으로 쟀다)', '`new URL` 이 던지는 주소는 `http://[` 꼴이고, 던져도 jsdom은 시험을 빨갛게 하지 않고 창의 error 이벤트로 알린다(변이 26의 첫 실행으로 봤다)', '"고지 전문은 비울 수 없다"는 담을 때만 맞는다(`widget-admin/src/widget_admin/site_rules.py`의 `_notice_full(…, required=portal, …)`을 읽었다. 글이 너무 길거나 형식이 틀렸다는 오류는 `required`와 상관없이 난다)'.

## 변이 확인

`.scratch/portal-admin/probes/site_failure_mutations.toml`(변이 스물여섯)을 더했다. 규칙 시험(`violations.test.ts`, `state.test.ts`, `address.test.ts`)과 화면 시험(`SitePage.failure/leave/signedout.test.tsx`)은 구현을 지은 뒤에 써서 빨강을 본 적이 없었다(`implement` 스킬). 대상은 칸을 고치면 그 칸의 오류만 지우기, 되돌리면 오류 지우기, 거절되면 첫 오류의 탭 고르기와 포커스, 칸으로 읽지 못하는 줄이 요청 실패로 보이기, 보이지 않는 칸의 오류 거르기, 주소 칸을 떠날 때의 검사, 저장 띠가 사라질 때의 포커스, 떠날 때 링크 거르기(조합 키, 새 탭)와 통과 표지와 브라우저 닫기 확인, 창의 Esc와 Tab, 문이 바뀜을 붙잡아 두는 것, 새로 읽지 못했을 때 바뀜을 버리지 않기다.

- 처음 돌린 열여덟은 모두 기대대로 빨갰다. 표지는 변이를 넣어 돌린 실패 출력에서 고른 단언의 머리 줄이나 위치(`파일:줄:열`)다. 어느 변이에도 나올 수 없는 임시 표지를 넣은 스크래치 사본으로 도구가 내는 실패 출력을 먼저 읽어 골랐다(세션이 손으로 쳤다).
- 열아홉째는 셀프 리뷰가 짚은 Major(새로 읽기가 실패해도 양식이 다시 선다)를 막은 변이다. 고치기 전의 시험은 이 길을 밟지 않았다. 변이를 손으로 한 번 넣어 출력(`Unable to find an accessible element with the role "textbox"`)을 본 뒤 표지를 정했고, `mutate.py … 19`가 기대대로 빨강이라고 알렸다.
- 시험 파일이 4줄 밀려 위치 표지를 옮긴 17·18번과, 08이 `state.ts`를 고쳐 원문이 0번이 된 07의 변이 표 셋(`site_edit_mutations.toml`의 1·2·4번. 아래 "커밋 시도")도 번호를 골라 돌렸고 모두 기대대로 빨강이었다. 4번은 08이 `state.test.ts`에 한 줄을 더해 위치 표지가 `31:80`에서 `32:80`으로 밀려 있었고, 처음에는 `!! 어긋남 — 표지 없음`으로 알려 고쳤다.
- 스무째는 PR 직전 리뷰가 짚은 틈(확인 창이 뜬 채 바뀜이 없어졌다가 다시 고치면 낡은 창이 뜬다)을 막은 변이다. 고치기 전에 새 시험이 `SitePage.leave.test.tsx:225:22`(마지막 단언)에서 빨간 것을 먼저 보고 표지를 정했다. `mutate.py … 20`이 기대대로 빨강이라고 알렸다(손으로 쳤다).
- 21~26째는 PR 봇의 첫 리뷰를 반영한 변이다(21 잠금, 22 "되돌리기" 막기, 23 "저장" 막기, 24 정규식 자르기, 25 담기를 끈 뒤의 고지 전문 오류, 26 깨진 링크). 표지는 어느 변이에도 나올 수 없는 임시 표지로 한 번 돌려 실패 출력에서 위치를 골랐다. 24는 처음 시험 입력이 약해 `기대 빨강, 결과 초록`으로 살아남았고(옛 정규식이 4만 자에서 1.5초 안에 끝났다), 입력을 글 한가운데의 공백 10만 자로 고친 뒤 빨강이었다. 26은 처음 시험이 통과하고 처리하지 않은 에러만 남아 `어긋남`으로 알렸고, 창의 error 이벤트를 단언하게 고친 뒤 빨강이었다. 변이 8(보이지 않는 칸의 오류 거르기)은 `visibleErrors`를 고쳐 원문이 0번이 되어, 새 원문으로 옮기고 번호를 골라 다시 돌려 기대대로 빨강이었다.
- 변이 표 둘 모두 `mutate.py --check`가 원문이 한 번씩이라고 알렸다(07의 표 11, 08의 표 26. 08의 표는 26째를 더한 뒤에도 쳤다).
- 전체 표를 한 번에 돌린 실행은 없다. 중재 세션이 순서를 쥐어 번호를 골라 돌렸다. 17·18·19와 07의 1·2·4, 그리고 8·21~26을 번호로 돌렸고, 나머지(1~16번)는 처음 돌린 열여덟에서 빨강을 본 뒤 코드를 건드린 곳이 없는 것으로 읽었으나 다시 돌려 보지는 않았다.

## 확인한 것

아래는 이 PC에서 손으로 친 명령의 결과다. 셀프 리뷰 반영(새로 읽기, 주소 주석, 접근성, 서식)을 마친 뒤의 것을 적는다.

- `pnpm -C web exec vitest run apps/widget-admin-ui/components/pages/SitePage.failure.test.tsx`: 10건 통과. `SitePage.signedout.test.tsx`와 `lib/site-form`을 함께 친 실행은 6 파일 148건 통과.
- `pnpm -C web exec prettier --check`와 `eslint`(바뀐 파일 열 개): 서식과 린트 모두 문제 없음. `pnpm -C web run typecheck`: 종료 0.
- 사진 비교: 위젯 관리 화면 정답에 새 파일 12장(저장 실패, 충돌, 떠날 때의 확인 창 × 폭 둘 × 모드 둘)을 `:update`로 더했고 기존 정답은 바뀌지 않았다. 갱신 뒤 비교 실행은 62건 통과, 2.2분이었다. 사진 몇 장은 열어 보았으나 12장을 모두 열어 보지는 않았다.
- e2e: `e2e/site-save.e2e.ts`는 새 시험 둘을 더해 통과했다(파일 하나로 쳤다). 앱 전체 e2e(`pnpm -C web/apps/widget-admin-ui exec playwright test`)는 중재 세션의 순서를 받아 한 번 쳤고 11건 통과, 1.1분이었다(셀프 리뷰 반영을 마친 뒤의 코드다). 중간에 순서가 엇갈려 한 번 시작했다가 바로 멈춘 실행이 있고, 그 결과는 쓰지 않았다.
- 봇 첫 리뷰 반영 뒤(위 "PR 봇의 첫 리뷰"): `pnpm -C web exec vitest run apps/widget-admin-ui`(앱 전체, 종료 0), 바뀐 파일의 `prettier --write`와 `eslint --max-warnings 0`(종료 0), `pnpm -C web/apps/widget-admin-ui exec tsc --noEmit`(종료 0), `mutate.py --check`(원문 한 번씩). 전체 `run_checks.py`는 커밋의 pre-commit으로 갈음한다. e2e와 사진 비교는 다시 치지 않았다. 이번 반영은 읽는 동안에만 단추의 속성과 "새로 불러오기"의 불러오는 중 표시를 바꾸고, 읽지 않는 평소 상태의 모양(사진이 찍은 상태)은 그대로다. 그 판단은 코드를 읽어 한 것이지 사진 비교를 돌려 확인한 것이 아니다. CI의 `visual` 잡이 본다.
- `uv run python tools/plan_table.py --check`: 종료 0. 티켓을 `done`으로 바꿨고 `.scratch/plan.md`는 바뀌지 않았다(포털 관리 기능에 아직 열린 티켓이 있다).
- `uv run python tools/sibling_overlap.py`: 번호 겹침과 함께 고친 파일 없음. `git fetch origin` 뒤 `origin/dev`는 `754a3be4` 그대로여서 rebase하지 않았다.
- 파이썬: `tests/widget_admin/test_address.py`(`READERS`에 화면이 든다)와 사례 표는 첫 커밋 시도의 `pytest`가 통과했다(아래).

## 커밋 시도

중재 세션이 순서를 쥐고 있어, 전체 검사(`run_checks.py`)를 두 번 시작했다가 안내에 따라 중단했다. 첫 번째는 중재 세션이 끝냈고 두 번째는 안내를 받자마자 내가 멈췄다. 두 번 모두 결과를 근거로 쓰지 않았다. "[커밋 시작]"을 받아 친 첫 커밋의 pre-commit은 `ruff` 둘, `check-notes`, `check-ticket`, `lint-imports`, `zizmor`, `check-instructions`, `check-type-escapes`, `pyright` 둘(61.5·63.1초), `run-hooks`(83.3초), `web-verify`(449.7초), `pytest`(871.0초), 마크다운 표, 줄 구분 문자, 따옴표 인용이 모두 `Passed`였고, 마지막 `mutation tables`(`check-mutations`) 하나만 빨갰다. 08이 `state.ts`의 줄 모양을 바꾸자 07의 변이 표 `site_edit_mutations.toml`의 원문 셋이 0번이 됐다는 알림이었다("부모 판에서 맞던 원문을 이 커밋이 깼다"). 원문 셋을 현재 `state.ts`의 같은 코드로 고치고(뜻은 그대로) 위의 "변이 확인"대로 `mutate.py`를 번호를 골라 손으로 다시 돌려 확인했다. 건너뛴 검사는 없다. 두 번째 커밋의 결과는 커밋 뒤 PR 본문에 적는다(이 일지가 그 커밋에 들어가므로 결과를 미리 적을 수 없다).

PR 봇 첫 리뷰 반영 커밋의 첫 시도도 "[커밋 시작]"을 받아 전체 pre-commit을 한 번 돌렸고 실패했다. `pyright` 둘(60.5·60.8초), `run-hooks`(79.5초), `web-verify`(421.1초)는 `Passed`였고 `pytest`(763.5초)는 9992건 통과에 1건 실패, `check-mutations`가 빨갰다. 실패 둘의 까닭이 다르다.
- `tests/tools/test_probe_kit.py::test_배출은_줄이_계속_와도_제한_시간에_끝난다`(`assert lines`, 0.5초 안에 자식이 첫 줄을 내야 한다). 이번 변경은 파이썬을 건드리지 않았고 그 파일만 혼자 다시 돌리면 통과했다(종료 0). 다른 세션이 함께 돌아 부하가 큰 때의 시간 시험이다. 0306이 받아들인 종류(부하에서만 빨간 시간 시험)라 새 항목은 쓰지 않고 이 일지에만 적는다.
- `check-mutations`: 이번에 고친 `SaveBar.tsx`의 한 줄(`disabled={saving}` → `disabled={saving || reloading}`)을 07의 변이 표 `site_edit_mutations.toml`의 9번이 원문으로 가리켰다. 08의 표만 `--check`했고 그 표는 다른 표의 변이를 보지 않아 놓쳤다. 스테이지한 뒤 `mutate.py --staged`(훅이 쓰는 명령, 고친 파일을 가리키는 다른 표의 변이까지 본다)를 치는 것이 맞다. 원문을 현재 코드로 옮기고 9번을 번호로 돌려 기대대로 빨강을 봤다. 이때 그 변이의 위치 표지(`SitePage.test.tsx:460:58`)가 실제 실패 위치(`445:58`)와 이미 달랐다. 그 시험 파일은 이번 변경에 없고, 표지를 실제 위치로 고쳤다. 고친 뒤 `mutate.py --staged`는 표 2개, 다른 표의 변이 0, 문제 0이었다.
둘째 시도의 결과는 커밋 뒤 PR 코멘트에 적는다.

## 회고

후보 셋: 승인 1, 기각 2, 넘김 0. 넘긴 것이 없어 사용자에게 묻지 않았다. 셋째 후보는 이 회고를 쓴 뒤 PR 직전 리뷰에서 나와 아래 3에 더했다.

1. **승인(회차를 더함).** 첫 커밋의 pre-commit이 몇 초짜리 변이 표 검사를 `web-verify`와 `pytest` 약 25분 뒤에야 돌려, 07의 낡은 표 원문 때문에 빨개질 커밋도 그 시간을 쓴 뒤에 멈췄다. 사건은 위 "커밋 시도"의 첫 시도다(`mutate.py --check`는 몇 초에 같은 문제를 알릴 수 있었는데 커밋 전에 치지 않았다). 층은 `.pre-commit-config.yaml`의 훅 순서로 이미 처방돼 있다. 같은 일을 다룬 열린 항목 `precommit-cheap-checks-after-slow`(`queue_open_rows.py --search`로 찾았다)가 있어 새 항목을 쓰지 않고 그 승인 줄에 6회차와 이 일지의 파일명을 더했다. 5회차를 넘겨 chore가 반영할 몫이다. 4회차(widget-login-state 07)와 같은 꼴이다. 같은 세션의 PR 봇 첫 리뷰 반영 커밋에서 같은 일이 한 번 더 났다. 위 "커밋 시도"의 둘째 시도다(`SaveBar` 한 줄을 고쳐 07의 변이 표 원문 하나가 0번이 됐고 `web-verify`와 `pytest`가 끝난 뒤에야 `check-mutations`가 막았다). 그래서 이 항목은 7회차가 됐다(승인 줄에 더했다).
2. **기각.** 셀프 리뷰 표준 축이 `SitePage.reload()`가 swr `mutate()`의 반환값으로 성공을 가린 Major를 잡았다. 리뷰가 잡도록 둔 기준이고 리뷰가 제 몫을 한 것이라 회차로 세지 않는다. 검사로 옮길 수 있는 꼴이 아니고(swr 소스를 읽어야 아는 사실) 표준에 더할 새 판단 기준도 아니다.

3. **기각.** 셀프 리뷰에서 "보이지 않는 U+FEFF를 이스케이프로 바꿨다"고 적었지만 이 도구의 Edit가 `﻿`를 실제 보이지 않는 글자로 바꿔 넣어 시험에 글자 `FEFF`가 남았고, PR 직전 리뷰가 잡았다. 리뷰가 제 몫을 한 것이고 사건이 하나라 새 검사나 지침을 더하지 않는다(더하는 기준은 같은 실수의 다섯 번째이거나 손상 한 번). 도구의 특성은 위 "PR 직전 리뷰"에 `od -c`로 본 사실만 남긴다. 같은 일이 되풀이되면 그때 회차를 센다.

만료할 항목은 `tools/queue_open_rows.py`에서 없었다.

## 다음

- 뒤로 넘긴 일: 새로 불러오기가 실패했을 때 운영자에게 보이는 표시(읽는 동안 단추를 막고 실패 글 한 줄, 10줄쯤)는 이 티켓의 수용 기준 밖이라 하지 않았다. PR 직전 리뷰의 보류 가운데 `leave()`의 `passing` 되돌리기, `new URL` 예외, `_top`·`_parent`·SVG 링크, 떨어진 링크의 `click()`도 이 화면에 해당하는 링크나 재현이 없어 두었다(위 "PR 직전 리뷰").
- 커밋 뒤 PR(`dev`로)을 열고 PR 본문에 아래를 적는다: 뒤로 가기 단추는 막지 않는다(티켓 08 끝 메모), 화면의 주소 판정과 서버가 갈리는 입력 셋(같은 메모), `unverified`에서도 화면을 지키는 동작, 07에서 이어받은 Minor(`ChoiceCards`·`CheckField`·`RadioGroup`의 `cursor-pointer`와 hover가 저장하는 동안에도 남는다. 값은 막혀 있어 동작은 맞고 모양만이다)와 고정폭 칸 미반영, 시험 틈(`Dialog`의 Esc 포커스 밖과 막 누름, leaveGuard의 내려받기 링크). 첫 `@coderabbitai review` 코멘트, `get_status`, 봇 회차, 병합은 `merge.md`의 "워크트리에서 병합할 때"를 따른다.
- PR 봇 첫 리뷰에서 보류한 것: 저장 성공 뒤에도 `OperatorScreen`이 `unverified`를 쥘 수 있다는 지적(로그인 질의를 저장 성공 때 다시 확인한다. 07이 만든 `hooks/unsaved`와 `api/operator/session.ts`에 닿아 이 티켓 밖이다), `leave()`의 `passing` 되돌리기, 화면 쪽에서 서버와 갈리는 주소 셋을 고정하는 시험, `Dialog`의 Esc·뒷배경 누름과 `leaveGuard`의 내려받기·같은 주소 링크 시험 틈, "칸 0개를 고친다." 대체 글. 까닭은 PR 코멘트에 남긴다.
- 티켓 11이 같은 화면의 사진 정답을 건드리므로 08이 병합된 뒤에 간다.
- 회차 5 이상인 열린 항목 가운데 이 세션이 더한 `precommit-cheap-checks-after-slow`(6회차)는 chore가 반영할 몫이다.

## 인계 (커밋 뒤)

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `커밋 뒤` 경계(커밋 `0f56299a`, 푸시 전, PR 없음)에 와서 새 세션에 넘긴다. 이 세션의 제목은 넘기기 전 `feature/08-save-failures-and-leaving-with-changes`였다. 사용자의 새 정정이나 방향 전환은 없었다. 중재 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`, 제목 "커밋 실패 중재 처리")이 무거운 실행의 순서를 쥐고 있어 이 브랜치에서 전체 pre-commit이나 전체 변이가 다시 필요하면 그 세션에 `SendMessage`로 차례를 청한다.

```
다음 작업: .scratch/portal-admin/issues/08-save-failures-and-leaving-with-changes.md. 사이트 화면의 저장 실패 표시와 바뀐 채 떠날 때의 확인을 커밋(0f56299a)까지 마쳤고, 푸시와 PR 열기부터 병합까지 남았다
다음 단계: PR 반영·병합
어디서: 새 세션. 이 세션이 워크트리에 있고 브랜치가 이미 있으므로 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: .claude/skills/implement/SKILL.md 를 Read로 열어 그대로 따른다. 인자는 .scratch/portal-admin/issues/08-save-failures-and-leaving-with-changes.md 이고, 구현·리뷰·커밋은 끝났으니 일지의 "인계"와 "다음"부터 이어 푸시, PR, 봇 회차, 병합을 한다
브랜치: feature/08-save-failures-and-leaving-with-changes
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-17-1220-site-save-failures-and-leaving.md 의 "다음"과 "셀프 리뷰" 절(PR 본문에 적을 남긴 것)
이어받을 상태: 인계: 커밋 뒤. docs/journal/2026-12-17-1220-site-save-failures-and-leaving.md. 커밋 0f56299a가 pre-commit 전체를 통과했고 푸시와 PR은 아직 없다. 워크트리의 커밋하지 않은 변경은 이 일지의 "인계" 절 하나뿐이다. PR 본문에 적을 것(뒤로 가기 미지원, 화면과 서버가 갈리는 주소 입력 셋, unverified에서도 화면을 지킴, 07에서 이어받은 Minor, 시험 틈)은 일지 "다음" 절에 있고 첫 pre-commit 시도에서 07의 변이 표 원문이 깨졌던 일도 PR 본문에 정직하게 적는다. PR을 연 뒤 첫 @coderabbitai review 코멘트는 새 세션이 남긴다. 병합은 워크트리 사본의 next-session merge.md "워크트리에서 병합할 때"를 Read로 열어 사용자에게 묻지 않고 따른다. 티켓 11이 같은 화면의 사진 정답을 건드리므로 08이 병합된 뒤에 간다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-17T04:32Z

인계 못함 커밋 뒤. `tools/open_session.ps1 -Action send`를 세 번 돌렸고(사용자가 두 번 다시 시도를 청했다) 세 번 모두 `page=` 뒤 "새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다"는 오류로 보내기 전에 멈췄다(세 번째는 `stale=1`도 떴다). 새 세션은 생기지 않았다(`list_sessions`로 봤다). 컨텍스트 압축 직후라 여유가 있어 이 세션이 제목을 `feature/08-save-failures-and-leaving-with-changes`로 되돌리고 푸시와 PR, 봇 회차, 병합을 잇는다. 새 세션 화면에 지시문이 보내지지 않은 채 남아 있을 수 있어 사용자에게 보내지 말라고 알린다.
