# 2026-12-09 (21:35) 백업 경고 상태 경로 (ops-backup-upgrade 09)

브랜치 `feature/09-backup-warning-status-route`, 워크트리 `.claude/worktrees/09-backup-warning-status-route-82d2ab`. 모델 Sonnet 5.5. 티켓은 `.scratch/ops-backup-upgrade/issues/09-backup-warning-status-route.md`다. 고정점은 `origin/dev` `04255f231`(07의 병합 커밋)이다. 이 PR은 `openapi.json`에 경로 하나와 정의 둘(`BackupStatus`, `BackupWarning`)을 더하는 계약 변경이고 깨는 변경은 아니다.

## 사용자 프롬프트

이 세션은 다른 세션(`local_2bd44e78-8dc0-4a6d-ac4f-f35670f8e00a`)이 연 것이라 사용자가 직접 친 말은 없고, 결정을 사용자에게 묻지 않았다. 위임문의 핵심은 이렇다.

> 사용자(위임한 세션): 티켓 `.scratch/ops-backup-upgrade/issues/09-backup-warning-status-route.md`를 끝까지 구현하고 PR을 열어 규약대로 병합까지 마친다. 05(위젯 복원 명령) 세션이 나란히 돌아 어댑터, 포트, 서버 시험에서 충돌이 날 수 있으니 푸시 전에 `origin/dev`를 합치고 충돌을 푼 뒤 다시 검사한다. 세션 여럿이 한꺼번에 돌면 시간 단언 시험이 부하로 실패할 수 있으니, 실패하면 홀로 다시 돌려 본다. 곁 세션이라 next-session 인계는 하지 않는다.

## 만든 것

- **규칙(`agent_os.http.backup_schedules`).** `BackupWarning`(`missed`·`latest_failed`·`none_enabled`·`no_schedules`)과 `warning_of(schedules, rows, now)`다. 차례는 놓침, 가장 최근 예약 백업의 실패, 켜진 예약 없음, 예약 없음이고, 예약이 하나도 없으면 다른 것을 보지 않고 `no_schedules`다. "가장 최근의 예약 백업"을 고르는 `_latest_scheduled`는 지금 예약 표에 있는 예약의 id 문자열 집합과 맞는 예약 트리거 행만 보고 백업 중인 행을 건너뛰며 시작한 때(같으면 이름)가 가장 늦은 것을 고른다.
- **작업(`http/backup_schedule_admin.py`).** `ScheduleAdmin.warning()`이 예약 표와 백업 볼륨을 한 번씩 읽어 `warning_of`에 넘긴다.
- **관리 경로(`admin/backup_schedules.py`).** `BackupStatus {warning}`과 `GET /backup-status`(`get_backup_status`). 같은 라우터의 일곱째 경로다. 권한 표에 `manage_backups` 줄을 더했다.
- **계약과 타입.** `openapi.json`, `web/packages/api-client/src/generated/openapi.ts`, 경로 목록을 고정하는 `clients.test-d.ts`.
- **규칙 문서.** `.claude/rules/admin.md`에 경고 상태 경로 항목, 카나리아 명세 `admin_rule_backup_status_route.toml`.
- **시험.** `tests/test_server.py` 끝의 "백업 경고 상태" 절 열다섯(권한, 경고 넷 각각과 경계, 겹침, 경고 없음, 백업 중인 행, 지금 표에 없는 예약, 예약을 모두 지운 경우, 예약 트리거가 아닌 백업, 가장 최근 규칙, 계약). 다른 서버에서 옮겨 온 백업은 예약 트리거에 표에 없는 `schedule_id`가 든 것이라 "지금 표에 없는 예약" 시험이 같은 길로 덮는다. 고정 목록 셋(`tests/test_permissions.py`, `tests/test_operator_accounts_on_runs.py`의 `_GATED`, `tests/channel/http/test_router.py`의 `EXISTING_COMPONENTS`)에 새 이름을 더했다.

## 시험과 구현에서 드러난 것

- 계약 시험이 `BackupWarning`을 인라인 열거로 기대해 빨갰다. 모델이 `$ref`로 가리키는 이름 있는 열거라 `schemas["BackupWarning"]["enum"]`을 보게 시험을 고쳤다.
- 197줄짜리 heredoc은 훅이 막아(40줄 상한) Write로 쓰고 이었다.
- 러너 한 바퀴(1510초)에서 시간·프로세스에 기대는 시험 셋(`test_router.py`의 타임아웃, `test_interrupt.py`의 종료, `test_rerun_runner.py`의 인계)이 빨갰다. 셋을 홀로 다시 쳐 3개 통과(40.8초)했다. 이 변경이 닿지 않는 부하성 실패다.

