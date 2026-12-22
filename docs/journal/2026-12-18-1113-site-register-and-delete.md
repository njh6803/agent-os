# 2026-12-18 (11:13) 위젯 관리 화면에 사이트 등록과 지우기를 더한다 (portal-admin 티켓 09)

브랜치 `feature/09-site-register-and-delete`, 워크트리 `.claude/worktrees/09-site-register-and-delete`. 모델 Sonnet 5.5. 한 세션이 컨텍스트 압축을 한 번 거치며 구현부터 검증까지 했다.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: `.claude/skills/implement/SKILL.md` 를 읽어 그대로 따른다. … 인자: .scratch/portal-admin/issues/09-site-register-and-delete.md

다음 작업은 "사이트를 등록하고 지우는 화면을 더한다. 등록 화면의 양식 옆에도 11이 만든 미리보기를 붙인다(수용 기준 26번째 줄)"였고, 범위는 "PR과 병합까지"다. 지시문이 정한 것은 둘이다. PR 735가 뒤로 넘긴 일(입력 짓기를 위젯과 공유, 좁은 폭 창의 포커스, 디자인과 다른 두 곳)은 이 티켓의 수용 기준이 아니라 하지 않는다. 무거운 실행(전체 pre-commit, e2e, 사진 정답 갱신)은 중재 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`)에 슬롯을 청해서 한다. 사용자의 정정이나 방향 전환은 없었다.

## 한 일

- **공유 패키지 `web/packages/portal-policy`.** 익명 식별자 쿠키의 날 수(`COOKIE_LIFETIME_DAYS = 30`)와 그 수로 짓는 고지 전문의 처음 값(`initialNoticeFull(days)`, 세 문단)을 한 곳에 둔다. 위젯 테스트 페이지의 `server/cookie-policy.ts`는 지우고 `anonymous-cookie.ts`가 패키지에서 읽는다(앱에 사본을 남기지 않았다). `deploy/images/{admin,portal,widget,widget-admin-ui}.Dockerfile`에 패키지의 `package.json` 복사 줄을 더했고 portal 이미지는 소스도 복사한다. `README.md`의 구조와 `docs/constitution/tech.md`에 새 패키지를 적었다. 사진 비교 컨테이너가 잇는 목록(`web/tools/visual.ts`와 그 시험)에도 더했다.
- **등록 화면(`/new`).** 사이트 화면과 같은 탭 짜임이다. 사이트 이름이 양식의 첫 칸(`SiteForm.name`)으로 들어가 쓸 수 있고, 저장 띠는 "새 사이트 / 취소 / 등록"이다. 이름의 꼴이 아니면 영문 소문자로 시작하는 2~63자라는 글, 이미 있으면 "이 이름의 사이트가 이미 있다."가 그 칸 아래에 선다. 담기가 켜져 있고 신원 확인은 익명이며 고지 전문에 처음 값이 들어 있다. 담기를 끌 때는 그 칸을 건드리지 않고, 켤 때 칸이 비어 있으면(등록 화면에서든 이미 등록한 사이트에서든) 처음 값을 넣는다. 등록하면 `/sites/<이름>`으로 가고, 서버가 돌려준 사이트를 읽기 캐시에 넣어 곧바로 열린다.
- **미리보기.** 등록 화면에도 양식 옆의 미리보기가 붙는다. 위젯의 이름과 에이전트가 모두 비어 있으면 위젯 머리에 흐린 "위젯의 이름"이 선다(`@agent-os/widget-ui`의 `TopBar`에 선택 prop `headingPlaceholder`를 더했다).
- **지우기.** 사이트 화면의 더 보기 메뉴에 "사이트 지우기"가 선다. 이 메뉴는 이제 어느 폭에서나 서고, 위젯 테스트 페이지에서 열기는 좁은 폭에서만 메뉴 안에 든다(숨긴 항목은 메뉴의 첫 포커스와 방향 키가 건너뛴다). 확인 창은 화면이 읽은 저장 번호와 함께 지우고 사이트 목록으로 간다. 저장하지 않은 바뀜이 있어도 지울 수 있다. 지워지지 않으면 창을 닫지 않고 단추 위에 까닭을 한 줄로 보인다. 저장 번호가 다르면 "지우기"를 끄고 "취소"만 남긴다. 이미 없는 사이트(404)는 지운 것으로 읽는다. 바라던 결과가 서 있고, 실패로 읽으면 운영자가 다시 눌러도 끝나지 않기 때문이다.

## 확인한 것

- 앱·패키지 시험(위젯 관리 화면, 위젯 화면 부품, 방침 패키지): 60파일 1101건 통과. 스토리(넓은 폭, 좁은 폭) 14파일 92건 통과.
- `pnpm -C web verify`: 263파일, 4919건 통과, 1건 skip, 종료 코드 0. 첫 판은 Prettier가 여섯 파일의 서식을 짚어 `prettier --write`로 맞췄고, 둘째 판은 `web/tools/visual.test.ts`가 위젯 관리 화면의 작업공간 링크 목록에 `@agent-os/portal-policy`가 없다고 빨갰다. 구현(`visual.ts`)은 `package.json`의 의존성에서 목록을 계산해 이미 맞았고 시험이 옛 목록을 적어 두고 있어서, 시험의 기대 목록과 `visual.ts`의 설명 주석을 갱신했다.
- 사진 비교: `visual:widget-admin:update`로 정답을 다시 만들었다(종료 0, 88건). 바뀐 것은 사이트 화면의 넓은 폭(1280) 사진 27장으로, 머리 오른쪽에 더 보기 단추가 새로 보이기 때문이다(좁은 폭은 이미 있어 그대로). 새 사진은 등록 화면(`NewSitePage`의 첫 화면 라이트·다크, 고지 탭)과 지우기 확인 창(`SitePage--deleting`)이다. 새 사진 가운데 Read 도구로 그림을 열어 본 것은 등록 첫 화면과 지우기 확인 창의 1280 라이트 두 장뿐이다(나머지는 열지 않았다). 그 두 장에서 양식 옆 미리보기의 머리 글, 저장 띠의 글("새 사이트 / 취소 / 등록"), 확인 창 제목의 고정폭 사이트 이름, "취소"의 포커스 링이 보였다. 미리보기 머리의 "위젯의 이름"이 흐린 색으로 칠해졌는지는 그림에서 가르지 못했다(색은 `lib/preview/screen.test.ts`의 자리표시자 시험과 `TopBar`의 `text-text-muted` 클래스를 코드로 읽었을 뿐 계산값으로 재지 않았다). `visual:widget`은 112건이 정답과 같아 위젯 앱의 사진은 바뀌지 않았다.
- 중재 세션의 슬롯 안에서(모두 손으로 쳤다, 명령은 각 줄의 것): `docker build -f deploy/images/portal.Dockerfile … web`이 종료 0이고 이미지 안에 `/app/web/packages/portal-policy`가 있었다(`find`로 봤고 시험 이미지는 지웠다). `pnpm -C web/apps/widget-admin-ui exec playwright test` 11건 통과(1.2분). `pnpm -C web/apps/portal exec playwright test` 52건 통과(1.4분). `uv run --env-file ../../../.env pytest -m llm_portal -q` 1건 통과(83.6초, LLM 토큰 합계 6,997, 입력 6,925, 출력 72, 트레이스 1개, 모델 호출 2건). `pnpm -C web/packages/e2e-standalone exec playwright test` 37건 통과(12.5분), 끝난 뒤 남은 컨테이너가 없었다.
- ruff: `uv run ruff check .`와 `uv run ruff format --check .`가 통과했다(손으로 쳤다. 파이썬 파일은 바꾸지 않았다).
- 아직 하지 않은 것: 셀프 리뷰(`/code-review`), 티켓 체크와 `done`, `tools/plan_table.py`, 커밋, 커밋이 부르는 전체 pre-commit(pytest, pyright, lint-imports 등. 이 변경이 파이썬을 건드리지 않았어도 갈음되는 검사는 그 결과로만 닫는다). 변이 표(`tools/mutate.py`)는 만들지 않았다. 지우기 시험은 구현 전에 18건이 빨간 것을 봤고(손으로 쳤다) 등록 화면 시험도 구현에 앞서 썼지만, 등록 쪽의 빨강을 단언마다 본 기록은 이 세션의 요약에 남지 않았다.

## 셀프 리뷰

범위: 고정점은 `origin/dev`의 merge-base `69acf934`이고 수정 파일 62개, 커밋 0개, 미추적은 새 컴포넌트·시험·스토리·`web/packages/portal-policy`와 사진 정답이다. 두 축의 서브에이전트에게 전체 시험과 검사를 돌리지 말라고 브리프에 적었다(중재 세션의 규약).

**명세 축.** 수용 기준을 빠뜨린 곳과 범위 넘침과 명세와 어긋난 구현은 없었다. 낡은 문장과 약한 근거가 있었다.

- 고쳤다: `README.md` 112줄에 지운 `cookie-policy.ts`의 이름이 남아 있었다(살아 있는 문서에서 그 이름은 이 줄이 유일했다). 그 이름을 뺐다. 새 패키지는 같은 파일의 `packages/portal-policy/` 줄이 이미 말한다.
- 고쳤다: `NewSitePage.stories.tsx`의 머리 주석이 완성 화면을 `mk-new.dc.html`이라 적었다. 실제 파일은 `.scratch/portal-admin/design/mk-site-new.dc.html`이라 맞췄다.
- 고쳤다: 지우는 요청이 도는 동안 Esc를 누르는 길에 시험이 없었다(`DeleteDialog`는 `deleting`이면 닫지 않는다). `SitePage.delete.test.tsx`에 "보내는 동안에는 Esc 를 눌러도 창이 닫히지 않는다"를 더했다. 이 시험이 빨갛게 되는 것(코드의 막기를 지웠을 때)은 아직 보지 못했다.
- 남긴다: 일지 "확인한 것"의 수치(60파일 1101건 등)에는 출력 원문이나 프로브 경로가 없어 리뷰가 잴 수 없다. 이 수치는 이 일지가 쓰는 명령의 결과를 옮긴 것이고, 로그 파일은 세션의 스크래치패드에만 있다(저장소에 커밋하지 않는다). PR 본문에는 명령과 수치만 적고 재현했다고 하지 않는다. 사진 수(바뀐 27장, 새 14장)는 리뷰가 직접 세어 맞았다.
- 남긴다: `admin`, `widget`, `widget-admin-ui` Dockerfile 셋은 `package.json` 복사 줄만 더했고 이미지를 지어 보지 않았다. 티켓 17번째 줄은 portal 이미지만 지으라고 한다(portal은 지었다). PR 본문에 적는다.

**표준 축.** 하드 위반은 없었고 판단 항목과 낡은 문장이 있었다. 압축으로 첫 보고의 원문을 잃어 서브에이전트에게 전문을 다시 받아 대조했다.

- 고쳤다(A-1, `CODING_STANDARDS.md` 14줄): 갈래를 고르는 불리언 칸 `registering`을 문자열 합집합 `EditorKind = "register" | "edit"`(`lib/site-form/state.ts`)의 `kind` 칸으로 바꿨다. 대상은 `SaveBar`와 `SitePanels`이고 `SiteEditor`가 넘긴다. 양식의 밝기 값이 이미 `state.form.mode`라서 새 칸 이름은 `mode`가 아니라 `kind`로 했다. `SiteEditor`의 props 구분 표지(`registering?: false` 대 `registering: true`)는 타입 좁히기의 판별자라 그대로 둔다.
- 고쳤다(B-3): `SiteEditor`의 "확인 창이 열렸다" 상태 `deleting`을 `confirmingDelete`로 바꿨다(`DeleteDialog`의 `deleting`은 요청이 도는 중이라 뜻이 달랐다).
- 고쳤다(C-1): 위 명세 축과 같은 `README.md` 잔존이다.
- 고쳤다(C-2): `SaveBar.tsx`와 `SiteEditor.tsx`의 머리 주석이 등록 모양과 지우기를 말하지 않았다. 둘 다 고쳤다.
- 고쳤다(B-4의 일부): `policy.ts`의 주석이 `initialNoticeFull`이 수를 인자로 받는 까닭을 쓰는 쪽의 시험이 수를 바꿔 볼 자리라고 적었으나, 쓰는 쪽의 시험 둘은 인자가 아니라 `COOKIE_LIFETIME_DAYS`를 `vi.mock`으로 바꾼다. 인자를 쓰는 것은 그 패키지의 시험뿐이므로 주석을 그렇게 고쳤다.
- 남긴다(B-1): `SiteEditor`가 `props.registering === true`로 갈리는 곳이 일곱이다. 판별 합집합의 좁히기가 필요한 자리(`onRegister` 대 `onSave`, `site`를 읽는 자리)가 대부분이라 모드별 값을 한 번 풀어 두거나 파일을 나누는 것은 이 티켓의 범위를 넘는 리팩터링이다. 냄새 기준은 판단 항목이다. 두 모드가 더 갈라지면 그때 나눈다.
- 남긴다(B-2): `HELP.siteNameNew`("…2~63자다. 등록한 뒤에는 바꾸지 못한다.")와 `NAME_FORMAT_TEXT`("…2~63자로 적는다.")는 끝맺음이 다르고 명세 "문구" 표가 둘을 따로 정한다. 시험 둘의 `vi.mock` 네 줄은 같은 모양이나 둘뿐이다.
- 남긴다(B-4의 나머지): `startNoticeFull()`이 인자만 채워 넘기는 층이다. 화면 코드가 `COOKIE_LIFETIME_DAYS`를 읽는 자리를 한 곳(`new-site.ts`)으로 모으는 값이라 둔다.
- 남긴다(B-5): `createOf`는 `updateOf`와 짝이고 생성 클라이언트의 `SiteCreate`·`SiteUpdate`를 따른 이름이다.
- 남긴다(C-3): 저장 번호가 다를 때의 안내("창을 닫고 새로 불러온 뒤 다시 지운다")는 명세 `spec.md` 684줄의 글이다. 바뀐 칸이 없는 사이트 화면에는 저장 띠가 없어서 화면 안에 "새로 불러오기"가 없고 브라우저 새로고침뿐이다. 글은 명세가 정했으므로 바꾸지 않고, 이 안내가 가리키는 길이 화면에 없다는 점을 PR 본문에 적는다. 받는 쪽 티켓에 넘기지는 않았다.

고친 것을 묶으면 `README.md`, `state.ts`(`EditorKind`), `SaveBar.tsx`, `SitePanels.tsx`, `SiteEditor.tsx`, `NewSitePage.stories.tsx`, `SitePage.delete.test.tsx`(Esc 시험), `policy.ts`다. 다시 돌린 명령은 아직 없다. 중재 세션의 슬롯 규약상 시험·타입체크는 "[커밋 시작]" 뒤의 커밋이 부르는 pre-commit으로 갈음하고, 결과는 커밋 뒤 일지와 PR 본문에 적는다. `kind` 바꿈과 새 시험은 그때 처음 돈다.

커밋 전 점검: 브랜치는 `feature/09-site-register-and-delete`다. `tools/sibling_overlap.py`가 처음에 1로 끝났다. `docs/constitution/tech.md`에 문장을 더하고 판을 올리지 않았기 때문이다. `docs/constitution/README.md`의 판을 3.1.24에서 3.1.25(patch, 문구 추가)로, 마지막 고친 날을 2026-12-18로 올리자 번호 겹침 없음으로 0이 됐다. 형제 워크트리 `agent-a6f8a3e38a870fe3f`가 `TopBar.tsx`, `WidgetScreen.tsx`, `web/pnpm-lock.yaml`, `web/tools/visual.test.ts`를 함께 고친다(이 브랜치도 고친 파일이다). 나중에 병합하는 쪽이 글자 충돌을 푼다.

PR 직전 리뷰에 밀 주장(반영으로 새로 쓴 사실 문장):
- `SaveBar`·`SitePanels`의 `kind`는 `"register" | "edit"`이고 `SiteEditor`가 `props.registering === true`일 때만 `"register"`를 넘긴다.
- `policy.ts` 주석: 이 패키지의 시험은 `initialNoticeFull`의 인자로 수를 바꾸고, 위젯 관리 화면의 시험 둘은 `COOKIE_LIFETIME_DAYS`를 `vi.mock`으로 바꾼다.
- `SitePage.delete.test.tsx`의 "보내는 동안에는 Esc 를 눌러도 창이 닫히지 않는다"는 `DeleteDialog`의 `onClose`가 `deleting`이면 닫지 않는 것에 기댄다.
- 티켓 09 수용 기준 17번째 줄: portal 이미지만 지었고 나머지 Dockerfile 셋은 복사 줄만 더했다.

## 인계

컨텍스트가 인계 문턱(20만 토큰)을 넘은 채 `셀프 리뷰 직전` 경계에 와서 새 세션으로 넘긴다. 이 세션의 제목은 `feature/09-site-register-and-delete`였다. 받은 요청 범위는 "PR과 병합까지"다. 변경은 모두 커밋하지 않은 채 워크트리에 있다(수정 파일 약 40, 미추적 파일 새 컴포넌트·시험·스토리·`web/packages/portal-policy`·사진 정답 포함).

남은 일(순서대로):

1. 셀프 리뷰 `/code-review`(고정점은 `origin/dev`의 merge-base). 두 서브에이전트에게 전체 시험과 전체 검사를 돌리지 말라고 브리프에 적는다(중재 세션의 규약). 밀 주장으로 넘길 새 문장은 이 일지의 "한 일"과 "확인한 것" 절이다.
2. 티켓 `.scratch/portal-admin/issues/09-site-register-and-delete.md`의 체크박스를 해당하는 만큼 체크하고 `Status`를 `done`으로 바꾼다. 체크할 때 근거는 이 일지의 "확인한 것"이다. 13~18줄의 공유 패키지·Dockerfile·README·tech.md, 22~26줄의 등록, 30~31줄의 지우기, 35~37줄의 시험과 사진, 41~42줄의 검증이 이 세션에서 모두 했거나 돌린 것이다. 43줄(이름 바꾸기 chore)은 새로 쓴 글에서 "위젯 테스트 페이지"를 쓴 것으로 닫는다. 그 뒤 `uv run python tools/plan_table.py`를 돌려 같은 커밋에 싣는다. 이 티켓이 portal-admin의 마지막 열린 티켓이면 기능 계획 `.scratch/portal-admin/plan.md`에 `**끝:**` 줄과 기능 단락을 더한다(규칙은 `docs/agents/issue-tracker.md`).
3. 커밋 직전에 `git branch --show-current`와 `uv run python tools/sibling_overlap.py`를 친다. 커밋 전 전체 pre-commit은 중재 세션(`local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0`, "커밋 실패 중재 처리")에 "슬롯 요청"을 먼저 보내고 "[커밋 시작]"을 받은 뒤에 한다. 이 세션은 아직 그 슬롯을 청하지 않았다. 끝나면 "슬롯 반납"과 결과를 보낸다. 슬롯 동안은 별도 시험을 돌리지 않는다. 첫 메시지로 이 세션이 09를 이어받은 새 세션이고 앞 세션의 주소는 더 쓰지 않는다는 것을 알린다.
4. 푸시하고 dev로 PR을 연다(본문 끝에 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`). 열자마자 `@coderabbitai review`를 남기고 `mcp__ccd_pr__get_status`로 묶는다. PR 직전 리뷰(`docs/constitution/operations.md` 리뷰 파이프라인 2)를 푸시 전에 한다.
5. `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따라 사용자에게 묻지 않고 병합한다. 병합 뒤 일지의 리뷰·회고·다음 절을 마무리하고 다음 지시문을 낸다.

PR 본문에 정직하게 적을 것:
- 지우기가 404를 "지웠다"로 읽는다(다른 계정이 먼저 지웠어도 바라던 결과가 서 있고, 실패로 읽으면 다시 눌러도 끝나지 않는다).
- 확인 창 제목의 조사 "를"이 사이트 이름의 받침과 상관없이 고정이다.
- 미리보기 머리의 "위젯의 이름"이 흐린 색인지는 계산값으로 재지 않았다(클래스를 코드로 읽었다).
- 더 보기 단추가 넓은 폭에서도 서므로 사이트 화면의 넓은 폭 사진 27장이 바뀌었다.
- `web/tools/visual.test.ts`의 기대 목록을 새 의존성(`@agent-os/portal-policy`)에 맞게 고쳤다(구현은 `package.json`에서 목록을 계산하므로 이미 맞았다).
- 변이 표를 만들지 않았다.
- `-m llm_portal`은 6,997토큰으로 통과했다.

디자인 시스템 웹 편집 확인(`/sync-design-system 확인`)은 이 세션이 한 번 불렀으나 그 결과가 이 세션의 요약에 남지 않아 일지에 적지 못했다. 새 세션은 화면 코드(`web/apps/widget-admin-ui`, `web/packages/widget-ui`)를 건드린 채 시작하므로 계기 훅이 알리면 다시 확인한다.

### 인계 지시문

```
다음 작업: .scratch/portal-admin/issues/09-site-register-and-delete.md. 사이트 등록과 지우기 화면의 변경이 커밋 전 워크트리에 끝나 있다. 셀프 리뷰, 티켓 마감, 커밋, PR, 병합까지 잇는다
다음 단계: 구현
어디서: 새 세션. git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: /implement .scratch/portal-admin/issues/09-site-register-and-delete.md
브랜치: feature/09-site-register-and-delete
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-18-1113-site-register-and-delete.md 의 "인계" 절(남은 일 다섯, PR 본문에 적을 것, 중재 세션 규약)과 "확인한 것" 절
이어받을 상태: 인계: 셀프 리뷰 직전. 일지는 docs/journal/2026-12-18-1113-site-register-and-delete.md 이고 이 일지와 변경 전부가 커밋되지 않았다(같은 브랜치에 커밋한다). 티켓은 아직 in-progress이고 체크박스가 비어 있다. 전체 pre-commit 슬롯은 아직 청하지 않았다
확인할 선행 조건: 없음
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-18T02:38:03Z
인계 못함 셀프 리뷰 직전: `open_session.ps1`이 `fired=`와 `page=` 뒤 같은 폴더 오류("새 세션 화면의 입력창 묶음에서 폴더 경로를 찾지 못했다. 보내지 않았다.")로 멈췄다(11:38 KST). 이 브랜치의 11 일지가 센 네 번과 같은 오류다. 제목을 되돌리고 이 세션에서 위 "인계" 절의 남은 일을 잇는다. 같은 파일로 다시 돌리지 않았다. 지시문이 새 세션 화면에 남아 있을 수 있으니 사람이 보내지 말고 지워야 한다(보내면 같은 브랜치의 세션이 둘이 된다).

