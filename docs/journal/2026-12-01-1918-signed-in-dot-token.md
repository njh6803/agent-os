# 2026-12-01 로그인 확인 점(형광 초록 점)의 쓰임새 토큰 (widget-login-state 05)

세션 제목: `feature/05-signed-in-dot-token`. 모델 Sonnet 5.5 / high. 브랜치 `feature/05-signed-in-dot-token`, 워크트리 `signed-in-dot-token`. 티켓 `.scratch/widget-login-state/issues/05-signed-in-dot-token.md`.

## 사용자 프롬프트 원문

> 사용자: .claude/skills/implement/SKILL.md 를 읽어 그대로 따른다. 이 세션을 연 저장소는 `C:\project\agent`이고 작업 폴더가 그곳이 아니면 따르지 말고 알린다. 스킬의 인자는 이 줄의 '인자:' 뒤부터 메시지 끝까지다. 인자: .scratch/widget-login-state/issues/05-signed-in-dot-token.md
>
> 다음 작업: .scratch/widget-login-state/issues/05-signed-in-dot-token.md. 디자인 시스템에 로그인 확인 점(형광 초록 점)의 쓰임새 토큰을 더한다
> 다음 단계: 구현
> 어디서: 새 세션. 나란히 여는 3 중 3. 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 signed-in-dot-token)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
> 시작 프롬프트: /implement .scratch/widget-login-state/issues/05-signed-in-dot-token.md
> 브랜치: feature/05-signed-in-dot-token
> 모델: Sonnet 5.5 / high
> 읽을 것: docs/journal/2026-12-01-1630-widget-token-answer-shapes.md의 "다음". 나란히 도는 티켓은 .scratch/widget-login-state/issues/02-token-reuse-until-expiry.md와 03-widget-reads-site-settings.md
> 이어받을 상태: 없음. 01(토큰 답의 여섯 꼴과 까닭을 싣는 길)은 PR 673으로 dev에 병합됐다
> 확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. tidy-checkouts는 묶음의 첫 세션이 돈다. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
> 이번 요청 범위: PR과 병합까지

이 세션에서 사용자의 말은 위 한 건뿐이다. 이 줄 아래의 결정은 모두 이 세션이 티켓과 규칙 문서로 내렸다.

## 한 일

변경은 모두 커밋하지 않은 작업 트리에 있다(`git status`: 수정 9개, 미추적 1개). 티켓 Status는 `in-progress`다.

- 디자인 토큰 CSS(`web/packages/ui/src/styles/theme.css`): 쓰임새 토큰 `--signed-in-dot`(라이트는 원색 `--lime-500` `#1fe05a`, 다크는 `--lime-300` `#4dff85`, 테마 넷에서 같다), 색 유틸리티 `bg-signed-in-dot`(`--color-signed-in-dot`), 번짐 `shadow-signed-in-dot`(`0 0 4px var(--signed-in-dot)`)를 더했다. 명시 라이트 블록, 명시 다크 블록, `prefers-color-scheme: dark` 블록에 대응을 한 줄씩 두었다. 원색 둘은 테마와 상관없는 겹침 블록에 둔다. 쓰임새 토큰 수는 23개에서 24개로 늘었다.
- 명암비 모듈(`contrast.ts`): `SEMANTIC_TOKENS`에 `signed-in-dot`을 더하고, 점이 꾸밈이라 `CONTRAST_PAIRS`에 들지 않는다고 독스트링에 적었다.
- 판정 스토리(`DesignTokens.stories.tsx`): 새 스토리 `SignedInDot`(여덟 벌마다 명세 값과 맞댄다), Matrix의 개수 단언 24와 시스템 모드 단언, ShadowRoot의 점 표본을 더했다.
- 미디어 특성 테스트(`web/packages/ui/visual/media.visual.ts`): 시스템 라이트·다크마다 문서 뿌리와 shadow 호스트의 `--signed-in-dot`이 그 모드를 명시한 값과 같은지 본다.
- 규칙 문서 `.claude/rules/web-design.md`: "쓰는 법"의 그림자 규칙에 이 점 하나만의 예외를 적었고, "컴포넌트 공통"의 대응 사례 항목에 로그인 확인 점의 사례(SignedInDot, Matrix, 미디어 특성 테스트, ShadowRoot, 변이 표 위치)를 더했다.
- 디자인 에이전트 안내(`web/tools/sync-design-system/artifact-source/README.md`): 클래스 목록에 `bg-signed-in-dot shadow-signed-in-dot`, 색 변수 목록에 `--signed-in-dot`을 더했다.
- 도구 시험(`web/tools/sync-design-system/build.test.ts`, `main.test.ts`): 토큰 수를 새 값(색 101, 글자 3, 간격 7, 모서리 4, 합 115)으로 맞췄다.
- 변이 표 `.scratch/widget-login-state/probes/signed_in_dot_mutations.toml`(미추적, 변이 10개).