## 검증 결과

- 러너(`uv run python tools/run_checks.py`) 첫 바퀴: pytest 9441 통과, 위 셋 실패(홀로 재실행해 통과), web-verify 통과.
- 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`, 서버 라우트와 api-client를 바꿔 쳤다): 첫 바퀴는 20개 가운데 19개 통과 1개 실패(3.1분). 실패는 `chat-write.e2e.ts`의 승인 대화 시험으로 승인 뒤 5초 안에 "끝남"이 뜨기를 기다리다 "모델을 부르는 중"에서 끝났다(서브에이전트 리뷰 둘과 카나리아가 함께 돌던 때). 그 파일만 홀로 다시 쳐 2개 통과(1.1분)했다. 이 변경은 대화 화면을 건드리지 않았다.
- 카나리아: 새 규칙 문서의 명세를 실제 실행으로 쳐 통과 4다(`# 최신 결과:`).

## 셀프 리뷰(표준 축 + 명세 축)

기준 `origin/dev` `04255f231`, 파일 13개, 커밋 0개, 미추적 1개(카나리아 명세). 표준 축은 sonnet·high 서브에이전트, 명세 축은 세션의 모델을 이어받은 서브에이전트다. Critical·Major는 없었다. 아래는 보고를 이 세션이 코드로 다시 본 뒤의 판정이다.

**고친 것**

| 지적 | 판정 | 처리 |
|---|---|---|
| (표준 Minor, 명세 Nit) `backup_schedule_admin.py` 머리 독스트링의 규칙 나열에 경고의 차례가 빠졌다 | 유효 | "메뉴 경고의 차례"를 더하고 `rewrap_comments.py`로 접었다. `ruff check` 통과 |
| (표준 Minor) `(started_at, name)` 동률에서 이름이 뒤인 행이 이긴다는 약속을 밟는 시험이 없다 | 유효. 명세 축은 있다고 보고했으나 시험 파일을 직접 읽어 없음을 확인했다 | 동률 시험 둘(실패가 뒤, 성공이 뒤)을 더했다. 규칙을 `>=`로 바꾼 변이는 둘 다 빨개졌고, `>`(첫 것이 이김)로 바꾼 변이는 살아남았다. `rows_of`가 `(started_at, name)` 내림차순으로 정렬해(`src/agent_os/http/backups.py`의 `rows.sort(..., reverse=True)`를 읽었다) 이름이 뒤인 행을 먼저 내보내므로, 첫 것이 이기는 구현도 같은 결과를 낸다. 입력 순서로 가를 수 없는 동치 변이다 |
| (표준 Minor) 읽지 못하는 `.tar`가 가장 최근으로 세어지지 않는 시험이 없다(`.failed.json`만 있다) | 유효 | `test_읽지_못하는_백업_파일도_가장_최근으로_세지_않는다`를 더했다 |
| (명세 Minor) 일지가 시험을 열넷으로 적고 "옮겨 온 백업"을 따로 든 것처럼 썼다 | 유효 | 열다섯으로 고치고, 옮겨 온 백업은 "지금 표에 없는 예약" 시험이 같은 길로 덮는다고 적었다 |

**남긴 것과 이유**

