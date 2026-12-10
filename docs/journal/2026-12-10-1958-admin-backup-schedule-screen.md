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

## 다음

남은 티켓은 14(단독 배포 백업과 복원 왕복, 막는 04·05는 병합됨), 15(배포 안내, 막는 12·14), 16(Agent OS 쪽 복원의 같은 틈, 막는 04·05)이다. 14와 16은 막는 것이 없어 서로 나란히 할 수 있고 15는 14 뒤다. 기능의 `**끝:**` 줄은 마지막 티켓을 닫는 커밋이 쓴다.