## 고치거나 번복한 것

- 사용 설명 줄이 길어 Prettier가 `var()` 줄을 쪼갰고, 도구 시험(`import.test.ts`)이 그 모양을 거부했다. 설명을 100칸 안으로 줄이고 긴 설명을 원색의 주석으로 옮겼다. 원색 이름은 처음에 다른 이름이었다가 `--lime-500`·`--lime-300`으로 바꿨다.
- 첫 변이 실행이 표지 `/system --signed-in-dot`을 거부했다. 시험 원문에 글자 그대로 있는 표지라서다. 받은 값이 든 문구 `nokcheong/system --signed-in-dot 가 light`로 바꿨다.
- 변이 4(ShadowRoot)는 처음 "명시 다크 대응을 지운다"였는데 결과가 초록이었다. 대응을 통째로 지우면 문서와 shadow 안의 점이 같은 라이트 값으로 함께 틀려 둘을 맞대는 ShadowRoot가 못 보기 때문이다. "다크 대응을 `:host` 없이 문서 쪽 선택자(`[data-mode="dark"]`)에만 둔다"로 바꿨더니 빨개졌다.
- 변이 10(사진 러너)의 표지 `--signed-in-dot`이 출력에 없었다(빨강은 맞았다). 받은 값 줄 `+   "#1fe05a",`로 바꿨다.

## 확인한 결과

근거의 종류: 아래는 모두 이 세션이 쳐서 출력을 읽은 명령의 결과다(변이는 `tools/mutate.py` 로그, 사진 비교는 `pnpm` 명령의 통과 줄 수, 정답 사진 불변은 `git status` 출력을 손으로 본 것, 전체는 `tools/run_checks.py` 로그의 끝). 어림은 없다.

- 변이: `tools/mutate.py`로 열 개 모두 기대대로 빨갰고(1~9는 `mut1.log`와 `mut4.log`, 10은 `mut10b.log`), `--check`는 원문이 한 번씩 있다고 알렸다. 돌린 뒤 `git status`에 변이가 남지 않았다.
- 사진 비교: `pnpm -C web visual` 143개, `visual:widget` 46개, `visual:admin` 194개가 모두 통과했다. 정답 사진 파일은 바뀌지 않았다(`git status`에 snapshots 변경 없음). 그래서 사진이 바뀐 까닭을 적을 일이 없다.
- 린트: `uv run ruff check .`와 `uv run ruff format --check .` 통과.
- 전체: `uv run python tools/run_checks.py`가 한 바퀴 모두 통과했다(pytest 1004.9초, web-verify 970.0초, pyright 둘, run-hooks 등). 그 뒤 코드는 고치지 않았다.

## 셀프 리뷰 (이어받은 세션)

이어받은 세션이 `code-review` 스킬대로 두 축을 서브에이전트로 돌렸다(기준점 `c3df48f6f`, 수정 9개, 미추적 2개, 커밋 0). 이어받기 전에 `/sync-design-system 확인`도 돌렸다. 아티팩트에는 웹 편집이 없었다(`check judge`의 결과 `clean`, `decide`의 결과 `continue`).

근거의 종류: 서브에이전트 둘의 지적은 이 세션이 `theme.css`(머리 주석, 뿌리 블록), `import.ts`(`translucent`는 알파 두 자리로 판정한다)와 `build.ts` 독스트링을 읽어 확인했다(코드를 읽은 것이고 `build.ts`의 묶는 동작은 독스트링으로만 봤다). 시험과 서식 결과는 이 세션이 친 명령의 출력이다. 변이 9의 실패 출력은 변이를 손으로 넣고 `vitest`를 쳐 그 로그를 읽은 것이다.

고친 것(모두 근거를 코드에서 열고 고쳤다):