- (명세 Minor) 다른 서버에서 옮겨 온 백업만 보는 시험이 없다는 지적: 옮겨 온 백업은 예약 트리거에 표에 없는 `schedule_id`가 든 행이라 `test_지금_표에_없는_예약의_실패…`가 같은 코드 길을 밟는다. 정수 id를 넣는 시험은 `warning_of`에 경로 밖 입력을 넣는 것이라 요구가 아니다.
- (표준, 판단) `_latest_scheduled`와 `last_of`가 트리거를 가르는 모양이 닮았다(Duplicated Code). 둘은 "백업 중인 행을 세느냐"와 "한 예약인가 표의 집합인가"가 달라, 뽑으면 인자가 더 늘어난다. 셋째 사용처가 생기면 뽑는다.
- (표준, 판단) 경고 넷의 차례가 `BackupStatus` 주석, `warning_of` 독스트링, 모듈 독스트링, `admin.md`에 되풀이된다. 계약에 실리는 `#` 주석과 규칙 문서는 읽는 쪽이 달라 각각 둔다. 원천은 `warning_of`다.
- (표준, 판단) `_latest_scheduled`와 `ScheduleAdmin.warning`의 이름: `warning`은 같은 클래스의 `list`·`create`처럼 동사 하나 규칙을 따른다. 바꾸지 않았다.
- (표준 Minor) `admin.md`의 "백업 예약 경로는 여섯이고"가 다음 항목의 "일곱째 경로"와 모순처럼 읽힌다: 17행은 07이 만든 여섯을, 18행은 09가 더한 일곱째를 말해 모순이 아니다. 두 항목을 합치지 않았다.
- (표준 Nit) 테스트 이름에 `no_schedules` 같은 값이 든 것: 계약의 열거값이라 내부 상태가 아니고 선례(`missed_at` 시험)도 같다.
- (표준 Minor) 시험의 백업 날짜가 `NOW`(2026-10-05)보다 미래인 2026-12다: 07의 상수를 따랐다. 경고 판정은 백업 시각을 지금과 견주지 않는다.

**다시 돌린 명령.** 새 시험을 포함한 경고 관련 16개 통과(11.7초). 전체는 커밋의 pre-commit으로 갈음한다.

## PR 직전 리뷰(`coderabbit-review`)

`coderabbit review --agent --include-untracked`가 끝까지 돌았다(종료 코드 0, 본 파일 15개, `Seat: not assigned`). CLI 지적은 0건이다. 서브에이전트가 이 세션이 새로 쓴 사실 문장 다섯을 코드와 시험으로 직접 대 봤고, 아래는 그 보고를 이 세션이 코드로 다시 본 뒤의 판정이다. Critical·Major는 없었다.

**겨냥 문장의 확인(코드를 읽고 `rows_of`를 직접 불러 본 것)**

- `rows_of`는 `(started_at, name)` 내림차순이고 `_latest_scheduled`는 같은 키의 가장 큰 값을 골라 입력 순서와 상관없다. 같은 이름의 `.tar`와 `.failed.json`이 함께 있는 일은 `write_failure`가 막는다.
- `warning_of`는 `now`를 `missed_at` 한 곳에만 쓴다. 백업 시각을 지금과 견주지 않는다는 문장은 맞다.
- 읽지 못하는 `.tar`는 `rows_of`에서 `status=failed`, `trigger=None`인 행이 되어 `_latest_scheduled`가 건너뛴다. 새 시험이 그 가지를 밟는다.
- 옮겨 온 백업이 표에 없는 `schedule_id`를 든다는 서술에는 단서가 있다. 백업은 데이터베이스를 `pg_dump -Fc`로 통째로 담으므로(`adapters/backups.py`) 예약 표까지 함께 복원하면 그 백업의 `schedule_id`가 표에 있어 센다. 이 경우는 의도와 어긋나지 않고, 문서의 "옮겨 온 백업은 세지 않는다"는 표를 옮기지 않고 백업 파일만 옮긴 경우를 말한다.

**남긴 것과 이유**

- (Minor) `ScheduleAdmin.warning`이 `volume.files()`로 `.tar`마다 머리와 끝 기록(`finished`)까지 읽는데 경고는 `finished_at`을 쓰지 않는다. 목록 경로도 같은 `files()`를 읽어 읽는 양이 같거나 작고(경고는 잠금 시도와 `free_bytes`를 읽지 않는다) 스레드에서 돌아 이벤트 루프를 막지 않는다. 읽는 양을 줄이는 길은 어댑터의 `files()` 인자를 바꾸는 계약 밖 변경이라 이 PR에서 고치지 않는다. 백업이 수천 개로 쌓였을 때의 비용은 재지 않았다(코드를 읽은 어림).
- (Minor) 예약 표를 읽은 뒤 볼륨을 읽고 그 뒤에 `now`를 잰다. 볼륨 읽기가 길면 `now`가 표 스냅샷보다 뒤라 아직 10분이 안 된 예약이 `missed`로 보일 수 있으나, 볼륨 읽기가 거의 10분이 걸려야 하는 극단이다. 07의 `list`도 같은 순서다. 두 경로를 함께 고칠 일이라 이 PR에서 고치지 않는다.
- (Minor, 설계) 가장 최근의 예약 백업 파일이 깨져 읽히지 않으면 그 행은 트리거를 몰라 건너뛰고 그 앞의 성공이 가장 최근이 되어 경고가 없을 수 있다. 티켓이 "예약 트리거를 든 백업과 실패의 기록 가운데"로 정했고 `읽지_못하는_백업_파일도…` 시험이 그것을 고정한다. 깨진 최신 백업을 따로 경고할지는 명세를 바꾸는 결정이라 사용자 판단 몫이다.
- (Nit) 경고 경로는 목록과 달리 남은 `.partial`을 치우지 않는다. `.partial`은 어차피 백업 중으로 세지 않아 판정이 같다.

