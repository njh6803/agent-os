# 2026-12-09 (10:42) 관리 화면의 '백업' 메뉴와 목록 화면 (ops-backup-upgrade 10)

브랜치 `feature/10-admin-backup-menu-and-list-screen`, 워크트리 `.claude/worktrees/quizzical-gould-8ec902`. 모델 Sonnet 5.5. 티켓은 `.scratch/ops-backup-upgrade/issues/10-admin-backup-menu-and-list-screen.md`다. 고정점은 `origin/dev`의 `acee20e36`(06의 병합 커밋)이다. 그 뒤 `origin/dev`에 04(복원 명령, `21f48e3c9`)가 병합됐고 파이썬만 건드려 웹 파일과 겹치지 않는다. 계약(`openapi.json`)과 생성 타입은 이 PR이 바꾸지 않는다.

## 사용자 프롬프트

이 세션은 다른 세션(`local_2bd44e78-8dc0-4a6d-ac4f-f35670f8e00a`)이 연 것이라 사용자가 직접 친 말은 없고, 결정을 사용자에게 묻지 않았다. 위임문의 핵심은 이렇다.

> 사용자(위임한 세션): 티켓 10(관리 화면의 '백업' 메뉴와 목록 화면)을 처음부터 끝까지 구현해 PR까지 보낸다. 화면 작업 전에 sync-design-system `확인`을 한다. 07이 `openapi.json`과 api-client 생성물을 바꾸므로 직접 고치지 않는다. `packages/ui`를 고쳤으므로 `visual`, `visual:widget`, `visual:admin`도 친다.

## 만든 것

- **탐색.** `AdminNav`에 '백업'(아이콘 `database-backup`, 계정과 설정 사이)을 더했다. 시스템 관리자에게만 보이고 `AdminScreen`이 단계로 정한다. `Me`에는 단계만 있어 권한 `manage_backups`가 아니라 단계 `system_admin`으로 가른다(그 권한은 시스템 관리자에게만 있다).
- **화면.** `app/backups/page.tsx`, `pages/BackupsPage.tsx`(관리자가 주소로 열면 서버에 묻지 않고 "이 계정으로는 볼 수 없다"), `organisms/BackupList.tsx`(읽기 골격 `ReadSection` 위에 요약 줄, 표와 가로줄 목록 둘, 더 보기, 위젯 쪽 안내 한 줄), `organisms/DeleteBackupDialog.tsx`.
- **요청과 훅.** `api/backups`(`GET /backups`, `POST /backups`, `DELETE /backups/{name}`), `hooks/queries/backups`(쪽 나누기는 `useSWRInfinite`, 쓰기는 끝에 목록을 다시 읽는다). 이 세션을 연 위임문은 '지금 백업'을 `POST /backups/now`로 적었지만 티켓과 명세와 계약(`openapi.json`)은 모두 `POST /backups`라 계약을 따랐다(티켓과 명세에서 `/now`를 grep으로 찾아 없는 것을 봤다).
- **공용으로 뺀 것.** `AccountList`의 줄 끝 메뉴를 `organisms/ActionMenu.tsx`로 빼 11(예약 표)이 쓰게 했다. 실행 주기 글 규칙(`atoms/cadence.ts`)과 크기 글(`atoms/size.ts`)도 11과 같이 쓰는 자리다. `ReadSection`에 선택 prop `actionNote`를 더했다(머리 동작 아래의 안내 한 줄).
- **디자인 시스템.** `Icon`에 `database-backup`과 `loader-circle`을 더하고(스물넷에서 스물여섯) 보여 주기 스토리 `쓰임: 백업 항목과 백업 중`과 `Icon.md`를 고쳤다. 이름으로 그린 `loader-circle`은 돌지 않는다.
- **시험.** 페이지 시험(23개), `cadence`·`size` 시험, 스토리(`BackupList` 8, `DeleteBackupDialog` 3), e2e `e2e/backups.e2e.ts`(지금 백업으로 행이 하나 생기고 지우면 사라진다)와 `accounts.e2e.ts`의 관리자 계정이 '백업' 메뉴를 못 보는 단언.

## 티켓이 정하지 않아 이 세션이 고른 것

