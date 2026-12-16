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