**다시 돌린 명령.** 이 리뷰로 코드를 고치지 않았다. 일지만 고쳤다.

## 회고

후보 3개를 냈다. 승인 1(이미 있는 열린 항목에 회차 더하기), 기각 2, 넘김 0이다. 만료할 항목을 가리는 `tools/queue_open_rows.py`와 `--search 부하 --search 시간.단언`, `--search handoff-trigger-before`로 대기열을 찾았다.

| 후보 | 판정 | 근거가 된 조건 |
|---|---|---|
| 러너 한 바퀴(1510초)에서 시간·프로세스에 기대는 pytest 셋과 관리 화면 e2e 하나(`chat-write.e2e.ts`의 승인 뒤 5초 대기)가 빨갛고 홀로 돌리면 통과했다 | 기각 | 닫힌 종류다. 306(11회차)과 332(7회차)가 이 종류를 받아들인다고 닫았고, 받아들여 닫은 종류의 새 사례는 항목을 잇지 않고 일지에만 적는다(retro 5단계의 "여러 곳에서 나는 같은 결함"). 사례는 위 "시험과 구현에서 드러난 것"과 "검증 결과"에 적었다. 이 세션의 마지막 pre-commit에서는 같은 시험들이 모두 통과했다 |
| 새 경로를 더하면 고정 목록 넷(`clients.test-d.ts`, `EXISTING_COMPONENTS`, `_GATED`, `test_permissions.py`)을 따로 고쳐야 한다 | 기각 | 넷 모두 이미 있는 검사(pytest, web-verify)가 그 자리에서 빨갛게 알렸다. 07과 06의 회고가 같은 사건을 같은 이유로 기각했다 |
| 훅이 백업 커밋을 `run_in_background`로 띄운 직후 `커밋 뒤` 인계 계기를 냈다(227,977 토큰). 이 세션은 곁 세션이라 `handoff.md` 1의 다섯째 갈래에 들었다 | 승인 | 사건: 이 세션에서 계기가 끝 알림 전에 왔다. 층: 이미 열린 항목의 처방(훅이나 `handoff.md`에 한 줄)이 있다. 되돌림: PR 하나. 반영하지 않고 열린 항목의 회차만 더했다 |

**간 자리.** `.scratch/retro-queue/handoff-trigger-before-background-commit-ends.md`의 승인 줄에 `30회차 2026-12-09`를 더했다(29회차에서 하나 늘었다). 같은 찾기의 `0518`(인계 못함 뒤의 계기)은 이 사건과 계기 때가 달라 건드리지 않았다.

**이 세션에서 반영한 것.** 없다. 만료할 항목은 확인하지 않았다(`tools/queue_open_rows.py`의 "만료할 항목"을 따로 돌리지 않았다).

## 다음

곁 세션이라 인계 지시문은 내지 않는다. 이 변경이 병합되면 09가 풀어 주는 것은 이렇다.

- **11(관리 화면의 '백업' 메뉴 경고 세모)이 이 경로 위에 선다.** `get_backup_status`는 `BackupStatus {warning}`을 돌려주고 `warning`은 `missed`·`latest_failed`·`none_enabled`·`no_schedules` 가운데 하나이거나 `null`이다. 08(지켜보는 작업)과 함께 11의 선행이 갖춰진다.
- **남긴 후속 후보.** 경고 경로가 `.tar`의 `finished` 기록까지 읽는 비용(어댑터 `files()`의 인자), 표를 읽은 뒤 `now`를 재는 순서(07의 `list`도 같다), 깨진 최신 백업을 따로 경고할지(명세를 바꾸는 결정이라 사용자 판단 몫)다. 앞 둘은 비용과 극단 경합이라 급하지 않다.
