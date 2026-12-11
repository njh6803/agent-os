# 2026-12-10 (19:58) 관리 화면: 백업 예약 표, 예약 창, 경고 (ops-backup-upgrade 11)

브랜치 `feature/11-admin-backup-schedule-screen-and-warning`, 워크트리 `.claude/worktrees/11-admin-backup-schedule-screen-and-warning`(기준 `origin/dev`). 모델 Sonnet 5.5.

## 사용자 프롬프트

> 사용자: 다음 진행할 티켓 진행

지시문 없이 시작해 티켓 11(막는 07, 09, 10이 모두 병합됨)을 골랐다. 시작 전에 `sync-design-system 확인`을 돌렸고 결과는 `clean`이었다.

## 만든 것

백업 화면(`web/apps/admin`)에 예약 구역과 경고를 더했다.

- 예약 표(`organisms/BackupSchedules`): 행마다 켜고 끄는 스위치(라벨이 주기), 시간대, 다음 실행(그 예약의 시간대), 보관 수, 상태, 마지막 실행과 종료(이 브라우저의 시간대), 줄 끝 메뉴(수정, 삭제). 예약이 없으면 처음 상태 칸이 서고 꺼진 예약의 다음 실행은 "꺼져 있다", 제때 돌지 않은 예약은 같은 칸에 경고 아이콘과 "04:30에 돌지 않았다"가 선다. 좁은 폭은 가로줄 목록이다.
- 예약 창(`organisms/ScheduleFormDialog`): 주기, 요일·날짜, 시각, cron 표현식, 시간대, 보관 수. 두 칸이 서로를 따라 바뀌고 입력이 멈춘 0.3초 뒤에 `preview_backup_schedule`을 한 번 부른다. 422는 칸 아래에 선다. 고칠 때 시간대는 저장된 값으로 열고 브라우저 선택지에 없으면 더한다.
- 삭제 확인 창(`organisms/DeleteScheduleDialog`), 경고 알림(네 가지 글)과 '백업' 메뉴 옆 경고 세모(`GET /backup-status`, 접근 이름 "백업 확인 필요").
- 새 부품은 앱의 `molecules/SelectField`(디자인 시스템에 Select가 없어 같은 토큰 클래스로 지은 라벨 부품), `molecules/BackupStatus`(목록에서 옮김)이다. `atoms/cadence`에 `buildCron`·`clockText`·`parseClock`, `atoms/clock`에 시간대 시계 함수를 더했다.
- 10에서 이월된 `ActionMenu` 수정: 처리 중(`busy`)일 때 hover 클래스를 뺀다(10의 일지 "다음"이 11 몫으로 넘긴 것).

## 검증

- admin 시험 787개 통과(페이지 시험 `BackupsPage.schedules.test.tsx` 새로, 단위 시험 `cadence`·`clock`).
- `pnpm -C web verify`가 종료 코드 0으로 끝났고 출력의 요약은 3969 통과, 1 건너뜀이다. 건너뛴 시험이 어느 것인지는 보지 않았다. 타입체크, eslint, prettier, `uv run ruff check .`, `uv run ruff format --check .`는 각각 손으로 쳐서 통과했다.
- 관리 화면 e2e 21개 통과(새 시험: 예약을 만들고 끄고 지운다).
- 사진 비교: `visual:admin:update`로 정답을 다시 만들고 `visual:admin` 248개 통과. 바뀐 기존 사진은 `BackupList`의 dark·empty·list·menu-open·running(위에 예약 구역이 더해졌다). 새 사진은 BackupList(schedules, first-state, all-off, schedule-missed, latest-failed, schedule-menu-open), ScheduleFormDialog(weekly, custom, invalid-cron, monthly-31, edit, dark), DeleteScheduleDialog(confirm, custom-cron, dark), AdminFrame(backups-warning). 일부를 눈으로 봤다(넓은 폭 예약 표, 좁은 폭 제때 돌지 않음, 예약 창 매주). 표에는 스위치와 cron 줄이, 좁은 폭에는 줄 목록과 경고가 선다.