- `theme.css` 머리 주석이 "반투명 `overlay` 일곱은 … 뿌리에 한 번"이라고만 적었는데 뿌리 블록에는 `lime` 둘도 든다. 머리 주석과 블록 위 주석을 "값이 테마마다 같은 원색(`overlay` 일곱과 `lime` 둘)"로 고쳤다. `build.ts`가 원색 가운데 한 선언을 여덟 벌이 나누는 것을 문자열 하나로 묶는 동작은 그대로이고 `build.test.ts`의 "반투명 7 개" 시험도 그대로 초록이다(`overlay-` 접두만 센다).
- `theme.css` 머리 주석의 "쓰임새의 이름은 디자인 파일 그대로"에 `signed-in-dot`이 예외라는 말을 더했다. `contrast.ts` 독스트링도 "마지막"을 "24번째"로 고치고 같은 예외를 적었다(23번째는 `shadow-color`다).
- `DesignTokens.stories.tsx` 머리 주석의 "쓰임새 토큰의 값은 디자인 파일과 맞대지 않는다"에 `SignedInDot`만 명세의 값과 맞댄다는 줄을 더했다.
- `media.visual.ts`의 상수 `PRIMARY`가 점까지 들어 이름이 거짓이라 `PRIMARY_AND_DOT`으로 바꿨다(쓰는 자리 셋).
- 변이 9의 `expect_output`이 `"background": "rgb(`라 번짐만 틀린 실패의 맞춤 줄에도 실렸다. 변이를 손으로 넣어 실패 출력을 보고 `-     "background": "rgb(`(틀린 기대 줄에만 붙는 `-` 표지)로 바꾼 뒤 변이 9를 다시 돌려 빨강을, `--check`로 원문 한 번씩을 확인했다.

남긴 것과 이유:

- 쓰임새 토큰 `signed-in-dot`의 선언 줄 설명(`tokens.json`의 설명 칸)은 "꾸밈이라 명암비 판정 대상이 아니다"까지만 담는다. 화면 읽기에서 숨기고 이름이나 "로그인됨"이 말한다는 까닭은 원색 `--lime-500`의 설명과 규칙 문서, 디자인 에이전트 안내에 있다. 늘려 보니 Prettier가 `var()` 줄을 쪼개고 `import.test.ts`가 그 모양을 거부했다(도구 시험 한 개 빨강을 보고 되돌렸다). 선언 줄의 폭 안에 들 수 없다.
- 번짐 `shadow-signed-in-dot`은 `@theme inline`의 그림자라 `tokens.json`에 오르지 않는다(`shadow-float`와 같다). 설명은 `theme.css`의 주석과 규칙 문서에 있다.
- `SIGNED_IN_DOT`이 `hex`와 `rgb`를 둘 다 적는 것과 점 마크업 클래스가 스토리 셋에 반복되는 것은 판단 항목(Duplicated Code, Primitive Obsession)이라 두었다. 값 하나를 바꾸면 스토리가 빨개져 어긋난 채 지나가지 않는다.
- 쓰임새 토큰 하나를 더하려면 파일 여럿을 맞추는 일(Shotgun Surgery)은 이 변경 전부터 있던 구조다.

카나리아: 이 PR이 규칙 문서 `.claude/rules/web-design.md`를 고쳐 `sibling_overlap`이 그 문서를 원천으로 든 명세 여덟을 알렸다. 사전 확인(`tools/canary.py --preflight`)은 다섯이 통과했고 셋(`web_design_artifact`, `web_design_colors`, `web_design_props_icon_card`)은 "원천에 카나리아가 없다"로 빨갛다. 그 셋의 문구가 기준 브랜치의 규칙 문서에도 없는 것을 Grep으로 보았다(`C:\project\agent\.claude\rules\web-design.md`에서 0건). 이 변경이 낸 실패가 아니라 이미 낡은 명세다. 이 PR이 덧붙인 항목(컴포넌트 공통의 대응 사례)을 겨누는 `web_design_rule_userevent_and_overrides.toml`은 실제 회차를 돌려 통과 4(실험군 3/3, 대조군 1/1)였고 명세의 `# 최신 결과:` 줄을 갱신했다. 낡은 셋은 이 PR이 고치지 않는다.

다시 돌린 것: `pnpm -C web exec prettier --check`(고친 네 파일 통과), `pnpm -C web exec vitest run tools/sync-design-system`(15개 파일 507개 통과), 판정 스토리 `DesignTokens.stories.tsx`(9개 통과). 나머지 검증 명령은 커밋의 pre-commit 결과로 갈음한다.

