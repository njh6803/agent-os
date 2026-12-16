# 2026-12-16 (15:49) 위젯 관리 화면의 사이트 목록 화면 (portal-admin 티켓 06)

브랜치 `feature/06-site-list-screen`, 워크트리 `.claude/worktrees/06-site-list-screen`. 모델 Sonnet 5.5 / high. 한 세션이 컨텍스트 압축을 한 번 거치며 구현부터 셀프 리뷰 반영까지 했다.

## 사용자 프롬프트

지시문으로 연 세션이다. 사용자가 붙여 넣은 지시문의 요지는 아래와 같다.

> 사용자: /implement .scratch/portal-admin/issues/06-site-list-screen.md

범위는 "PR과 병합까지"다. 병합은 워크트리 사본의 `next-session` `merge.md`의 "워크트리에서 병합할 때"를 Read로 열어 따른다. 티켓 07과 12가 나란히 돈다. 06과 07은 둘 다 `web/apps/widget-admin-ui`를 고치므로, 다른 쪽이 먼저 병합되면 PR 전에 기준 브랜치 위로 합친다고 했다. 사용자의 정정이나 방향 전환은 없었다.

## 한 일

- **요청.** `readSites()`(`api/operator/sites.ts`)가 `sendOperator`(04의 요청 층)로 `GET /operator/sites`를 부르고 `data.sites`를 그대로 돌려준다. 실패는 `failureOf`로 던진다. 생성 클라이언트 패키지(`widget-admin-client`)의 `OperatorPaths`에 `/operator/sites` 하나를 더했다(07도 같은 한 줄 자리를 건드릴 수 있다).
- **실패 글.** `api/failure`에 `describeFailure(cause)`를 더했다. 봉투가 있으면 그 메시지와 `request_id`, 없으면 "서버에 닿지 못했다"다.
- **훅.** `hooks/queries/sites`의 `useSites()`가 SWR로 읽는다. 다시 읽는 때는 화면이 뜰 때와 "새로 고침"을 누를 때뿐이다(포커스, 재연결, 시간 흐름, 실패로는 다시 읽지 않는다).
- **화면.** `organisms/SiteList`가 넓은 폭의 표와 좁은 폭의 카드를 둘 다 그리고 `@split` 컨테이너 쿼리(784px)가 하나를 숨긴다. 줄은 서버가 답한 차례 그대로이고 정렬도 쪽 나누기도 없다. 위젯 이름이 비면 에이전트 이름을 흐리게, 위젯 테스트 페이지 칸은 흐린 "담지 않음" 또는 익명·로그인·둘 다, 바꾼 기록이 없는 줄은 시각과 계정 칸이 빈다. 빈 목록은 "등록된 사이트가 없다"와 `/new`로 가는 "사이트 등록" 링크, 읽는 중은 진행 표시, 다시 읽다 실패하면 옛 줄을 지우고 실패 알림만 보인다(관리 화면 앱의 읽기 골격과 같다). 분자 `PrimaryLink`(주 버튼 모양의 링크)와 `lib/clock.ts`의 `formatMinute`(브라우저 시간대의 `YYYY-MM-DD HH:mm`)를 더했다.
- **시험.** 화면 시험 14건(`SitesPage.test.tsx`), `formatMinute` 단위 시험 5건(`lib/clock.test.ts`), 스토리 여섯(채움, 다크, 빈, 다시 읽는 중, 읽는 중, 실패)과 사진 14장, 앱 e2e 한 건(실제 위젯 관리 서버가 답한 줄이 선다).

## 설계 원본과 다르게 지은 것

- 본문 폭: 설계는 960px이고 이 앱의 토큰으로는 `max-w-content`(880px)가 가장 가깝다. 스토리 판정이 임의값 클래스(`max-w-[960px]`)를 거부해 토큰으로 지었다.
- 빈 목록의 위아래 여백: 설계는 96px이고 그에 맞는 토큰이 없어 `py-8`(32px)로 지었다. 같은 이유다.
- `agent`가 null인 줄은 에이전트 칸이 빈다. 생성 타입이 `agent: string | null`이라 둔 갈래이고(`widget-admin-client`의 `generated/openapi.ts`를 읽었다), 서버가 실제로 null을 내는지는 보지 않았다.