- 머리 정보를 읽지 못한 행(`trigger`가 null)의 실행 주기 칸은 "알 수 없다"로 적는다. 명세가 그 행의 `trigger`가 빈다고만 정했다.
- 시작 실패 알림의 제목은 "백업을 시작하지 못했다", 지우기 실패는 "백업을 지우지 못했다"다. 확정 화면에 이 글은 없다.
- 확인 창의 정보 칸은 `grid-cols-[...]` 임의값이 클래스 판정에 걸릴 수 있어 `table`/`table-row`/`table-cell`(계정 목록의 `Field`와 같은 방식)로 지었다.
- 사진 폭은 320이다(티켓은 375라고 적었다). 관리 화면의 사진 비교 틀이 320이라 어긋남이 아니다.

## 시험과 구현에서 드러난 것

- 주석에 `*/`가 들면 블록 주석이 끊긴다. `cadence.ts`에서 두 번 만났다(`0 */6`과 간격 표기). 고친 문장도 같은 함정이라 한 번 더 고쳤다.
- 내가 쓴 e2e가 "메뉴 단추가 든 줄"만 세어, 백업 중인 행(메뉴가 없다)을 놓쳐 처음에 빨개졌다. 날짜가 적힌 줄로 세도록 고쳤다.
- 사진 비교 정답은 Docker로 만들었다(`pnpm -C web run visual:update`와 `visual:admin:update`). `git status --porcelain`으로 센 결과, 디자인 시스템 패키지에서는 `Icon`의 `all-names` 여섯 장이 바뀌고 보여 주기 넷이 늘었으며, 관리 화면에서는 새 사진 마흔 장(백업 목록 서른, 확인 창 열)이 늘었고 기존 사진은 바뀌지 않았다. 위젯 사진은 바뀌지 않았다. 이 가운데 `백업 중` 목록(넓은 폭과 320), 확인 창 한 장, `Icon` 보여 주기 한 장은 이 세션이 `Read`로 그림을 직접 봤고 나머지는 보지 않았다.

## 셀프 리뷰(표준 축 + 명세 축)

기준 `origin/dev`의 `acee20e36`, 변경 파일 9(사진 제외), 미추적 14, 커밋 0. 두 축을 서브에이전트로 돌렸고(표준 축은 sonnet·high) Critical은 없었다.

- **고친 것(Major, 두 축이 같은 곳을 짚었다).** 지우기가 404를 받거나 다른 읽기로 그 행이 목록에서 빠지면 확인 창이 오류 글 없이 닫혔다. 창이 열 때의 행 정보를 들고 있도록 고치고(`BackupList`의 `DeleteTarget`) 404 사례의 페이지 시험을 더했다. 새로 쓴 사실 문장: `BackupList.tsx`의 "확인 창이 든 정보는 창을 열 때 잡아 둔다. 지우기가 404 를 받거나 다른 읽기로 그 행이 목록에서 빠져도 창이 말없이 닫히지 않고, 서버의 글이 창 안에 선다."
- **고친 것(Minor).** `cadenceLabel` 독스트링의 예시가 `0 0/6`이라 파일 머리와 시험의 `0 */6`과 어긋났다. 블록 주석 안에는 쓸 수 없어 글로 풀고 예는 파일 머리와 시험으로 가리키게 했다.
- **남긴 것.** `AdminNav`의 `showAccounts`와 `showBackups`는 지금 항상 같은 값이다(Data Clumps 성격). 시스템 관리자 전용 항목이 하나 더 늘 때 하나로 묶는 편이 낫다. `useBackupActions`의 try/finally와 `ConnectedBackups`의 막힘 갈래는 계정 쪽과 닮았지만 둘뿐이라 추출하지 않았다. 불러오는 중에도 머리 설명에 시간대 문장이 붙는 것은 확정 화면 `bk-loading`과 다르다. 시작 실패 알림은 다음 '지금 백업'까지 남는다(새로 고침으로 지워지지 않는다). 모두 판단 항목이다. `READ` 머리 주석의 도메인 나열에서 백업과 계정이 빠진 것은 이 변경 전부터다.
- **다시 돌린 명령.** 반영 뒤에 페이지 시험(23), 스토리(22), `typecheck`, `lint`를 다시 돌려 초록이다. 나머지 게이트는 커밋의 pre-commit이 돌린다.

## PR 직전 리뷰(CodeRabbit CLI)

