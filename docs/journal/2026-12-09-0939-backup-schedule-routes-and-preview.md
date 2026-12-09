# 2026-12-09 (09:39) 백업 예약 경로와 미리보기 (ops-backup-upgrade 07)

브랜치 `feature/07-backup-schedule-routes-and-preview`, 워크트리 `.claude/worktrees/frosty-hermann-f86353`. 모델 Sonnet 5.5. 티켓은 `.scratch/ops-backup-upgrade/issues/07-backup-schedule-routes-and-preview.md`다. 고정점은 `origin/dev` `acee20e36`(06의 병합 커밋)이다. 이 PR은 `openapi.json`에 경로 여섯과 정의 몇 개를 더하는 계약 변경이고 깨는 변경은 아니다.

## 사용자 프롬프트

이 세션은 다른 세션(`local_2bd44e78-8dc0-4a6d-ac4f-f35670f8e00a`)이 연 것이라 사용자가 직접 친 말은 없고, 결정을 사용자에게 묻지 않았다. 위임문의 핵심은 이렇다.

> 사용자(위임한 세션): 티켓 `.scratch/ops-backup-upgrade/issues/07-backup-schedule-routes-and-preview.md`를 끝까지 구현하고 PR을 연다. 예약 경로 여섯과 미리보기, 계약과 생성한 api-client 타입을 같은 커밋에 싣는다. 08(예약 감시)과 09(경고 경로)가 이 티켓에 막히므로 PR 본문에 적는다. 10(관리 화면)은 다른 세션이 하니 `web/apps/admin`은 건드리지 않는다. 04(#697)가 먼저 병합되면 `origin/dev`를 합쳐 충돌을 푼다.

## 만든 것

- **규칙과 포트(`agent_os.http.backup_schedules`).** 크론 식 검사(`check_cron`), 시간대 검사(`zone_of`), 위반 목록(`violations_of`), 다음 실행 셋 계산(`next_runs`), 놓침 판정(`missed_at`), 가장 최근 기록 고르기(`last_of`)와 예약 표 포트(`ScheduleStore`, `ScheduleWork`)다. 규칙이 `http`에 있어 가짜 포트로는 판정을 피할 수 없다.
- **작업(`http/backup_schedule_admin.py`).** `ScheduleAdmin`이 목록, 만들기, 고치기, 켜고 끄기, 지우기, 미리보기를 맡는다.
- **관리 경로(`admin/backup_schedules.py`).** 여섯 경로(`list_backup_schedules`, `create_backup_schedule`, `update_backup_schedule`, `set_backup_schedule_enabled`, `delete_backup_schedule`, `preview_backup_schedule`)와 권한 표의 여섯 줄(`manage_backups`)이다.
- **어댑터(`adapters/postgres/backup_schedules.py`).** 예약 표를 읽고 쓰며 `lock`이 줄을 `FOR UPDATE`로 잠가 읽는다.
- **조립.** `server.create_app`과 `main.py`가 `schedules`를 받고, `tools/export_openapi.py`에 스키마만 만드는 스텁을 뒀다.
- **의존성.** `cronsim>=2.9,<3`과 `tzdata>=2026.6`을 `pyproject.toml`과 `uv.lock`에 더했다. `docs/constitution/tech.md`의 "아직 선언하지 않았으며"를 고쳤고 헌법 판을 3.1.17로 올렸다.
- **계약과 타입.** `openapi.json`, `web/packages/api-client/src/generated/openapi.ts`, 경로 목록을 고정하는 `clients.test-d.ts`.
- **규칙 문서.** `.claude/rules/http.md`(라우터 여섯), `admin.md`(백업 예약 경로 항목), `adapters.md`(예약 표 어댑터 항목)와 카나리아 명세 셋.
- **시험.** `tests/test_backup_schedule_rules.py`(규칙), `tests/test_server.py`(경로·권한·검사·미리보기·`last`·`missed_at`), `tests/adapters/test_postgres_backup_schedules.py`(진짜 데이터베이스, 8개), `tests/test_permissions.py`, 가짜 포트 `tests/fake_schedules.py`.

## 티켓이 정하지 않아 이 세션이 고른 것

- 경로 파라미터 이름은 `{schedule_id}`다. 티켓은 `{id}`라고 적었지만 계약의 다른 경로가 `{name}`, `{run_id}`처럼 무엇인지 드러내는 이름을 쓴다. 생성 타입에서 `path.schedule_id`로 읽힌다. PR 본문에 적었다.
- 크론 식은 200자까지만 받는다(`MAX_CRON_LENGTH`). 계약의 `maxLength`와 규칙이 같은 상수 하나를 쓴다.
- 꺼진 예약을 고쳐도 다음 실행은 빈 채다(켜야 계산한다). 티켓의 "켜질 때 계산하고 꺼질 때 비운다"를 그대로 읽었다.
- 예약을 지워도 그 예약이 만든 백업은 볼륨에 남는다. 티켓 조건이고 `admin.md`에 적었다.
- 서머타임으로 같은 시각이 두 번 나는 날은 한 번만, 없는 시각은 건너뛴 다음 시각으로 센다(시험에 뉴욕의 가을과 봄을 뒀다).

## 시험과 구현에서 드러난 것

- 계약의 실행 상태 어휘는 `succeeded|failed|running`인데 규칙의 낱말은 `success`다. 관리 층에서 옮긴다. 시험이 처음에 `"success"`를 기대해 빨갰고 시험을 고쳤다.
- 권한 표 전수 시험(`tests/test_permissions.py`)은 계약을 다시 뽑기 전까지 빨갰다. `tools/export_openapi.py`와 `pnpm -C web run generate:api-client`로 다시 뽑았다.
- 러너의 `web-verify`가 `clients.test-d.ts`의 경로 목록에서 빨개졌다. 새 경로 넷(`/backup-schedules`, `/backup-schedules/preview`, `/backup-schedules/{schedule_id}`, `/backup-schedules/{schedule_id}/enabled`)을 손으로 더했다. 06 일지가 같은 일을 적었는데도 경로를 더한 직후에 이 목록을 먼저 고치지 않았다.
- ruff의 `boolean-type-hint-positional-argument`가 `_record_of`를 잡아 함수를 없애고 `ScheduleRecord(*row)`로 읽게 했다. 긴 주석 줄은 `tools/rewrap_comments.py`로 접었다.
- 700줄 가까운 heredoc은 훅이 막아(40줄 상한) Write 도구로 파일을 쓰고 이었다.

## 셀프 리뷰(표준 축 + 명세 축)

기준 `origin/dev` `acee20e36`, 두 축을 서브에이전트로 돌렸고(표준 축은 sonnet·high) Critical은 없었다. 아래는 보고를 이 세션이 코드로 다시 본 뒤의 판정이다.

**고친 것**

| 지적 | 판정 | 처리 |
|---|---|---|
| 가을 서머타임이 끝나는 날의 반복 시각(`fold=1`)에서 `cronsim`이 이미 지난 시각을 "다음 실행"으로 돌려준다(고정 시각 크론) | 유효. 재현했고 시험을 먼저 썼다 | `next_runs`가 UTC로 옮겨 `after`보다 뒤인 것만 받는다. 시험에 `fold` 사례를 더했다 |
| 크론 길이 상한이 100과 200으로 둘이었다(라우터와 규칙) | 유효 | `MAX_CRON_LENGTH = 200` 한 상수를 둘이 쓴다 |
| `cronsim`에 위쪽 한계가 없다 | 유효 | `<3`을 더하고 `tech.md`를 고쳤다 |
| 시간대 이름에 `\`가 든 값이 `zoneinfo`에서 예외로 샌다 | 유효 | `zone_of`가 `\`가 든 이름을 거절하고 시험을 더했다 |
| 시험 이름 `test_31일_예약…`이 실제 동작과 달랐다 | 유효 | 이름을 동작대로 바꿨다 |

**남긴 것과 이유**

- `"succeeded" if row.status == "success"` 옮김이 `admin/backups.py`와 `admin/backup_schedules.py`에 둘이다(Duplicated Code). 둘째 사용처라 뽑지 않았고 셋째가 생기면 뽑는다.
- `(cron, timezone, keep)`이 함께 다닌다(Data Clumps). 계약의 `BackupScheduleFields`가 이미 그 묶음이고 규칙 층은 낱값을 받는다. 번거롭지 않아 두었다.
- 불리언 키워드 인자(`enabled=`)는 포트 시그니처가 이름으로만 받게 해 위치 인자 위험이 없다.
- 명세 `spec.md`에 08이 할 일을 미래형으로 적은 문장이 남아 있다. 역사로 맞아 고치지 않았다.

## 검증 결과

**러너(`uv run python tools/run_checks.py`) 첫 두 바퀴는 빨갰고 둘 다 이 변경이 고정 목록을 늘리고도 그 목록을 고치지 않은 것이었다.** 로컬 명령은 모두 손으로 쳤다.

- 첫 바퀴: `web-verify`가 `clients.test-d.ts`의 경로 목록(`keyof OperatorPaths`)에서 빨갰다. 새 경로 넷을 더했고 `pnpm -C web verify`를 다시 쳐 종료 코드 0으로 끝났다.
- 같은 첫 바퀴의 pytest가 `FakeDatabase`에 `backup_schedules()`가 없어 `serve`를 띄우는 시험(`tests/test_main.py`, `tests/test_serve_server_lock.py`, `tests/channel/cli/test_interrupt.py`)과 스키마 이름 목록 시험(`tests/channel/http/test_router.py`의 `EXISTING_COMPONENTS`)에서 많이 빨갰다. `FakeDatabase`에 `UnusedSchedules`를 돌려주는 `backup_schedules()`를 더하고 목록에 새 이름 일곱을 더했다. 그 네 파일을 다시 쳐 426개가 통과했다.
- 둘째 바퀴: pytest 9342개 통과, 1개 실패였다. 실패는 `tests/test_operator_accounts_on_runs.py`의 "권한 표의 권한 줄은 모두 실제 라우트로 밟는다"로, 예약 경로 여섯의 행이 없었다. 여섯 행(`_SCHEDULE_ID` 상수 하나)을 더하고 그 파일과 `tests/test_permissions.py`를 다시 쳐 72개가 통과했다. 같은 둘째 바퀴에서 check-ticket, check-notes, lint-imports, zizmor, check-instructions, check-type-escapes, pyright, pyright-linux, run-hooks, web-verify는 통과였다.
- 린트 둘: `ruff check`는 통과, `ruff format --check`는 2860파일 이미 정리됨이다.
- `-m llm`: 24개 통과(399.96초). `main.py`와 `adapters/`를 바꿔 쳤다.
- 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`): 19개 통과(1.6분). 서버 라우트와 api-client를 바꿔 쳤다.
- 카나리아: 새 규칙 문서 셋의 명세를 실제 실행으로 쳐 셋 모두 통과 4다(각 명세의 `# 최신 결과:`).