## 아직 안 한 것

- 커밋 뒤의 PR, 봇 회차, 병합.
- 티켓의 다섯째 체크박스(`/sync-design-system 올리기`)는 이 PR 밖이다. 올리기는 `upload.md` 1이 "입력을 바꾼 PR이 기준 브랜치에 병합된 뒤 `origin/<기준 브랜치>`를 분리 HEAD로 체크아웃한 깨끗한 작업 트리"에서 하라고 정하고, 사용자 계정의 아티팩트에 보내는 일이라 이번 요청 범위(PR과 병합까지)에도 들지 않는다. 선례는 `docs/journal/2026-11-14-0041-04-markdown-card-renders-on-react-18.md`이고 거기서는 그 체크박스를 `[ ]`로 두고 `(병합 뒤, 이 PR 밖. 올리기 세션이 한다)`를 붙였다. 이 티켓도 같게 한다. 이 PR이 `.claude/rules/web-design.md`와 `artifact-source/README.md`를 바꿨으므로 병합 뒤 올리기가 필요하다는 것을 병합 뒤 보고와 일지의 "다음"에 적는다.
- 이 티켓이 기능 `widget-login-state`의 마지막 열린 티켓이 아니면(04·06·07 등이 남아 있다) 기능 계획의 `**끝:**` 줄과 기능 단락은 더하지 않는다. 닫기 전에 `.scratch/widget-login-state/plan.md`와 티켓 상태를 본다.

## 이 세션의 제목

세션 제목은 인계 때 `feature/05-signed-in-dot-token (인계함)`으로 바꿨다(바꾸기 전 제목은 `feature/05-signed-in-dot-token`).

open-session을 부른다 2026-12-01T10:19:52Z

## 두 번째 세션(커밋 뒤 인계)

사용자의 말은 이 세션에서도 위 `사용자 프롬프트 원문`의 인계 지시문 한 건뿐이다(`/implement`로 이 티켓을 이어받고, 범위는 PR과 병합까지). 이 세션은 `tidy-checkouts`(루트는 이미 `origin/dev`와 같은 커밋이라 당길 것이 없었고 지울 워크트리도 없었으며 휴지통의 `node_modules` 하나만 비웠다), `/sync-design-system 확인`(웹 편집 없음), 셀프 리뷰와 반영, 티켓 done, 카나리아 한 건, 커밋을 했다. 커밋 `d30ae2d45`가 pre-commit(전체 검사 러너, 600초를 넘겨 백그라운드로 돌아 종료 코드 0)을 통과했다. 푸시와 PR은 아직 없다.

컨텍스트가 인계 문턱을 넘은 채 `커밋 뒤` 경계에 와서 `handoff.md`대로 새 세션에 넘긴다. 이 세션의 제목은 `feature/05-signed-in-dot-token (인계함)`으로 바꾼다(바꾸기 전 제목은 `feature/05-signed-in-dot-token`).

남은 일: 푸시, PR 열기, 봇 회차, 병합(`merge.md`의 "워크트리에서 병합할 때"), 병합 뒤 일지의 `## 다음`(올리기 세션이 필요하다는 것 포함)과 회고.

open-session을 부른다 2026-12-01T10:55:30Z

## 세 번째 세션(PR 직전 리뷰, PR, 병합)

사용자의 말은 이 세션에서도 위 인계 지시문 한 건뿐이다(범위는 PR과 병합까지). 이 세션은 인계 뒤 일지 변경을 커밋 `958cbb8c3`으로 넣었고(pre-commit 통과), `origin/dev`의 새 커밋 하나(`9aa780e08`, 백업 설계 문서)를 합쳤으며(충돌 없음, `sibling_overlap` 겹침 없음, `plan_table --check` 통과), PR 직전 `coderabbit-review` 서브에이전트를 돌렸다.

PR 직전 리뷰: CodeRabbit CLI 0.7.5가 `coderabbit review --agent --include-untracked --base origin/dev`로 열두 파일을 끝까지 돌았고(`review_completed`, 종료 코드 0) 지적은 0건이다. `Seat: not assigned`, `Plan: Free`였지만 리뷰가 끝까지 돌았으므로 CLI 축은 유효하다. 서브에이전트가 CLI와 별개로 토큰 개수(쓰임새 24, 색 98에서 101, 전체 112에서 115, 한도 시험의 filler 503에서 500·502에서 499)가 서로 맞는지 diff로 읽어 보았고 어긋남이 없었다. 근거의 종류: CLI 결과와 diff 읽기는 서브에이전트의 보고이고 이 세션이 다시 치지 않았다.