`coderabbit-review` 서브에이전트가 `coderabbit review --agent --include-untracked --base origin/dev`를 돌렸다. 보고에 따르면 `review_completed`로 끝났고 지적 셋이다. `coderabbit auth status`의 `Seat:` 줄은 `not assigned`(Plan: Free)였고 리뷰는 돌았다(서브에이전트의 보고, 이 세션이 직접 치지 않았다).

- **고친 것(Minor).** 지우기 확인 창이 `ReadSection`의 `children` 안에 있어, 거절 직후 목록을 다시 읽다 실패하면 창이 거절의 글과 함께 사라지고 읽기가 되살아나면 빈 창이 다시 떴다. 이 세션이 `ReadSection.tsx`를 읽어 확인했다. 창을 `ReadSection` 밖으로 옮겼고(`AccountList`의 창과 같은 자리) 페이지 시험 "지우기가 거절된 직후 목록을 다시 읽다 실패해도 창이 열린 채 거절의 글이 보인다"를 더했다. 새로 쓴 사실 문장: `BackupList.tsx`의 "확인 창은 읽기 골격 밖에 둔다(계정 목록의 창과 같다). 골격 안에 두면 지우기가 거절된 직후 목록을 다시 읽다 실패할 때 창이 거절의 글과 함께 통째로 사라지고, 읽기가 되살아나면 빈 창이 다시 뜬다."
- **고친 것(CLI는 Major로 분류).** e2e가 `pg_dump`가 없는 환경에서만 끝나는 `실패`를 기다렸다. CI의 e2e 잡은 리눅스 러너라 도구가 있으면 성공으로 끝나 시간 초과가 날 수 있다. 완료 상태를 `성공|실패`로 넓혔다(`ci.yml`에서 e2e 잡의 `pg_dump` 유무는 확인하지 못했다).
- **남긴 것.** `ActionMenu`의 `busy`일 때 `hover:bg-bg-hover`가 남는 것은 `web-design.md`("쓸 수 없음과 불러오는 중에는 올림·누름의 클래스를 두지 않는다")와 어긋난다. `AccountList`에서 옮겨 온 코드라 이 변경이 만든 결함이 아니고, 백업 화면은 `busy={false}`라 드러나지 않는다. 계정 목록의 몫이라 회고 후보로 둔다.
- **남긴 것(확인 사항).** 예약 시간대가 브라우저와 다르면 실행 주기 칸(예약의 시계)과 날짜 칸(브라우저의 시계)이 서로 다른 시계로 보인다. 명세가 정한 표기다. 포커스가 돌아올 때 `revalidateAll`로 본 쪽 전체를 다시 읽는 것은 훅 머리 주석이 적은 의도한 배치다.

## 봇 회차(PR 699 첫 리뷰)

CodeRabbit(`gh api`로 읽은 인라인 둘)과 claude-review(PR 코멘트 하나)가 헤드 `69588ac`를 처음 리뷰했다. CI 열두 잡은 모두 SUCCESS였다(`tools/wait_ci.py` 출력). 첫 회차라 Minor·Nit도 지적마다 판단했다.