## 회고

후보 2개를 냈다. 승인 0, 기각 2, 넘김 0이다. 만료할 항목을 가리는 `tools/queue_open_rows.py` 검색(`clients.test-d`, `FakeDatabase`, `EXISTING_COMPONENTS`, `_GATED`)에는 맞은 항목이 없었다.

| 후보 | 판정 | 근거가 된 조건 |
|---|---|---|
| 새 경로를 더하면 고정 목록을 쓰는 시험 넷(`clients.test-d.ts`의 경로 목록, `EXISTING_COMPONENTS`, `_GATED`, `FakeDatabase`의 포트 메서드)을 따로따로 고쳐야 하고, 러너를 두 바퀴 돌려서야 모두 드러났다 | 기각 | 넷 모두 이미 있는 검사(web-verify, pytest)가 그 자리에서 빨갛게 알렸다. 06 일지의 회고가 같은 사건(경로 목록)을 같은 이유로 기각했다. 이 세션이 새로 한 것은 목록을 먼저 grep하지 않고 러너에 맡긴 것뿐이다 |
| 크론 `fold=1` 구간의 지난 시각 같은 외부 라이브러리의 경계 동작은 시험을 먼저 쓰는 것으로 잡는다 | 기각 | 셀프 리뷰 표준 축이 코드를 읽어 잡았고 시험을 먼저 써서 고쳤다. 사건이 하나이고 층이 이미 시험이다 |

이 세션에서 반영한 것은 없고 대기열에 둔 것도 없다.

## 다음

- **08(예약 감시)과 09(경고 경로)가 풀린다.** 예약 표와 읽기 쪽 규칙(`next_runs`, `missed_at`, `last_of`)이 계약에 올랐다. 08은 같은 `ScheduleStore`의 `lock`으로 줄을 잠가 실행한다.
- **10(관리 화면)이 이 경로 위에 선다.** 경로 파라미터 이름이 `schedule_id`임을 생성 타입에서 확인한다.