## 커밋과 PR 직전 리뷰

첫 커밋은 616초 만에 실패했다. 까닭은 셋이고 모두 고쳤다. web-verify의 Prettier가 `SitePanels.tsx`를 잡았다. 변이 표 색인 검사(`tools/mutate.py --staged`)가 5곳의 원문이 더는 맞지 않는다고 했다. `check-quotes`가 일지의 인용 두 줄을 경고했다. pytest는 613.6초에 통과해 부하 탓이 아니었다. 변이 표 둘(`site_edit_mutations.toml`, `widget_app_mutations.toml`)의 `old`와 `new` 원문을 새 코드 꼴로 옮기자 색인 검사가 문제 0이 됐다. 그 변이를 다시 돌려 빨강을 보지는 않았다. 둘째 커밋 `9f716571`은 통과했다(검사 묶음 667.2초, web-verify 394.0초, pytest 665.6초. web은 263파일 4920건 통과에 1건 skip).

PR 직전 리뷰는 `coderabbit-review` 서브에이전트가 맡았다. CLI가 `review_completed`까지 돌았다(`Plan: Free`, `Seat: not assigned`). 지적은 4건이었다.

- 유효 1건(Minor): `TopBar`의 `headingPlaceholder`가 빈 문자열이면 안이 빈 `<h1>`이 선다. 지금 호출부는 비어 있지 않은 상수만 넘긴다. 커밋마다 전체 pre-commit이 도므로 봇 회차의 반영 커밋에 함께 싣기로 했다.
- 오탐 3건: 삭제 뒤 이탈 가드, 이름 입력값의 요청 본문, `portal-policy`의 `exports`와 Dockerfile 복사. 셋 모두 코드와 티켓에 근거가 있어 고치지 않았다.
- 밀어 준 새 사실 문장 7개는 모두 코드와 맞았다.