- **고친 것(CodeRabbit Minor).** 백업 안내 한 줄("백업 중이다. 끝나면 새로 고친다.")이 일반 `span`이라 화면 읽기 프로그램이 새로 생긴 글을 알리지 않는다. `ReadSection`의 `actionNote`를 항상 서 있는 `role="status"` 영역으로 바꾸고, 없을 때도 빈 글을 줘 영역이 남게 했다(`undefined`면 줄이 없다). 페이지 시험 "안내 한 줄은 처음부터 서 있던 상태 영역에 글이 들어와 화면 읽기 프로그램이 알린다"를 먼저 썼고 고치기 전에 빨간 것을 `vitest -t "상태 영역"`으로 봤다. 새로 쓴 사실 문장: `ReadSection.tsx`의 "영역째 새로 들어오는 글은 알리지 않는 프로그램이 있어서다."(근거는 같은 파일 머리 설명이 이미 적은 판단이고 이 세션이 화면 읽기 프로그램으로 들어 보지는 않았다. 어림이다).
- **보류한 것(CodeRabbit Minor).** '지금 백업'의 202 뒤 다시 읽은 목록에 새 `백업 중` 행이 아직 없을 수 있고, 그러면 단추가 다시 켜진다. 이 세션이 `src/agent_os/http/backup_admin.py`의 `start()`를 읽어 확인했다. 잠금만 쥐고 작업을 띄워 202를 돌려주고, 행은 작업이 `.partial`을 만든 뒤 목록에 나온다. 그러나 고칠 자리가 서버의 시작 경로(06, 병합 완료)라 이 웹 PR의 몫이 아니고, 웹에서 막으려면 자동 다시 읽기가 필요한데 명세가 금지한다("화면이 스스로 다시 읽지 않는다"). 영향은 한 번 더 누르면 서버가 409로 거절하고 그 글이 보이는 것까지다. 아래 "다음"에 적었다.
- **보류한 것(claude-review Minor).** `BackupListActions`와 `BackupActions`가 같은 모양으로 둘이다. organisms가 `hooks/queries`를 import하지 못하는 층 규칙의 결과이고 `AccountListActions`와 같은 선례다(`.claude/rules/web-workspace.md`의 "organisms는 서버 요청을 props로 받은 처리기로만 일으킨다").
- **보류한 것(claude-review Nit 둘).** `remove` 대 `delete`는 층마다 동사가 갈리는 것이 계정 쪽(`disable`·`unlock`)과 같다. `preview` prop의 두 흐름은 `web-design.md`가 정한 사진 통로이고 지금 규모에서 그대로 둔다고 그 리뷰도 적었다.

## 회고

후보 여덟을 냈다. 승인 둘, 기각 다섯, 일지에만 남김 하나이고 넘긴 것은 없다. 승인은 모두 이 세션에서 반영하지 않고 대기열에 둔다(회차 1이라 더하는 조건에 닿지 않는다). 만료 둘도 닫았다.

- **승인: 확인 창이 목록 데이터의 수명에 묶임(`confirm-dialog-bound-to-list-data`, 1회차).** 사건은 이 세션에서 모양이 다르게 둘 났다. 창이 열 때의 행을 목록에서 다시 찾아 그 행이 사라지면 말없이 닫혔고(셀프 리뷰 두 축), 창이 `ReadSection` 안에 있어 거절 직후 다시 읽기가 실패하면 거절의 글과 함께 사라졌다(CodeRabbit CLI). 층은 `.claude/rules/web-admin.md`의 경로 한정 지침이다. 판정자로 옮길 길이 없다(조합의 모양이다). 되돌림은 PR 하나다. 항목 찾기(`--search ReadSection`·`확인.창`·`DeleteTarget`·`dialog`)에 맞은 항목이 없어 새 항목이다. 다섯 번째 전이라 반영하지 않는다.
- **승인: 출처를 열어 대지 않고 위임문의 말을 티켓의 것으로 적음(`source-attributed-to-wrong-document`, 1회차).** `/backups/now`는 이 세션을 연 위임문의 말인데 일지와 PR 본문에 "티켓은 ~로 적었다"로 옮겼다. 티켓과 명세에서 `/now`를 grep으로 찾아 없는 것을 보고(`git show`로 `origin/dev`의 원문도 열었다), 이 일지와 PR 본문(`gh pr edit 699`)을 고쳤다. 셀프 리뷰 두 축, CodeRabbit CLI, 봇 둘이 지나갔다. 층은 지침이다(출처 귀속은 검사로 판정할 수 없다). 찾은 항목 가운데 닫힌 0020은 수를 세어 닫는 주장의 반례를 다룬 것이라 다른 일이다.
- **일지에만: 부하에서 빨간 시간 시험(306 종류).** 첫 `git commit`의 pre-commit에서 `tests/`의 `test_배출은_줄이_계속_와도_제한_시간에_끝난다`가 한 번 빨갰고 홀로 돌리자 통과해 다시 쳐서 지났다. 306은 이 종류를 받아들이고 닫았으므로(상태 줄) 항목을 잇거나 새로 쓰지 않는다. 이 일지의 앞 절들에는 이 사건이 없어 여기 적는다.
- **기각: 블록 주석 안의 `*/`(세 번, `cadence.ts`).** 타입 검사나 서식 검사가 그 자리에서 빨갛게 알렸다(어느 검사였는지는 세션 기록에서 가르지 않았다. 이미 있는 검사가 알린 것이다).
- **기각: 내가 쓴 e2e가 메뉴 단추가 든 줄로 세어 처음 빨갰다.** e2e가 그 자리에서 잡았다.
- **기각: `git show <rev>:.scratch/…`의 경로 변환(이 회고에서 한 번).** 명령을 치기 전 훅이 알렸다. 알린 대로 `MSYS_NO_PATHCONV=1`로 다시 쳐서 지났다.
- **기각: 사진 개수를 재지 않고 "서른여섯"이라고 말함.** `git status --porcelain`으로 센 40으로 커밋 전에 바로잡았고 일지에는 센 수만 적혔다.
- **기각: `ActionMenu`의 `busy`일 때 남는 `hover:bg-bg-hover`.** 에이전트의 반복 실수가 아니라 `AccountList`에서 옮겨 온 옛 코드의 결함 하나다. 결함은 제품의 몫이라 아래 "다음"에 적는다.
- **만료 둘.** `grep-ignored-venv-empty-result-read-as-absence`와 `probe-subagent-writes-outside-worktree`가 `uv run python tools/queue_open_rows.py`와 `--ref origin/dev`(`git fetch origin` 뒤) 두 출력에 모두 들어 상태를 `만료 2026-12-09 (ADR 0036)`로 고쳤다.