## 병합 전 봇 회차

근거의 종류: 아래는 이 세션이 `gh api`와 `tools/wait_ci.py` 출력에서 읽은 것이다.

- PR 675(`feature/05-signed-in-dot-token` → `dev`)를 열었고 `@coderabbitai review`를 남겼다. 머리 `f7b846b`의 검사가 모두 통과했다(`python`, `web`, `verify`, `visual`, `e2e` 넷, `ticket`, `claude-review`. `llm`은 SKIPPED).
- claude-review는 "지적 없음"이라 답했다(경계, 유지보수성, 느낌표 셋 다 문제 없음). CodeRabbit은 무료 리뷰 한도로 리뷰하지 않았다(`Review rate limited`, 38분 뒤에 다시 가능). 그래서 CodeRabbit 회차는 세지 않았다. PR 직전 CLI 리뷰는 지적 0건이었다(위 절).
- 반영할 지적이 없어 코드는 고치지 않았다.

## 회고

후보 둘, 승인 둘(둘 다 대기열의 열린 항목에 회차를 더함), 기각 둘, 넘김 0. 근거의 종류: 아래는 이 세션이 `tools/queue_open_rows.py`와 대기열 항목 파일을 읽어 판정한 것이다. 사건은 일지와 이 세션이 본 출력에서 가져왔다.

- **승인: 문서만 바꾼 커밋의 pre-commit이 Bash의 600초를 넘긴다.** 사건은 일지만 바꾼 커밋 `958cbb8c3`이 백그라운드로 넘어간 것이다. 열린 항목 `docs-only-commit-precommit-slow-again`의 31회차로 더했다(`**승인:**` 줄). 반영은 그 항목의 chore가 한다.
- **승인: 규칙 문서를 고친 PR마다 카나리아 명세 셋이 낡은 채 빨갛다.** 사건은 사전 확인에서 `web_design_artifact`, `web_design_colors`, `web_design_props_icon_card`가 다시 "원천에 카나리아가 없다"로 빨간 것이다. 열린 항목 `stale-web-design-canaries`의 4회차로 더했다. 다섯 번째에 검사로 올리는 길이 그 항목에 적혀 있다. 이 PR은 셋을 고치지 않았다.
- **기각: 인계 지시문이 PR 직전 `coderabbit-review`를 "남은 일"에 적지 않았다.** 이 세션이 PR 템플릿의 체크리스트에서 그것을 보고 PR을 열기 전에 돌렸다. 이미 있는 PR 템플릿 항목이 그 자리에서 알린 것이다.
- **기각: 푸시 훅이 "dev보다 한 커밋 뒤처졌다"며 막았다.** 규약대로 `git merge origin/dev`로 풀었다(충돌 없음). 이미 있는 훅이 그 자리에서 막은 것이다.

대기열 만료는 `uv run python tools/queue_open_rows.py`(루트와 `--ref origin/dev` 둘)가 "만료할 항목(없음)"이라 닫을 것이 없었다.

## 다음

이 PR(675)이 병합되면 이 티켓의 코드 몫은 끝난다. 남은 것은 아래다.

- **올리기 세션 필요**(티켓의 다섯째 체크박스, `[ ]`로 남겼다). 이 PR이 `.claude/rules/web-design.md`와 `web/tools/sync-design-system/artifact-source/README.md`, `web/packages/ui`를 바꿨으므로 디자인 시스템 아티팩트에 `/sync-design-system 올리기`가 필요하다. `upload.md` 1이 "입력을 바꾼 PR이 기준 브랜치에 병합된 뒤 `origin/<기준 브랜치>`를 분리 HEAD로 체크아웃한 깨끗한 작업 트리"에서 하라고 정했고 사용자 계정의 아티팩트에 보내는 일이라, 지금 이 요청 범위(PR과 병합까지)에 들지 않았다.
- 기능 `widget-login-state`에 열린 티켓이 남아 있어(02, 03, 04, 06~) 이 PR은 기능 계획의 `**끝:**` 줄과 기능 단락을 더하지 않았다.
- 카나리아 명세 셋이 낡았다는 것은 대기열 `stale-web-design-canaries`가 센다. 이 PR은 고치지 않았다.