푸시하고 PR 737을 열었다. 인계는 위 "인계 못함" 때문에 하지 않고 이 세션이 병합까지 잇는다.

## 봇 첫 회차

CI는 13건이 통과하고 1건(`llm`)이 건너뛰어졌다. claude-review는 Critical과 Major가 없었고 Minor 둘, Nit 하나를 남겼다. CodeRabbit은 Minor 넷을 남겼다. 지적마다 코드와 맞춰 판단했다.

고친 것(다섯):

1. 떠난 등록 화면의 늦은 성공 답이 사이트 화면으로 보낸다(CodeRabbit). 유효하다. 등록하는 중에도 "취소"와 "사이트 목록" 링크가 눌리고 요청은 취소되지 않는다. `NewSitePage`가 화면이 내려갔는지를 ref로 쥐고, 내려간 뒤의 성공은 이동하지 않는다. 시험은 `NewSitePage.leave.test.tsx`다. 고치기 전에는 `/sites/new-site`로 이동해 빨갰다.
2. 목록 캐시를 비울 때 다시 읽기를 막는다(CodeRabbit). 유효하다. SWR 2.5.1의 코드를 읽었다(`use-swr-emll9s78.mjs` 305행의 `shouldStartNewRequest`, `config-context-ext53wcz.mjs` 278~283행의 다시 읽기일 때만 중복 요청 표지를 지우는 분기). 목록 키 둘(등록, 지우기)에서만 다시 읽기를 막지 않게 했다. 시험 `hooks/queries/site/site.test.tsx`는 SWR 설정을 둔 채 목록 화면만 갈아 끼우고, 고치기 전에는 읽기 횟수가 1이라 둘 다 빨갰다. 지우기의 사이트 키는 이 화면이 아직 그리고 있어 다시 읽으면 없는 사이트(404)를 읽으므로 막음을 유지했다.
3. 409 뒤 포커스가 확인 창 밖으로 나간다(CodeRabbit). 유효하다. 저장 번호가 달라 지우기가 꺼지면 `DeleteDialog`가 포커스를 취소로 옮긴다. 시험은 `SitePage.delete.test.tsx`에 더했고 고치기 전에는 활성 요소가 꺼진 지우기 단추라 빨갰다. jsdom은 꺼진 단추의 포커스를 문서 맨 앞으로 옮기지 않으므로, 실제 브라우저에서 포커스가 맨 앞으로 가는 것은 보지 못했다. 시험은 포커스가 취소에 있는지만 본다.
4. 바뀐 칸이 없는 사이트에서 지우다 로그인이 끝나면 확인 창이 사라진다(CodeRabbit). 유효하다. 티켓 31줄은 창을 닫지 않고 까닭을 보이라고 한다. `DeleteDialog`가 떠 있는 동안 `useUnsavedHold(1)`로 문의 전환을 붙잡는다. 시험은 `SitePage.delete.signedout.test.tsx`(문과 사이트 화면을 함께 그린다)이고 둘 다 고치기 전에 빨갰다. 기존 로그인 끝남 시험은 문 없이 그려 이 길을 지나지 못했다.
5. `TopBar`의 빈 문자열 안내 글(PR 직전 리뷰의 Minor, claude-review도 같은 말). 조건에 빈 문자열을 더했다. 시험은 `TopBar.test.tsx`이고 넷 가운데 마지막이 고치기 전에 빨갰다.