## 다음

- 관리 화면의 `ActionMenu`(`web/apps/admin/components/organisms/ActionMenu.tsx`)는 `busy`일 때도 `hover:bg-bg-hover`가 남아 `.claude/rules/web-design.md`("쓸 수 없음과 불러오는 중에는 올림·누름의 클래스를 두지 않는다")와 어긋난다. 한 줄 고침이고 백업 화면은 `busy={false}`라 드러나지 않는다. 예약 표(11)가 같은 메뉴를 쓰므로 11을 하는 세션이 함께 고치면 된다.
- '지금 백업'이 202를 돌려준 뒤 다시 읽은 목록에 새 행이 아직 없는 틈이 있다(CodeRabbit이 짚었고 `backup_admin.py`의 `start()`를 읽어 확인했다). 서버가 행이 생길 때까지(`.partial`이 만들어질 때까지)만 기다린 뒤 202를 내도록 하는 일은 06의 시작 경로 변경이라 계약(`openapi.json`)은 건드리지 않아도 된다. 웹은 그대로 둔다. 별도 서버 쪽 티켓 후보다.

## 검증

아래는 모두 이 세션이 명령을 쳐서 출력을 본 것이다(리뷰 반영 전의 한 바퀴. 반영 뒤에 다시 돈 것은 위 "다시 돌린 명령"). 어림이 아니다.

- `uv run python tools/run_checks.py`: 종료 코드 0. 출력 끝줄에 `pytest Passed (668.9s)`, `web-verify Passed (727.3s)`가 있다.
- `uv run ruff check .`와 `ruff format --check .`: 둘 다 통과.
- `pnpm -C web/apps/admin exec playwright test`: 처음 한 바퀴는 열아홉 통과, 하나 실패(내가 쓴 `backups.e2e.ts`의 세는 방법 오류). 고친 뒤 `playwright test backups`로 홀로 쳐 통과했다. 고친 뒤 전체 한 바퀴를 다시 치지는 않았다.
- `pnpm -C web run visual`, `visual:widget`, `visual:admin`을 `&&`로 이어 친 한 번이 종료 코드 0.
- 봇 회차 반영(안내 줄을 상태 영역으로) 뒤: 페이지 시험 378, `typecheck`, `lint`, 관리 화면 스토리 222를 쳐 통과했고, `pnpm -C web run visual:admin`을 다시 쳐 종료 코드 0이었다(이 세션이 명령을 치고 출력을 봤다). 위젯과 디자인 시스템 패키지의 사진은 이 반영이 건드리지 않아 다시 치지 않았다.
- 로컬 모델 시험(`llm_local`)은 치지 않았다. `docs/constitution/operations.md` LLM 테스트의 범위(`src/agent_os/adapters/` 전체, `core/loop.py`·`core/model.py`·`core/run.py`, `channel/`, `main.py`, 로컬 모델 시험 자신, 두 라이브러리의 판)를 이 세션이 Grep으로 열어 읽었고(코드를 읽어 맞댄 것), 이 변경은 `web/`와 `docs/`와 `.scratch/`만 건드려 그 경로가 하나도 없다.