## 셀프 리뷰(`/code-review`)와 고친 것

범위는 base `2cddaed1`(`origin/dev`) 기준 변경 파일 7, 커밋 0, 미추적 8묶음(사진 14장 별도)이다. 표준 축(sonnet, high)과 명세 축을 서브에이전트로 나란히 돌렸다. 명세 축은 Critical·Major 없음이었고 표준 축은 단단한 지적 일곱과 냄새 몇을 냈다.

- **고쳤다, 명세 축의 낡은 미래형.** `WidgetAdminFrame.stories.tsx`의 "본문은 티켓 06 이 채우므로"를 지금 사실로 고쳤다.
- **고쳤다, 명세 축의 표 가로 넘침.** 설계 원본은 표를 `overflow-x: auto` 틀로 감싼다. 이 구현의 마지막 칸이 줄을 바꾸지 않아 긴 계정 이름이 784px 근처에서 가로로 밀 수 있었다. 숨김과 보임을 바깥 틀(`hidden overflow-x-auto @split:block`)로 옮겨 감쌌다. 설계의 마지막 칸 폭 240px은 토큰이 없어 따르지 않았다. 긴 계정 이름으로 실제 넘침을 그려 보지는 않았다(어림이다).
- **고쳤다, 표준 축의 변이 표 둘.** (1) 표를 감싸며 들여쓰기가 바뀌어 변이 1의 원문이 맞지 않았다. `--check`가 알려 고쳤다. (2) 변이 5의 표지가 변이 6의 출력에도 나오는 문구였다. 실패 출력의 `+     "로그인",` 줄로 바꿨다(앞서 모은 변이 출력에서 이 줄은 변이 5에만 있었다).
- **고쳤다, 변이가 닿지 않던 시험.** 변이 셋을 더했다(다시 받는 중의 단추, 머리의 사이트 수, 카드의 에이전트 칸). `last_changed_by`만 빈 줄은 그 분기를 바꿔도 화면의 글자가 달라지지 않아 동등 변이라 겨누지 않았다.
- **고쳤다, `formatMinute` 단위 시험.** `lib/clock.ts`에 시험이 없었다. 5건을 더했다. 시험은 구현 뒤에 처음 돌려 초록이었으므로, `hourCycle`을 `h24`로 손으로 바꿔 자정 시험이 `24:00`에서 빨개지는 것을 봤고 되돌렸다.
- **고쳤다, 링크 클래스 복제.** `PrimaryLink`와 `LoginRequired`가 같은 클래스 문자열을 따로 들고 있었다. `PrimaryLink`가 `PRIMARY_LINK_CLASS`를 내보내고 `LoginRequired`가 그것을 쓴다.
- **남겼다, 이유는 한 줄.**
  - 원칙 II(실패하는 시험 먼저): 화면 시험 14건은 구현 전에 썼지만 구현 뒤에야 처음 돌렸다. 변이 표로 보완했고(15건 모두 기대대로 빨강), 되돌릴 방법은 없어 일지에 적는다.
  - 흐림 시험 둘이 `className`의 `text-text-muted`를 본다: jsdom에는 CSS가 없어 계산값으로 볼 수 없다. 흐린 것은 클래스로 달린다는 약속이고, 계산값은 스토리 사진이 본다.
  - 냄새(`useSites`의 SWR 옵션 복제, `SiteList`의 `data`·`error` 분기 되풀이, 스토리 두 파일의 같은 이름 지역 함수 `SitesScreen`): 07·09가 같은 훅 꼴을 또 쓸 때 공통으로 뺄 자리라 그 티켓들에서 판단한다. 지금 빼면 07·09와 닿는 파일이 늘어 병합 충돌이 는다.
  - 스토리 `Filled`의 `getByText("5")`: 사이트 수 숫자가 다른 5와 겹칠 수 있다는 지적이다. `getByText`는 일치하는 요소가 둘 이상이면 던지므로, 스토리 시험이 초록인 것이 지금 정확히 하나라는 증거다(스토리를 바꿔 5가 겹치면 그때 빨개진다). 그래서 두었다.