남긴 것과 이유:

- claude-review Minor, `SiteEditor`가 `props.registering`으로 갈리는 곳이 일곱이다. 셀프 리뷰 B-1과 같은 판단이고 이유도 같다. 갈래가 더 늘면 그때 나눈다.
- claude-review Nit, 제목의 조사. PR 본문에 적은 알려진 위험이다. 사이트 이름은 영문 소문자·숫자·하이픈이라 발음으로 받침을 가르는 규칙을 코드에 넣으면 틀리는 이름이 생긴다.
- claude-review, Esc 시험이 빨개지는 것을 아직 보지 못했다. 변이 표를 새로 만드는 일이라 후속으로 둔다(PR 본문에 적혀 있다).

손으로 친 것: 새 시험 다섯 파일 27건 통과, 두 패키지의 `tsc --noEmit`, 바꾼 파일의 eslint와 prettier는 깨끗했다. 전체 검사는 커밋의 pre-commit이 돈다. 사진 정답은 바꾸지 않았다(포커스 이동과 보류는 그림에 나오지 않고, `TopBar`는 빈 문자열 갈래만 바뀐다).

## 봇 둘째 회차와 병합

반영 커밋 `c5940344`는 전체 pre-commit이 한 번에 통과했다(검사 묶음 727초, web-verify 409초, pytest 727초). 푸시한 뒤 PR 본문을 고치고 `@coderabbitai review`를 남겼다.