## 셀프 리뷰(`/code-review`, 고정점 `004cffa7e`, 파일 36개, 미추적 9개)

표준 축과 명세 축 서브에이전트가 코드와 확정 화면 파일을 읽고 낸 보고다. 근거는 그들이 코드를 읽은 것이고, 아래 고친 것 가운데 첫째와 둘째는 내가 먼저 실패하는 시험을 쓰고 `vitest`로 빨강을 본 뒤 고쳤다. 셋째(지난 422 글)는 고친 뒤에 시험을 써서 빨강을 보지 못했고, 시험이 통과한 것만 확인했다.

고친 것:

- Major(표준 축): '직접 적기'를 고르면 cron 칸이 지금 고른 표현식이 아니라 창을 열 때의 값으로 돌아갔다. 고르는 순간의 표현식을 이어받게 했다.
- 명세 축: `05 4 * * *`처럼 앞에 0이 붙은 숫자를 매일로 읽어 고치기 창이 `5 4 * * *`로 다시 지어 보냈다(보관 수만 바꿔도 저장된 글자가 바뀐다). `readCron`이 앞의 0 없는 숫자만 읽게 했다.
- 명세 축: 저장의 422 글이 주기를 바꿔 표현식이 달라져도 cron 칸에 남았다. 422를 받은 때의 표현식·시간대를 기억해 같을 때만 보인다.
- `formatZoned`(`formatMinute`을 그대로 부르기만 함), `cadence.ts`의 `clockOf` 별칭을 지우고 `key` 중복 조립을 줄였다. 문서 주석의 경고 "셋"을 넷으로 바로잡았다.
- 명세 `spec.md`와 티켓 11 본문의 어긋난 글을 확정 화면에 맞췄다. 제때 돌지 않은 시각은 "상태 칸"이 아니라 다음 실행 칸에, 꺼진 예약의 다음 실행은 "비며"가 아니라 "꺼져 있다"가 서며, "예약 추가"는 "예약 생성"이다.

첫 커밋 시도는 pre-commit의 변이 표 검사(`check-mutations`)에 막혔다. 웹 검증과 pytest는 통과했다. `.scratch/admin-style/probes/run_list_mutations.toml`의 변이 둘이 `clock.ts`에서 찾는 원문(`hourCycle: "h23",`)이 내가 더한 `zoneClock`이 `localClock`의 옵션을 베껴 쓴 탓에 두 번 나왔다. 표를 고치지 않고 옵션을 `clockIn(timeZone)` 한 곳으로 모아 원문이 한 번만 나오게 했다. 고친 뒤 `uv run python tools/mutate.py --check <표>`로 원문이 한 번씩인 것을 보았고, 표를 돌려(`PYTHONUTF8=1 uv run python tools/mutate.py <표>`) 변이 셋이 기대대로 빨강이 되는 것을 보았다.

남긴 것과 이유(Minor와 Nit, 판단 항목):

- `ScheduleActions`가 `BackupList.tsx`와 훅에 같은 모양으로 둘이다. 기존 `BackupListActions`가 같은 패턴이라 따랐다.
- `SelectField`의 라벨·도움말·오류 골격이 `TextField`와 닮았다. 디자인 시스템이 Select를 갖게 되면 그쪽으로 옮긴다(ADR 0026).
- `BackupList.tsx`가 목록과 예약 대화상자를 함께 든다. 예약 쪽을 옮기는 정리는 이 티켓의 범위를 넘는다.
- `toggle(schedule, { enabled })`의 옵션 객체는 불리언 매개변수 금지 규칙(eslint)을 따른 것이다.
- 접근성 Nit: 예약 표의 주기 칸이 행 머리(`th scope="row"`)가 아니고 `caption`과 `h2`가 같은 글이다. 스토리 브라우저 시험의 axe는 통과했다(`pnpm -C web verify`). 행 머리로 바꿀지는 따져 보지 않았다.
- 확정 화면에 없는 보충 문구(보관 수 오류, 시각 오류, 미리 보기의 계산 중·실패)는 그 상태를 그리지 않은 화면의 빈칸이라 넣었다.