## 변이 확인

`.scratch/portal-admin/probes/site_list_mutations.toml`(변이 열다섯)을 더했다. 화면 시험을 구현 뒤에 처음 돌려 빨강을 본 적이 없어, 줄마다 한 곳을 바꿔 어느 단언이 빨개지는지 봤다. 표지는 처음에 아무것이나 넣은 사본(`ZZZ미표지`)으로 돌려 실패 출력을 읽고 `Received:`나 `Expected:`, 단언 풀이 줄에서 골랐다. 열다섯 모두 기대대로 빨강이다(`tools/mutate.py`가 낸 결과를 읽었다). `--check`는 원문이 한 번씩 있다고 알렸다.

## 확인한 것

아래는 이 PC에서 손으로 친 명령의 결과다. 마지막 고침(셀프 리뷰 반영) 뒤에 친 것만 적는다.

- `uv run ruff check .`, `uv run ruff format --check .`: 통과.
- `uv run python tools/run_checks.py`(23분 42초): `check-notes`, `check-ticket`, `lint-imports`, `zizmor`, `check-instructions`, `check-type-escapes`, `pyright`(둘), `run-hooks`, `web-verify`가 모두 통과했다. `pytest`는 9944건 가운데 셋이 빨갰다(`test_router.py::test_시작과_이어_가기와_결정은_앱이_받은_타임아웃으로_끊긴다`, `test_probe_kit.py::test_배출은_줄이_계속_와도_제한_시간에_끝난다`, `test_rerun_runner.py::test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`). 셋 모두 실제 시간에 기대는 시험이고 이 변경은 web만 고쳤다. 그 세 파일을 혼자 다시 쳐 186건 통과(7분 45초)를 봤다. 부하에서만 빨갛다는 것은 이 관찰로 읽은 것이고 부하를 일부러 되풀이해 재지는 않았다.
- 커밋의 pre-commit 첫 두 시도(둘 다 이 변경의 코드와 무관한 실패로 읽었다). 첫 시도는 70분 넘게 걸렸고, `web-verify`에서 vitest 작업 프로세스 하나가 메모리 부족(`Fatal process out of memory`)으로 죽었다(죽은 파일은 `apps/widget`의 `WidgetUrlWindow.test.tsx`이고 나머지 235개 파일은 통과했다). `pytest`는 4200초 제한에 걸렸다. 그때 PC는 CPU 사용률 87%에 node 146개, python 42개, claude 52개였고 내 워크트리 경로를 명령줄에 가진 프로세스는 없었다. 둘째 시도는 23분 걸렸고 `web-verify`가 통과했으며 `pytest`는 9944건 가운데 하나(`test_rerun_runner.py::test_오염이_한_번이면_다시_돌고_두_번이면_그_과제를_모든_갈래에서_뺀다`, 실제 시간 3초에 기대는 시험)가 빨갰다. 그 시험만 따로 치면 통과했다(종료 코드 0). 부하 탓이라는 것은 이 관찰과 앞선 같은 파일의 다른 시험 실패에서 읽은 것이고, 부하를 일부러 되풀이해 재지는 않았다.
- `pnpm -C web visual:widget-admin`(정답을 다시 쓰지 않는 비교): 34건 통과. 사진 정답 14장은 스토리를 더하며 `:update`로 처음 만들었고, 기존 사진은 바뀌지 않았다. 표를 `overflow-x-auto` 틀로 감싼 뒤의 비교도 같은 34건 통과다.
- `pnpm -C web/apps/widget-admin-ui exec playwright test`: 8건 통과. 첫 판은 새 e2e의 `alert` 단언이 Next의 빈 경로 안내 요소(`role="alert"`) 하나를 세어 빨갰고(화면의 표는 맞게 서 있었다), 우리 알림의 제목 글로 좁혀 고쳤다. 표를 감싼 뒤의 첫 실행은 `/`에서 `/sites`로 넘어가는 첫 시험이 5초 안에 끝나지 않아 빨갰다(`Expected …/sites, Received …/`). 그 실행은 4.5분으로 앞선 실행(1.2분)보다 느렸고, 같은 명령을 다시 치니 8건이 모두 통과했다(2.6분, 그 시험은 2.9초). 부하의 영향으로 읽은 것이고 원인을 따로 재지는 않았다.