- claude-review가 이 머리에 Critical과 Major 없이 Minor 둘과 Nit 하나를 남겼다. 둘째 회차부터는 Critical과 Major만 고치는 규약이라 셋 모두 고치지 않고, 이유를 PR 737에 코멘트로 남겼다. 내용은 `SiteEditor`의 갈래 판정 통일(첫 회차 B-1과 같다), 모드로 갈리는 곳 일곱, `web/tools/visual.ts` 머리 주석의 긴 줄이다. 판정 통일은 지역 변수로는 TypeScript가 props 유니온을 좁히지 못한다고 코드를 읽고 판단했지만 돌려 보지는 않았다. 코멘트에도 그렇게 적었다. 처음 쓴 초안은 타입 우회가 필요하다고 단정했는데, 재 보지 않은 것이라 게시 전에 고쳤다.
- CodeRabbit은 이 머리를 리뷰하지 않았다. 체크는 `SKIPPED`(`Review skipped: manual review required for this OSS repository`)로 남았고, 요청 코멘트를 남긴 뒤에도 20분 넘게 그대로였다. `tools/wait_ci.py`는 두 번 모두 종료 4(리뷰가 요청되지 않았다)로 바로 끝났다. 요약 코멘트에서 `Review rate limited` 문구는 찾지 못해 한도 때문이라고는 말할 수 없다. 이 회차는 CodeRabbit 리뷰가 없는 채로 병합했으므로, 첫 회차(`9f716571`)의 지적 넷은 반영했지만 그 반영을 CodeRabbit이 다시 확인하지는 않았다.
- CI는 `llm` 한 건이 건너뛰어졌고 나머지는 모두 통과했다.