다시 돌린 명령: 위 검증 절의 명령을 고친 뒤에도 admin 시험(787)과 타입체크·eslint·prettier를 다시 돌려 통과했다. 사진은 정답을 다시 만들지 않고 `pnpm -C web visual:admin`만 다시 쳐서 종료 코드 0으로 끝났다(고친 것이 정답 사진을 바꾸지 않았다). 전체 게이트의 손으로 치는 다섯은 커밋의 pre-commit 결과로 갈음한다.

## 회고

후보를 새로 올리지 않는다. 한 가지만 적어 둔다. 고르는 칸과 글 칸이 서로를 따라 바뀌는 부품은 한쪽에서 다른 쪽으로 넘어가는 순간의 값을 시험 목록에 넣어야 한다. 이번에는 되돌아오는 방향(직접 적기에서 매일로)만 시험했고 넘어가는 방향이 빠져 셀프 리뷰가 잡았다.

## 인계(커밋 뒤)

세션 컨텍스트가 문턱(20만 토큰)을 넘은 채 단계 경계 `커밋 뒤`에 와서 인계한다(`next-session` `handoff.md`). 커밋 `8e7432885`까지 했고 푸시와 PR이 남았다. 세션 제목은 `feature/11-admin-backup-schedule-screen-and-warning`이었다. 새 세션에 줄 지시문은 아래와 같다.