## 인계

경계는 `커밋 뒤`다. 앞 세션은 구현, 셀프 리뷰 반영, 커밋(pre-commit 통과)까지 마치고 컨텍스트가 문턱을 넘어 푸시와 PR과 병합을 새 세션에 넘겼다(2026-12-16T10:18:41Z). 아래 "PR과 병합"부터는 그 새 세션이 썼다. 이 세션의 제목은 `feature/06-site-list-screen`이다.

## PR과 병합

- **푸시 전 확인.** 07과 12는 병합되지 않았고 열린 PR도 없었다. `origin/dev`는 이 브랜치의 기준(`2cddaed1`) 그대로라 합칠 것이 없었다. `uv run python tools/sibling_overlap.py`는 번호 겹침 없음, 글자 충돌 후보는 07 워크트리와 `web/packages/widget-admin-client/src/clients.ts`뿐이라고 했다.
- **PR 직전 리뷰.** `coderabbit-review` 서브에이전트가 CodeRabbit CLI 0.7.5(`Plan: Free`, `Seat: not assigned`)를 `coderabbit review --agent --include-untracked`로 돌렸다. 종료 코드 0, `review_completed`, 지적 0건이었고 `reviewedFiles`에 변경 41개가 모두 들었다. 대체 둘(`/security-review`, `bug-perf-review`)은 CLI가 돌았으므로 돌리지 않았다. 서브에이전트가 읽은 `SiteList.tsx`, `useSites`, `clock.ts`, `sites.ts`, `clients.ts`에서도 눈에 띄는 문제는 없었다고 했다.
- **PR.** [#729](https://github.com/njh6803/agent-os/pull/729) `feat: 위젯 관리 화면에 사이트 목록 화면을 더한다 (portal-admin 06)`, 머리 `a798c688`. 느낌표는 없다(운영자가 올릴 때 손댈 것이 없다). 푸시 뒤 `@coderabbitai review`를 남겼다.
- **봇 회차.** 첫 회차 하나뿐이다. 검사 열세 줄 가운데 `llm`만 SKIPPED이고 나머지는 모두 SUCCESS였다(`verify`, `e2e`, `e2e-widget`, `e2e-widget-admin`, `e2e-portal`, `e2e-standalone`, `visual`, `web`, `python`, `ticket`, `title`, `claude-review`, CodeRabbit). claude-review는 지적 없음(유지보수성·경계 두 축과 제목 느낌표를 봤다고 적었다)이고, CodeRabbit은 "No actionable comments"였다. 인라인 코멘트는 0개이고 두 봇 모두 실제 코멘트가 있다. 고친 것도 보류한 것도 없다.
- **봇 회차, 둘째(일지 커밋 `63bdad8a`의 푸시).** 검사 열세 줄이 같은 결과(`llm`만 SKIPPED)였다. CodeRabbit은 "No actionable comments"(`63bdad8`까지 읽었다고 요약 코멘트에 적혔다)이고 인라인 코멘트는 0개다. claude-review는 Minor 하나와 Nit 하나를 냈다. 둘째 회차라 Critical·Major만 고치므로 둘 다 고치지 않고 보류 이유를 PR 코멘트에 남겼다(회차 세기는 `merge.md` 2). Minor: `PrimaryLink.tsx`가 `@agent-os/ui` `Button`의 primary 클래스 문자열을 사본으로 들고 있어 `Button`이 바뀌면 따로 어긋나고 맞대는 검사가 없다. 보류 이유: 링크 변형을 패키지에 더하는 일은 디자인 시스템(`packages/ui`)의 결정이고 사진 비교 넷이 돈다. 이 티켓의 체크박스 밖이다. 뒤로 넘긴 일은 아래 "다음"에 적었다. Nit: `SiteList.tsx`의 본문 분기가 중첩 삼항이라 읽기 어렵다는 지적이다. 07·09가 같은 분기를 또 쓸 때 공통으로 뺀다는 앞 절의 "남겼다"와 같은 자리다.
- **로컬 모델 시험.** 이 PR은 `web/`와 `.scratch`, 일지만 바꿔 병합 조건의 범위(`adapters/`, `core/loop.py`·`model.py`·`run.py`, `channel/`, `main.py` 등)에 들지 않아 건너뛴다.
- **병합 방법.** 워크트리에서 열었으므로 `merge.md`의 "워크트리에서 병합할 때"대로 `gh pr merge 729 --squash --match-head-commit <HEAD>`를 친다(`--delete-branch` 없이).

## 회고

후보 둘, 모두 승인(고침이 아니라 열린 항목의 회차를 더하는 것이라 이 세션에서 반영할 것은 없고, 넘김은 0건, 기각은 0건).

- **승인 1: 문서·화면 변경인데 pre-commit이 천 초를 훌쩍 넘는다.** 사건은 이 일지의 "확인한 것"이다. 커밋의 첫 시도가 70분 넘게 걸려 pytest가 4200초 제한에 걸렸고, 둘째는 23분에 시간 시험 하나로 막혔고, 셋째에 통과했다. 열린 `docs-only-commit-precommit-slow-again`의 40회차로 더했다(전 39회차. 시간 시험이 빨간 몫은 닫힌 0306이 받아들인 종류라 세지 않고 일지에만 남기고, 바닥이 천 초를 넘는 길이를 이 항목의 사건으로 센다). 이미 회차 5 이상이라 chore 계기에 든 항목이다. 층 조건: 처방은 항목이 정한 러너 구성의 고침이고 이 세션이 바꿀 것이 아니다. 되돌림: 항목 한 줄이라 PR 하나로 가능하다.
- **승인 2: 부하에서 `web-verify`의 vitest 작업 프로세스가 메모리 부족으로 죽었다.** 사건은 `apps/widget`의 `WidgetUrlWindow.test.tsx`를 돌리던 작업 프로세스 하나가 `Fatal process out of memory`로 죽은 것이다(나머지 235개 파일은 통과). 열린 `run-checks-out-of-memory-with-parallel-sessions`의 8회차로 더했다(전 7회차). 기계 메모리가 모자랐는지 프로세스 힙이 찼는지는 가르지 않았다고 항목에 적었다.
- **일지에만 남긴다.** 시간 시험 셋(`test_router.py`, `test_probe_kit.py`, `test_rerun_runner.py`)이 부하에서만 빨갰고 따로 치면 통과한 것, 그리고 앱 e2e의 첫 시험이 `/`에서 `/sites`로 넘어가는 5초 안에 끝나지 않아 한 번 빨갠 것이다. 앞의 것은 닫힌 0306이 받아들인 종류라 새 항목도 회차도 만들지 않는다. 뒤의 것은 같은 명령을 다시 쳐 통과했고 원인을 재지 않아 사건으로 세기에 이르지 않는다.
- **이번 마무리 커밋의 첫 pre-commit 시도.** 23분 53초에 `pytest` 9944건 가운데 하나(`tests/test_serve_server_lock.py::test_같은_백업_폴더로_서버를_둘_띄우면_둘째는_한_줄을_찍고_0이_아닌_코드로_끝난다`, "serve 가 서지 않았다")가 빨갰다. 이 커밋은 문서와 대기열 파일만 바꿨다. 그 파일을 혼자 치니 1건 통과했다(194초, 종료 코드는 `tail` 파이프 때문에 보지 못했고 "1 passed" 줄을 읽었다). 서버가 뜨기를 기다리는 시간 시험이 부하에서 빨간 것으로 읽었고 부하를 재지는 않았다. 닫힌 0306이 받아들인 종류라 새 회차를 세지 않고 여기에만 남긴다.
- **같은 커밋의 둘째 pre-commit 시도.** 22분 32초에 `pytest` 9944건 가운데 다른 시험 하나(`tests/adapters/test_mcp.py::test_서버가_되울린_값은_여는_동안의_실패_문구에서_가려진다`, 단언 앞의 `IndexError: list index out of range`)가 빨갰다. 그 시험을 `-k 서버가_되울린_값`으로 혼자 치니 2건 통과했다(종료 코드 0, 177초). 같은 꼴(바뀐 코드와 무관하고 따로 치면 통과)이라 이것도 0306의 종류로 읽고 여기에만 적는다. 부하는 재지 않았다.
- **만료할 항목:** 없음. `uv run python tools/queue_open_rows.py`와 `--ref origin/dev`를 붙인 같은 명령 둘 다 "만료할 항목: (없음)"을 찍었다(열린 항목 58개, 손으로 쳤다).
- **되돌아본 것(이번 인수 세션).** 지시문이 말한 대로 푸시 전에 07과 12의 병합 여부를 먼저 봤고, 병합 전의 `sibling_overlap`이 번호 겹침 없음과 충돌 후보 하나를 알려 주어 합칠 일이 없다는 것을 바로 판단했다. 새 실수는 없었다.

## 다음

06은 병합되면 끝이고, 이 병합으로 새로 열리는 티켓은 없다. 남은 티켓의 막힘은 이렇다.

- 07(사이트 화면에서 고쳐 저장)과 12(위젯이 예시 질문 모양과 더 엄격한 주소 검사를 읽는다)는 막힌 것이 없고, 각자 워크트리(`.claude/worktrees/07-site-screen-edit-and-save`, `.claude/worktrees/12-widget-reads-example-style-and-stricter-url-check`)와 제목이 그 브랜치인 세션이 이미 있다. `list_sessions`(병합 전에 쳤다)에서 두 세션은 `isRunning`이 false이고 PR도 아직 없었다(마지막 활동 07은 10:51Z, 12는 09:52Z). 지금 도는 세션이 아니라 턴 사이에 멈춘 세션으로 읽고, 새 세션을 중복으로 열지 않는다. 이어 갈지는 사용자가 정한다.
- 08(저장이 안 될 때와 떠날 때)은 07이 막고, 09(사이트 등록과 지우기)는 08이 막으며, 11(미리보기)은 07이 막고, 15(위젯 테스트 페이지가 사이트를 위젯 관리 서버에서 받는다)는 09가 막고, 16은 07과 15가, 17은 09와 11과 16이 막는다.
- 07이 병합되면 08과 11이 함께 열려 나란히 돈다(08과 11이 같은 앱 파일을 고치는지는 그때 대 본다). 07과 06이 같이 만지는 `web/packages/widget-admin-client/src/clients.ts`의 `OperatorPaths`는 먼저 병합되는 쪽이 이 글자를 차지하고 뒤의 쪽이 `origin/dev`를 합쳐 푼다.
- 스스로 남긴 일: `useSites`의 SWR 옵션 복제, `SiteList`의 `data`·`error` 분기 되풀이, 스토리 두 파일의 같은 이름 지역 함수 `SitesScreen`은 07·09가 같은 훅 꼴을 또 쓸 때 공통으로 뺄 자리다(앞 절 "남겼다"). 서버가 `agent`에 실제로 null을 내는지는 아직 보지 않았다.
- 뒤로 넘긴 일(PR #729 claude-review 둘째 회차의 Minor): `web/apps/widget-admin-ui/components/molecules/PrimaryLink.tsx`의 `PRIMARY_LINK_CLASS`는 `@agent-os/ui` `Button` primary 변형의 클래스를 앱에 옮긴 사본이다. 디자인 시스템에 링크 모양(변형)을 더해 이 사본을 없애거나, 사본이 `Button`과 같은 값인지 맞대는 시험을 두어야 한다. 디자인 시스템을 건드리는 일이라 이 티켓 밖이다. 사본을 지금 쓰는 곳은 `LoginRequired`와 `SiteList`의 "사이트 등록" 링크다(`PrimaryLink`가 `PRIMARY_LINK_CLASS`를 내보내고 `LoginRequired`가 가져다 쓴다, 일지 앞 절). 아직 티켓이 없다.

병합 뒤에 새 세션을 열 일은 없다. 결정표의 나란히 여는 묶음은 막힌 것이 없는 07·12뿐이고, 두 티켓의 세션과 워크트리가 이미 있어 중복으로 열지 않는다.