병합: PR 737을 `--match-head-commit c5940344`로 squash 병합했다(병합 커밋 `4849c6a7`). `--delete-branch`는 붙이지 않았고, `git ls-remote --exit-code --heads`가 종료 2로 끝나 원격 브랜치가 없어진 것을 확인했다. 주 체크아웃은 당기지 않았다. 주 체크아웃 미갱신: 루트는 dev(`69acf934`).

정직하게 남기는 것:

- 포커스 시험은 포커스가 취소 단추에 있는지만 본다. 꺼진 단추에서 포커스가 문서 맨 앞으로 가는 동작은 jsdom에 없어 실제 브라우저로 보지 못했다.
- 변이 표 둘은 원문을 새 코드 꼴로 옮겼을 뿐 변이를 다시 돌려 빨강을 보지 않았다. Esc 시험도 빨강을 본 적이 없다.
- 사이트 지우기가 404를 지운 것으로 읽는 판단은 PR 본문에 적은 이유(바라던 결과가 이미 서 있다)에 기댄다.
- 확인 창 제목의 조사 "를"은 사이트 이름과 상관없이 고정이다.

## 회고

일지 `docs/journal/2026-12-18-1113-site-register-and-delete.md`와 이 세션을 읽었다. 후보 7개를 냈고 승인 4, 기각 3, 넘김 0이다. 이 세션에서 반영하는 것은 없고(병합 뒤라 반영은 새 harness 티켓이다), 승인 넷은 모두 기존 대기열 항목의 회차를 더했다. 새 항목은 쓰지 않았다.