```
다음 작업: .scratch/ops-backup-upgrade/issues/11-admin-backup-schedule-screen-and-warning.md. 백업 화면에 예약 표, 예약 창, 경고를 더한 티켓의 푸시, PR, 병합이 남았다
다음 단계: PR 반영·병합
어디서: 새 세션. 이 세션이 워크트리에 있어 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 다음 진행할 티켓 진행
브랜치: feature/11-admin-backup-schedule-screen-and-warning
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-10-1958-admin-backup-schedule-screen.md
이어받을 상태: 인계: 커밋 뒤(일지 docs/journal/2026-12-10-1958-admin-backup-schedule-screen.md). 티켓 11의 구현, 셀프 리뷰 반영, 사진 정답, e2e, 일지, 티켓 done을 커밋 하나(8e7432885)에 마쳤고 푸시와 PR은 아직이다. 새 티켓(14, 15, 16)을 고르지 않고 이 티켓의 푸시, PR, 봇 회차, 병합을 이어 간다. PR 본문에는 일지의 검증 절에 적은 바뀐 기존 사진 다섯 종류(BackupList의 dark, empty, list, menu-open, running)와 ActionMenu 이월 수정의 근거(티켓 10의 일지 다음 절)를 적는다. PR 직전 리뷰에 밀 주장은 이 커밋이 새로 쓴 문장이다. `atoms/cadence.ts`의 `numberIn` 주석, `organisms/BackupList.tsx`의 문서 주석(경고 넷), `.scratch/ops-backup-upgrade/spec.md`의 다음 실행 칸 두 문장, `atoms/clock.ts`의 `clockIn` 주석이다.
확인할 선행 조건: 마지막 셀프 리뷰 반영(ScheduleFormDialog, readCron, clockIn 정리) 뒤에 관리 화면 e2e는 다시 돌리지 않았고 사진 비교는 clockIn 정리 앞에서 돌았다. 두 검사 모두 CI만 도는 것이라 푸시 전에 `pnpm -C web/apps/admin exec playwright test`와 `pnpm -C web visual:admin`을 쳐 보는 편이 안전하다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-10T11:41:59Z

## 이어받은 세션: PR 직전 검사와 리뷰 반영

인계대로 푸시 전에 CI만 도는 검사 둘을 다시 쳤다. 관리 화면 e2e 21개가 통과했고(`pnpm -C web/apps/admin exec playwright test`), `pnpm -C web visual:admin`은 248개가 통과했다(clockIn 정리 뒤의 코드 기준, 정답 사진은 다시 만들지 않았다). 이 세션의 `sync-design-system 확인`은 `clean`(할 일 `continue`)이었다.

PR 직전 CodeRabbit CLI(`coderabbit-review` 서브에이전트, 0.7.5, `Seat: not assigned`)는 종료 코드 0으로 `review_completed`를 냈고 지적 둘, 서브에이전트가 직접 더한 것 둘이었다. 인계가 짚은 새 문장 넷(`numberIn` 주석, `BackupList.tsx` 문서 주석, `spec.md`의 다음 실행 칸, `clockIn` 주석)은 서브에이전트가 코드와 대조했고 `BackupList.tsx` 주석 한 곳만 어긋났다. 아래 판정 가운데 앞의 둘은 내가 코드를 직접 읽어 근거를 확인했고, 뒤의 둘은 서브에이전트가 코드를 읽고 낸 판정이라 내가 다시 확인하지 않았다.

- 유효, 고침(Minor, 코드를 읽어 확인): 경고를 다시 읽다 실패해도 옛 경고 알림과 '백업' 옆 세모가 남았다. `BackupsPage`와 `AdminScreen`이 `status.data`만 보고 `status.error`를 보지 않아 서버 데이터를 다시 읽다 실패하면 이미 보인 것을 지우고 실패만 보인다는 `.claude/rules/web-admin.md`의 규칙과 어긋났다. 먼저 페이지 시험을 써서 `vitest run --project pages`로 빨강을 본 뒤(세모가 남아 `expected … to be null`) `hooks/queries/backups`의 `shownWarning`으로 두 곳을 모았다. 고친 뒤 `apps/admin/components/pages` 시험 406개가 통과했다. 실패 알림은 세우지 않는다(경고를 모르는 것이 경고가 있다는 것은 아니라는 `AdminScreen`의 옛 주석의 뜻을 따랐다).
- 유효, 고침(Minor, 코드를 읽어 확인): `BackupList.tsx` 문서 주석이 목록이나 예약 한쪽을 읽지 못하면 그 쪽의 실패만 보인다고 적었으나 `ReadSection`은 `above`(경고 알림, 쓰기 실패 알림)를 오류와 상관없이 그린다(`ReadSection.tsx:156`을 읽었다). 주석을 코드에 맞췄다. 주석만 고쳐서 시험은 없다.
- 유효, 남김(Minor, 서브에이전트가 코드를 읽은 판정): 예약 스위치가 켜고 끄는 요청이 가는 동안 바쁨 표시가 없다. 서브에이전트는 `toggling`이 겹친 클릭을 막아 이중 요청 위험은 없고 피드백 문제뿐이라고 보았다. 스위치 자체의 불러오는 중 모양은 디자인 시스템과 사진 비교를 건드려 이 티켓 밖이다. 고치는 값은 서브에이전트의 어림으로 3개 파일 10줄 안팎에 시험 하나다.
- 오탐(CLI가 Major로 낸 지적, 서브에이전트가 코드를 읽은 판정): `useScheduleActions`의 `reload`가 쓰기 성공을 실패로 덮어 예약을 다시 만들게 한다는 지적이다. 서브에이전트는 `reload`가 SWR `mutate` 셋을 `Promise.all`로 묶은 것이고 `mutate`는 재조회가 실패해도 던지지 않고 그 키의 `error`로 둔다고 읽었다(같은 파일 `useBackupActions`와 같은 방식).

바뀐 것: `hooks/queries/backups/index.ts`(`shownWarning`), `pages/BackupsPage.tsx`, `pages/AdminScreen.tsx`, `organisms/BackupList.tsx`(주석), `BackupsPage.schedules.test.tsx`(시험 하나). 고친 곳이 읽기 실패 때만 달라지는 분기라 스토리의 모양은 그대로일 것으로 보고 정답 사진은 다시 만들지 않았다(어림이다. 이 고침 뒤에 `visual:admin`은 다시 치지 않았다).

## 인계(PR 연 뒤)

둘째 세션이 PR 705(https://github.com/njh6803/agent-os/pull/705, 머리 `b695f3e8d`)를 연 뒤 세션 컨텍스트가 문턱을 넘어 단계 경계 `PR 연 뒤`에서 인계한다(`next-session` `handoff.md`). 앞 절의 검사와 리뷰 반영, 푸시, PR 본문까지 마쳤고 봇 회차와 병합이 남았다. 세션 제목은 `feature/11-admin-backup-schedule-screen-and-warning`이었다. 새 세션에 줄 지시문은 아래와 같다.

```
다음 작업: .scratch/ops-backup-upgrade/issues/11-admin-backup-schedule-screen-and-warning.md. 백업 화면에 예약 표, 예약 창, 경고를 더한 티켓의 PR 705 봇 회차와 병합이 남았다
다음 단계: PR 반영·병합
어디서: 새 세션. 이 세션이 워크트리에 있어 git worktree list에서 그 브랜치가 체크아웃된 자리를 찾아 워크트리면 EnterWorktree(path)로 들어가고 주 체크아웃이면 거기서 잇는다
시작 프롬프트: 다음 진행할 티켓 진행
브랜치: feature/11-admin-backup-schedule-screen-and-warning
모델: Sonnet 5.5 / high. 2의 잇는 지시문
읽을 것: docs/journal/2026-12-10-1958-admin-backup-schedule-screen.md
이어받을 상태: 인계: PR 연 뒤(일지 docs/journal/2026-12-10-1958-admin-backup-schedule-screen.md). PR 705를 열었고 푸시한 머리는 b695f3e8d다. 커밋은 둘이다(티켓 11 구현, PR 직전 리뷰 반영). PR 본문은 이미 채웠다. 첫 @coderabbitai review 코멘트는 아직 남기지 않았으니 새 세션이 merge.md 2(봇 회차)대로 남기고 대기를 띄운다. 일지의 이 절과 open-session 줄은 커밋하지 않았다. 봇 회차에 고칠 것이 없어도 병합 전에 일지를 푸시해야 한다(merge.md 4). PR 직전 CodeRabbit 리뷰에서 남긴 지적은 예약 스위치 바쁨 표시(Minor)뿐이고 PR 본문의 남긴 위험에 적었다. 봇이 같은 지적을 다시 내도 이 티켓에서는 고치지 않고 보류 이유를 PR 코멘트와 일지 다음 절에 남긴다.
확인할 선행 조건: 둘째 커밋(경고 재조회 실패 처리) 뒤에는 관리 화면 e2e와 visual:admin을 다시 치지 않았다. CI의 e2e 잡과 visual 잡 결과로 확인한다
이번 요청 범위: PR과 병합까지
```

open-session을 부른다 2026-12-10T12:36:00Z

## 이어받은 세션: 봇 회차

셋째 세션이 PR 705(머리 `b695f3e8d`)에 `@coderabbitai review`를 남기고 `wait_ci`로 기다렸다. `tools/wait_ci.py 705`의 출력(손으로 본 것)에서 검사 열둘(`python`, `web`, `e2e`, `e2e-widget`, `e2e-portal`, `e2e-standalone`, `visual`, `verify`, `ticket`, `title`, `claude-review`, CodeRabbit)이 SUCCESS였고 `llm`만 건너뜀이었다. 둘째 커밋 뒤에 로컬에서 다시 치지 않았던 관리 화면 e2e와 `visual`도 CI에서 통과한 것이다. CodeRabbit(`Review completed`)이 이 PR에 낸 첫 리뷰는 Minor 다섯이고 Critical·Major는 없다. claude-review는 Minor 둘, Nit 하나이고 Critical·Major는 없다고 적었다. 둘 다 이 PR에서 첫 회차라 지적마다 판단했고, 아래 지적은 모두 고치지 않고 보류했다. 판정은 `ScheduleFormDialog.tsx`와 `BackupList.tsx`를 읽고 낸 것이고 시험을 돌려 재현하지는 않았다.

CodeRabbit:

- 지난 미리 보기 응답이 현재 결과를 덮는다(`ScheduleFormDialog.tsx:176`). 코드를 읽으니 늦게 온 A 응답이 `answer`를 A의 열쇠로 바꾸면 화면에는 잠깐 미리 보기가 사라진다. 그런데 이펙트가 `answer`에 기대고 있어 열쇠가 다시 달라진 것을 보고 B를 한 번 더 묻는다. 결국 B의 답으로 돌아오므로 잘못된 값이 남지는 않고 깜빡임과 요청 한 번이 더 든다. 보류.
- 보관 수의 서버 오류가 고친 값 아래에 붙는다(`ScheduleFormDialog.tsx:215`). 저장 요청이 가는 동안 보관 수를 고쳤고 그 사이 422가 도착해야 일어난다. 칸을 고치면 오류는 지워지고(355행) 다시 저장하면 새 값으로 검사되므로 잘못 저장되지는 않는다. 보류.
- 예약 A를 바꾸는 중 예약 B의 스위치를 누르면 B의 변경이 조용히 버려진다(`BackupList.tsx:215`). `toggling`이 겹침을 막는 것이 맞고, 알림이 없는 점이 문제다. 앞서 PR 직전 리뷰가 낸 '예약 스위치 바쁨 표시'와 같은 뿌리(스위치가 요청 중임을 모른다)라 함께 다룬다. 스위치에 요청 중 표시를 주려면 디자인 시스템 Switch와 사진 비교를 건드려 이 티켓 밖이다. 보류하고 아래 "다음"에 넘긴다.
- 삭제 확인 창의 "삭제하는 일도 멈춘다" 안내가 실행 중인 백업이 끝난 뒤의 보관 처리와 어긋난다(`DeleteScheduleDialog.tsx:50`). 확정 화면의 글이고 서버 동작(실행 중인 백업이 끝나면 옛 백업을 지울 수 있음)에 대한 문구를 바꾸는 일이라, 화면 글을 정하는 쪽의 판단이 먼저다. 보류하고 아래 "다음"에 넘긴다.
- 브라우저의 `Intl`이 서버가 받은 시간대를 거부해 대체 시간대로 그리면 이름과 시각이 어긋난다(`clock.ts:59`). 서버의 시간대 목록과 브라우저의 `Intl`이 갈릴 때만 일어난다. 보류.

claude-review(Minor 둘, Nit 하나)는 PR 직전 리뷰 절의 "남긴 것과 이유"와 같은 항목이고, `BackupList.tsx`가 커진 것은 후속으로 남기라고 적었다. 그대로 두었다.

## 다음

예약 스위치와 삭제 확인 창에서 보류한 둘이 남았다. (1) 예약 스위치가 켜고 끄는 요청 중에 바쁨 표시를 갖게 하고, 다른 예약의 스위치를 누른 변경이 조용히 버려지지 않게 한다(디자인 시스템 Switch의 불러오는 중 상태와 `visual:admin` 정답 사진을 건드린다). (2) `DeleteScheduleDialog`의 "삭제하는 일도 멈춘다" 안내를 실행 중인 백업이 끝난 뒤의 보관 처리까지 말하도록 고칠지 정한다(화면 글이라 확정 화면 쪽 판단이 먼저다). 둘 다 티켓 14·15·16이 닫힌 뒤 따로 티켓으로 올릴지 사용자가 정한다.

남은 티켓은 14(단독 배포 백업과 복원 왕복, 막는 04·05는 병합됨), 15(배포 안내, 막는 12·14), 16(Agent OS 쪽 복원의 같은 틈, 막는 04·05)이다. 14와 16은 막는 것이 없어 서로 나란히 할 수 있고 15는 14 뒤다. 기능의 `**끝:**` 줄은 마지막 티켓을 닫는 커밋이 쓴다.