승인:

1. **인계 열기가 폴더 경로를 읽지 못해 멈췄다.** 사건: 이 세션이 셀프 리뷰 직전 인계를 열다 `open_session.ps1`이 `fired=`와 `page=` 뒤 같은 문구로 멈췄고, 인계하지 못한 채 컨텍스트 압축을 지나 이었다. 층: 도구 고침이다. 조건: 사건 하나, 도구 고침, PR 하나로 되돌릴 수 있다. 간 자리: `open-session-folder-path-not-read`(4회차). 고침은 사건 하나로 반영하는 종류인데 4회차까지 열려 있다.
2. **인계에 실패해 `인계 못함`을 적은 뒤에도 인계 계기가 다시 왔다.** 사건: 위와 같은 세션에서 단계 경계마다 계기가 다시 왔고 그때마다 넘기지 않는다고 판정했다. 횟수는 세지 않았다. 간 자리: `0518`(25회차).
3. **pre-commit이 몇 초짜리 검사를 11분짜리 병렬 검사 뒤에 돈다.** 사건: 첫 커밋 시도가 616초 만에 Prettier(web-verify 안), 변이 표 색인 검사, 인용 검사에서 막혔다. 간 자리: `precommit-cheap-checks-after-slow`(8회차). 7회차에 이미 반영 조건을 채웠고 반영은 chore 몫이다.
4. **CodeRabbit이 건너뛴 상태에서 `wait_ci`가 요청을 남긴 뒤에도 종료 4로 끝난다.** 사건: 둘째 회차 머리에서 요청 코멘트를 남겼는데도 두 번 모두 종료 4였다. 원인은 한도가 아니었다(요약 코멘트에 한도 문구가 없다). 같은 증상이라 회차로 세되, 그 항목이 처방한 요약 코멘트 읽기로는 이 사건이 풀리지 않을 수 있다고 항목에 적었다. 간 자리: `wait-ci-rate-limit-only-in-summary-comment`(2회차).

기각:

- 첫 `site.test.tsx`가 고치기 전에도 통과해 재현하지 못했다. 이 세션이 고치기 전에 빨간 것을 보는 절차(원칙 II)로 그 자리에서 잡았고 SWR의 알려지지 않은 성질(`SWRConfig`를 내리면 중복 요청 표지가 지워진다)을 시험 짜임에 반영했다. `test-spy-without-positive-control`은 요청을 지켜보는 감시가 빈 채 통과한 일이라 같은 일로 세지 않았다. 이미 있는 절차가 잡았다.
- 대기열 넓은 검색 출력이 1만 자를 넘어 훅이 알렸다. 그 훅이 그 자리에서 알렸고, retro 5단계가 좁은 낱말을 쓰라고 이미 적고 있다.
- 보류 코멘트 초안이 재 보지 않은 것을 단정했다. 게시 전에 이 세션이 고쳤고 밖으로 나간 것이 없다. 사건에 손상이 없다.

만료: 같은 날짜 기준의 두 출력(`queue_open_rows.py`와 `--ref origin/dev`)에 모두 든 `story-chai-assertion-no-marker`(승인 2026-12-03)를 닫았다.

회차 5 이상인 열린 항목이 다수라(`tools/queue_open_rows.py`가 센 것 가운데 `precommit-cheap-checks-after-slow`와 `0518` 포함) chore 배치의 조건은 차 있다. 그러나 이 PR은 portal-admin의 마지막 티켓이 아니므로 결정표의 chore 줄은 맞지 않는다.

## 다음

결정표를 위에서부터 봤다. 운영에서 개발로 합치기 줄은 `origin/main`이 `origin/dev`의 조상이라 맞지 않고, 출시 PR 줄은 `origin/main..origin/dev`에 기능 계획의 `**끝:**` 줄을 더한 커밋이 없어 맞지 않는다. portal-admin에 막힌 것이 없는 `ready-for-agent` 티켓은 15 하나다(13, 14, 09가 done이다). 16은 15에, 17은 16에 막혀 있다. 09가 마지막 티켓이 아니라서 하네스 chore 배치 줄도 맞지 않는다. 그래서 다음은 티켓 15의 구현이다.

```
다음 작업: .scratch/portal-admin/issues/15-test-page-fetches-sites-from-widget-admin.md. 위젯 테스트 페이지가 사이트를 위젯 관리 서버에서 받는다
다음 단계: 구현
어디서: 새 세션. 주 체크아웃 미갱신이라 Skill 도구로 tidy-checkouts를 먼저 돌고(그 스킬이 사람에게 넘기는 것은 보고만 하고 답을 기다리지 않는다) 그 뒤 주 체크아웃에서 브랜치를 따지 않고 EnterWorktree(name은 15-test-page-fetches-sites-from-widget-admin)로 새 워크트리에 먼저 들어가 거기서 브랜치를 바꾼다
시작 프롬프트: /implement .scratch/portal-admin/issues/15-test-page-fetches-sites-from-widget-admin.md
브랜치: feature/15-test-page-fetches-sites-from-widget-admin
모델: Sonnet 5.5 / high
읽을 것: docs/journal/2026-12-18-1113-site-register-and-delete.md 의 "회고"와 "다음" 절
이어받을 상태: 없음. 09가 남긴 보류 지적(SiteEditor의 갈래 판정, 제목의 조사)은 이 티켓의 수용 기준이 아니다. 무거운 실행을 중재하는 세션 local_617377f8-ccf1-44d9-96f4-1f02ffebb2a0이 아직 돌고 있으면 슬롯 규약을 따르고, 돌고 있는지는 list_sessions로 본다
확인할 선행 조건: 주 체크아웃 미갱신: 루트는 dev. 병합은 이 워크트리 사본의 next-session merge.md(없으면 SKILL.md)의 "워크트리에서 병합할 때"를 Read로 열어 따른다
이번 요청 범위: PR과 병합까지
```

