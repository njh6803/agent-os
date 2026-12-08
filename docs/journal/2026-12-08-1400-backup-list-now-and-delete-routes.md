# 2026-12-08 (14:00) 백업 목록, '지금 백업', 지우기 경로와 권한 '백업 관리' (ops-backup-upgrade 06)

브랜치 `feature/06-backup-list-now-and-delete-routes`, 워크트리 `.claude/worktrees/confident-wright-2d3ebf`. 모델 Sonnet 5.5. 티켓은 `.scratch/ops-backup-upgrade/issues/06-backup-list-now-and-delete-routes.md`다. 고정점은 `origin/dev` `16bc9dce9`(03의 병합 커밋)이다. 이 PR은 `openapi.json`에 경로 셋과 권한을 더하는 계약 변경이고 깨는 변경은 아니다.

## 사용자 프롬프트

이 세션은 다른 세션(`local_2bd44e78-8dc0-4a6d-ac4f-f35670f8e00a`)이 연 것이라 사용자가 직접 친 말은 없고, 결정을 사용자에게 묻지 않았다. 위임문의 핵심은 이렇다.

> 사용자(위임한 세션): 티켓 `.scratch/ops-backup-upgrade/issues/06-backup-list-now-and-delete-routes.md`를 끝까지 구현하고 PR을 연다. 경로 `list_backups`, `create_backup`, `delete_backup`, 새 권한 `manage_backups`(시스템 관리자만), 계약과 생성한 api-client 타입을 같은 커밋에 싣는다. 07과 10이 이 티켓에 막히므로 PR 본문에 적는다. 04와 12는 다른 세션이 돌리니 그 파일은 건드리지 않는다.

## 만든 것

- **규칙(`agent_os.http`).** `http/backups.py`에 쪽 나누기(`BackupCursor`, `page_of`), 요약(`summary_of`), 지울 파일 고르기(`choose_to_delete`), 도구 오류 글의 마지막 스무 줄(`tool_error_tail`)을 더했다. 목록 행 `BackupRow`는 `finished_at`과 `trigger`를 든다. 포트 `BackupVolume`에 `remove`와 `free_bytes`를 더했다. 규칙이 `http`에 있어 가짜 포트로는 판정을 피할 수 없다.
- **작업(`http/backup_admin.py`).** `BackupAdmin`이 목록, '지금 백업'의 시작, 지우기를 맡는다. 시작은 요청을 받은 때로 이름을 짓고 잠금을 요청 안에서 쥐어 겹치면 바로 409를 낸다. 작업은 앱 수명의 태스크 그룹이 소유하고 잠금은 작업의 `finally`에서 푼다.
- **관리 경로(`admin/backups.py`).** `GET /backups`, `POST /backups`(이 저장소의 첫 202), `DELETE /backups/{name}`. 권한 표에 `manage_backups`와 세 줄을 더했고 관리자 단계에는 주지 않았다.
- **어댑터.** `LocalBackups`에 `remove`, `free_bytes`, 끝 기록 읽기(`finished`)를 더했다.
- **조립.** `server.create_app`이 `backups`와 `backup_inputs`를 받고, `main.serve`가 `--backups` 볼륨으로 만들어 넘긴다. `tools/export_openapi.py`에 스텁 포트를 뒀다.
- **계약과 타입.** `openapi.json`과 `web/packages/api-client/src/generated/openapi.ts`를 다시 만들었다. 경로 목록을 고정하는 `clients.test-d.ts`에 `/backups`, `/backups/{name}`을 더했다.
- **규칙 문서.** `.claude/rules/admin.md`의 409 문장과 백업 경로 항목, `.claude/rules/http.md`의 권한 여섯과 라우터 다섯.
- **시험.** `tests/test_backup_rules.py`(규칙), `tests/test_server.py`(경로와 권한과 겹침과 치우기 순서), `tests/test_permissions.py`, `tests/adapters/test_backup_volume.py`(진짜 파일), 가짜 포트 `tests/fake_backups.py`.

## 티켓이 정하지 않아 이 세션이 고른 것

- `summary.count`는 볼륨 전체 행의 수이고 `total_bytes`는 모든 파일 크기의 합이다. 만드는 중인 파일과 실패의 기록도 든다. 티켓이 "볼륨 전체의 값"이라고만 적었다.
- 202의 이름은 요청을 받은 때의 시계로 지은 이름이고 같은 값을 `make_backup(started_at=…)`로 넘겨, 돌려준 이름과 만들어진 이름이 같다.
- `LocalBackups.try_lock`은 잠금을 쥐지 못했을 때 `_held`를 비우던 것을 쥐었을 때만 정하도록 고쳤다. 목록 요청이 잠금을 걸어 보다 실패하면, 돌고 있는 백업이 자식 프로세스에 넘기는 `pass_fds` 짝이 사라지던 결함이다. 03의 봇 리뷰가 보류한 Minor이고 이 티켓이 정할 일이었다.
- 목록의 치우기는 `OSError`를 삼킨다. 백업 폴더가 없어도 빈 목록이 나와야 해서다.
- 카나리아 명세 둘을 새로 썼다(아래).

## 시험과 구현에서 드러난 것

- 경로 목록을 고정한 기존 시험 넷(권한 표 전수, 컴포넌트 이름 목록, 409를 내는 경로 목록, 치우기 순서)이 이 변경으로 빨개져 고쳤다. 치우기 순서 시험은 `sweep_interrupted`가 먼저 `files()`를 부르므로 `remove_partial`을 마지막 `files` 호출과 견주게 했다.
- 계약의 컴포넌트 이름이 `WireTrigger`로 나와 `BackupTrigger`로 바꿔 계약을 다시 만들었다.
- pre-commit의 변이 표 검사(`mutate.py --staged`)가 첫 커밋 시도를 막았다. `.scratch/admin-login/probes/permission_mutations.toml`의 "관리자도 계정을 다루는 권한을 가진다" 변이가 `permissions.py`의 `"admin": frozenset(Permission) - {Permission.MANAGE_ACCOUNTS},` 원문을 가리켰는데, 관리자 단계에서 `manage_backups`도 빼면서 그 한 줄이 바뀌었다. 변이의 `old`를 새 줄로 고치고 그 변이만 돌려(`mutate.py <표> 6`) 기대한 출력(`관리자의 권한: ['decide', 'manage_accounts'`)으로 빨간 것을 봤다. 권한을 더하는 변경이 이 표를 건드린다는 것은 `tools/mutate.py`의 색인이 알려 줬다.
- 러너의 `web-verify`가 `clients.test-d.ts`의 경로 목록에서 처음 빨개졌다. 생성 타입을 새로 만든 뒤 그 목록을 손으로 고쳐야 한다는 것을 러너가 알렸다.

## 셀프 리뷰(표준 축 + 명세 축)

기준 `origin/dev` `16bc9dce9`, 변경 파일 22, 미추적 7, 커밋 0. 두 축을 서브에이전트로 돌렸고(표준 축은 sonnet·high) Critical은 없었다. 아래는 보고를 이 세션이 코드로 다시 본 뒤의 판정이다.

**고친 것**

| 지적 | 판정 | 처리 |
|---|---|---|
| 서버가 내려가면 '지금 백업'의 잠금이 도구 스레드가 끝나기 전에 풀린다(명세 축 Major, 표준 축 Minor가 같은 자리). 스레드는 취소되지 않고 끝까지 돌아 `.partial`을 쓰는데, 그 틈에 다른 프로세스가 그것을 치울 수 있다 | 유효. 시험을 먼저 써서 `volume.locked`가 거짓으로 빨간 것을 손으로 봤다(`uv run pytest -q tests/test_server.py -k 서버가_내려`) | 잠금을 푸는 쪽을 한 번만 정하는 `_Handover`를 두었다. 스레드가 도구를 띄웠으면 스레드가 끝날 때 풀고, 띄우기 전에 취소됐으면 호출자가 푼다. 독스트링의 "취소된다"를 이 동작대로 고쳤다 |
| `LocalBackups.remove`가 `D:outside.tar`, `x.tar:s.tar`를 통과시킨다(둘 다 윈도에서 폴더를 벗어나거나 스트림을 가리킨다)(표준 축·명세 축) | 유효. 보고가 `uv run python`으로 재현했고 시험 사례를 먼저 더했다 | `:`가 든 이름을 거절하고, 시험에 두 사례와 세 끝이 아닌 `keep.txt`를 더했다 |
| 백업 커서의 해독이 문자 집합을 보지 않아 `+/8`을 받는다. 독스트링의 "혼자서도 `ValueError`"가 거짓이다(표준 축·명세 축) | 유효. 실행 목록의 `decode_cursor`는 이미 본다 | 같은 검사를 더하고 파라미터 시험을 더했다 |
| `admin/http.py` 모듈 독스트링의 "409를 내는 관리 라우트는 계정과 비밀번호 바꾸기"가 낡았다. `http.md`의 "409 설명은 공유 하나, 자기 설명을 적는 것은 계정 만들기와 비밀번호 바꾸기"도 낡았다 | 유효. 백업 두 경로가 `descriptions`로 자기 409 설명을 적는다(`admin/backups.py`) | 둘 다 백업을 더했다 |
| 폴더가 없을 때 목록을 읽을 때마다 "치우지 못했다" 줄이 서버 기록에 찍힌다 | 유효. 폴더가 없는 것은 정상 상태다 | `FileNotFoundError`는 조용히 넘긴다 |
| 목록이 잠금을 잠깐 쥐는 동안 온 '지금 백업'이 "다른 백업이나 복원이 도는 중이다." 409를 받을 수 있는데 글에 없다 | 유효. 목록이 `sweep_if_free`로 같은 `.backup.lock`을 쥔다 | `backup_admin.py` 모듈 독스트링에 그 장면을 적었다. 시험은 더하지 않았다(창이 짧고 결과가 409 하나라 재현이 불안정하다) |
| 시험의 겹친 주석 두 줄(Nit) | 유효 | 한 문장으로 합쳤다 |

**남긴 것과 이유**

- `BackupStarted`의 계약 설명은 같은 초에 같은 이름의 백업이 이미 있으면 정확하지 않다(그때는 번호가 붙은 실패의 기록이 남고 이 이름의 행은 먼저 있던 백업이다). 드문 경우라 비공개 `StartedBackup`의 독스트링에만 이 경우를 적었다. 202 직후의 틈(행이 아직 없다)은 PR 직전 리뷰가 짚어 계약 설명을 "잠시 뒤에 …나타난다"로 고쳤다(아래 "PR 직전 리뷰").
- `admin/backups.py`의 `_CursorWire`·`encode_cursor`·`decode_cursor`가 `admin/traces.py`의 것과 닮았다(Duplicated Code). 키가 다르고(시작한 때와 이름 대 시작한 때와 실행 식별자) 둘째 사용처라 공통으로 뽑지 않았다.
- 이름 정렬이 글자 비교라 `-10`이 `-9`보다 뒤다. 명세가 "이름의 내림차순"이라 어긋나지 않는다.
- `BackupAdmin.list`가 질의 이름인데 `.partial`을 고치는 것(CQS). 티켓이 정한 동작이다.
- `"busy"`·`"absent"`·`"running"` 문자열 결과가 여러 자리에서 갈린다(Primitive Obsession). 계정 선례와 같은 모양이다.
- 티켓의 검증 칸이 모두 `[x]`인데 근거가 이 변경분에 없다는 지적은, 일지의 "검증 결과"를 마무리하기 전에 낸 것이다.

## PR 직전 리뷰(`coderabbit-review`)

`coderabbit review --agent --include-untracked --base origin/dev`가 끝까지 돌았다(종료 코드 0, 32파일). `auth status`는 `Seat: not assigned`(Free)였지만 리뷰는 막히지 않았다. CLI 지적 3건(유효 1, 오탐 2)과 서브에이전트가 직접 읽어 찾은 2건과 보류 1건이 나왔고, 이 세션이 코드로 다시 보고 판정했다. Critical과 Major는 없었다.

**고친 것**

| 지적 | 판정 | 처리 |
|---|---|---|
| `admin/backups.py:138` 범위를 벗어난 시각이 든 커서(`0001-01-01T00:00:00+01:00`, `9999-12-31T23:59:59-01:00`)를 보내면 `astimezone(UTC)`가 `OverflowError`를 던져 422가 아니라 500이 된다 | 유효. 시험을 먼저 써서 두 사례 모두 `OverflowError`로 빨간 것을 손으로 봤다(`uv run pytest -q tests/test_server.py -k UTC로_옮기면`) | 변환을 `try` 안으로 옮기고 `OverflowError`도 `ValueError`로 바꿨다. 실행 목록의 커서(`admin/traces.py`)에는 같은 변환이 없어 영향이 없다 |
| `tests/adapters/test_backup_volume.py`의 `free_bytes` 시험 둘이 실제 디스크 값을 두 번 읽어 견준다. 같은 디스크에 쓰는 다른 프로세스가 사이에 있으면 빨개진다 | 유효(Minor) | `shutil.disk_usage`를 고정한 값으로 바꾸고 어느 경로에 물었는지(폴더가 없으면 있는 가장 가까운 위쪽 폴더)를 단언한다 |
| `BackupStarted` 설명 "목록에서 이 이름의 행이 만드는 중이거나 끝난 모습으로 보인다"가 202 직후에는 거짓이다. `start()`는 태스크만 띄우고 돌아오므로 `.partial`이 생기기 전 틈이 있다 | 유효(Minor). 코드를 읽어 확인했고 시험으로 재지는 않았다 | 이 PR이 처음 싣는 계약 설명이라 "목록에는 잠시 뒤에 만드는 중이거나 끝난 행으로 나타난다."로 고치고 `openapi.json`과 생성 타입을 다시 만들었다. 같은 초 이름 충돌은 `StartedBackup` 독스트링에 둔 채로 남긴다 |

**남긴 것**

- `adapters/backups.py`의 `subprocess.run`에 기한이 없다. `pg_dump`나 `psql`이 멈추면 `.backup.lock`이 풀리지 않아 이후 `POST /backups`가 계속 409이고, 서버 종료도 스레드가 끝나기를 기다려 막힐 수 있다. 설계(도구는 끝까지 돌고 잠금은 스레드가 푼다)가 정한 것이라 기한을 둘지 강제로 끊을지는 따로 정할 일이다. 코드를 읽은 어림이고 재지 않았다. PR 본문 "남긴 위험"에 적고 병합 뒤 일지 "다음"에 둔다.
- `start_soon` 직후 `_run`의 첫 걸음 전에 그룹이 취소되면 잠금 핸들이 프로세스가 끝날 때까지 남을 수 있다. 서버가 막 내려가는 때만 해당하고 프로세스가 끝나면 커널이 푼다.

**오탐**

- `http/backup_admin.py:158`의 같은 초 이름 충돌은 알린 것이고 `StartedBackup` 독스트링에 이미 있다.
- `server.py:110`의 "서버가 내려갈 때 실행 중인 백업을 취소하고 자식을 정리하라"는 제안은 설계와 반대다. 이미 뜬 도구의 스레드는 되돌릴 수 없어 끝날 때까지 잠금을 쥐는 것이 `backup_admin.py` 독스트링과 시험이 정한 결정이다.

**특히 봐 달라던 곳**: `_Handover`, `LocalBackups.remove`의 경로 이탈 방어, 커서 문자 집합 검사(`fullmatch`), 권한이 형식 검사보다 먼저 보이는 것에서는 문제를 찾지 못했다(위 커서 시각 범위만 구멍이었다).

## PR 봇 첫 회차(PR 698, 머리 `1e017120e`)

검사 열둘이 모두 통과했다(CI의 관리 화면 `e2e` 포함. 깨끗한 체크아웃에서 초록이라 위 워크트리 로컬 상태 판단과 맞는다). CodeRabbit이 Minor 셋, claude-review가 Minor 셋과 Nit 하나를 냈다. 첫 회차라 Minor와 Nit도 지적마다 판단했다.

| 지적 | 판정 | 처리 |
|---|---|---|
| (CodeRabbit) `admin/backups.py:99` `.tar` 파일 이름의 번호 자릿수에 상한이 없어, `agent-os-backup-…Z-` 뒤에 숫자 127개가 붙은 파일이 쪽의 끝 행이면 커서가 256자(`CURSOR_PATTERN`)를 넘어 `BackupPage` 생성이 실패하고 목록이 500이다 | 유효. 이름 규칙(`_NAME_RULE`)의 `(-[1-9][0-9]*)?`가 자릿수를 제한하지 않는다. 시험을 먼저 써서 다섯 자리·127자리 번호가 규칙을 통과하고 번호 후보 생성기가 끝없이 돌아 `MemoryError`로 끝나는 것을 봤다 | 번호를 네 자리까지로 줄였다(`{0,3}`, 이름 규칙과 계약의 경로 패턴). 실패 기록의 번호 후보 생성(`failure_stems`)도 같은 끝(`-9999`)에서 멈춘다. 후보가 바닥나면 어댑터의 기존 `ValueError`가 받는다. 가장 긴 이름으로 만든 커서가 길이 제한 안인 시험을 더했다 |
| (CodeRabbit) `http/backups.py:268` 디스크에서 읽은 `finished.json`·머리 정보·실패의 기록의 시각이 UTC로 옮기면 범위를 벗어나면 `astimezone`이 `OverflowError`를 던져 `GET /backups` 전체가 500이다. 같은 문제가 네 곳(끝 표지, 머리 정보의 시작, 실패 기록의 시작과 끝)에 있다 | 유효. 앞선 커서 시각의 고침과 같은 종류다. 네 읽기 모두 재현했다(`read_finished`는 `OverflowError`, `rows_of`는 머리 정보 줄에서 `OverflowError`) | `_in_range`로 변환할 수 없는 시각이 든 파일은 읽지 못한 것(`None`)으로 거른다. 그러면 행은 기존대로 "머리 정보를 읽지 못했다"·"기록을 읽지 못했다" 행이 된다 |
| (CodeRabbit) `.scratch/retro-queue/scratchpad-worktree-long-path.md:4` "…를 보는 훅이 있으나"가 이미 훅이 있다는 말로 읽힌다 | 유효. 등록된 훅에는 그런 검사가 없다 | "새 훅을 만드는 길이 있다(지금 등록된 훅에는 그런 검사가 없다)"로 고쳤다 |
| (claude) `BackupAdmin.list`가 이름은 질의인데 `.partial`을 치운다(CQS) | 보류 | 티켓이 정한 동작(목록이 남은 `.partial`을 치운다)이고 독스트링이 그것을 말한다. 이름을 바꾸면 라우트 이름·계약의 `operationId`(`list_backups`)와 갈린다. 위 셀프 리뷰가 이미 같은 이유로 남긴 항목이다 |
| (claude) `_run`의 `finally`에 분기(`if handover.claim_for_caller(): lock.release()`)가 있고 `try` 몸통에 결과 기록이 섞여 있다 | 보류 | 그 분기가 잠금을 풀 쪽을 한 번만 정하는 `_Handover`의 호출부 전부다. `finally`에서 분기해야 취소 중에도 풀린다. 결과 기록을 `try` 밖으로 빼면 `to_thread.run_sync`가 던진 예외와 도구 결과의 처리가 갈려 시험이 덮은 순서(스레드 시작 뒤 취소, 시작 전 취소)가 달라진다. 읽기 쉬움만 얻는 이동이라 지금은 두지 않는다 |
| (claude) `admin/backups.py`의 커서 코드가 `admin/traces.py`와 닮았다 | 보류 | 이미 아는 것이고 PR 본문이 둘째 사용처라 뽑지 않는다고 적었다. 셋째가 생기면 뽑는다 |
| (claude, Nit) `_backup`이 `row.status == "success"`를 두 번 계산한다 | 유효 | `status`를 먼저 구해 크기도 그것으로 가른다 |

**둘째 회차(머리 `b34a735bb`).** 검사 열셋이 모두 통과했다(`llm`만 건너뜀. 병합 전 `-m llm`은 로컬에서 24 passed). claude-review는 Critical·Major 없이 Minor 셋과 Nit 하나를 다시 냈다(앞 회차에서 보류한 커서 중복, `BackupAdmin.list`의 이름, `try_lock`의 CQS, `BackupRow`의 위치 인자). 모두 둘째 회차에는 Critical·Major만 고치는 규칙대로 두었다. CodeRabbit은 새 Minor 하나만 냈다. 대기열 항목의 처방 문구가 `mutate.py --staged`는 색인만 본다는 것을 말하지 않는다는 지적이고 타당해서, 이 일지를 옮기는 커밋에서 같이 고쳤다. 인라인 지적 둘은 첫 회차의 것이 새 커밋에 걸려 다시 보인 것이다.

**변이 표가 또 어긋났다.** 번호 후보 생성(`failure_stems`)을 `while True` 꼴에서 `for … in range(…)` 꼴로 바꾸자 `backup_create_mutations.toml`의 7번(기록 이름의 번호를 셋부터 붙인다)의 원문이 0번 나와 첫 커밋 시도를 pre-commit의 변이 표 검사(`mutate.py --staged`)가 막았다. 원문을 `range(2, …)`에서 `range(3, …)`로 바꾸는 꼴로 고치고 `mutate.py … 7`로 빨강을 다시 봤다. 앞서 06번 권한 변이를 고칠 때와 같은 종류다. 소스의 한 줄을 고칠 때 그 줄을 원문으로 든 변이 표를 `grep`으로 먼저 찾아 보면 15분짜리 pre-commit을 한 번 아낀다.

**뒤로 넘긴 일.** 도구 호출의 기한(`pg_dump`·`psql`이 멈추면 `.backup.lock`이 풀리지 않는 것)은 위 PR 직전 리뷰에서 남긴 대로 병합 뒤 따로 정한다. "다음"에 적었다.

## 검증 결과

**로컬 모델 시험의 비용 확인.** `main.py`와 `adapters/`를 바꿔 로컬 모델 시험을 돌려야 했고, `--yes` 없이 쳐 예상 비용을 받았다(Runpod 가격 페이지를 2026-11-13에 웹 요약으로 읽은 값, 원문 대조 없음). 어림 30분에 $0.27~$0.59, 최악 90분에 $0.81~$1.77이고 타이머가 90분 뒤 파드를 지운다. 사용자에게 `AskUserQuestion`으로 물었고 답은 이렇다.

> 사용자: 로컬 모델 시험을 지금 돌려도 될까요? → "돌린다 (Recommended)" — `main.py`와 `adapters/`를 바꿔서, 위임받은 작업에서 돌리라고 정한 시험입니다. 재고가 없으면 다음 후보 GPU로 넘어갑니다. 단가는 웹 요약에서 읽은 값이라 실제와 다를 수 있습니다.

**첫 로컬 모델 시험은 무효 회차다.** 네 후보 GPU(A5000, 3090, A40 파드 둘, A40 공유 하나) 모두 Runpod가 400 "no longer any instances available"로 답해 파드가 하나도 만들어지지 않았다. 10.8초에 끝났고 비용은 0이다. 남은 파드가 없는 것은 `list-pods`로 봤다(파드 0개). 연달은 무효 회차 1번이다.

**둘째 로컬 모델 시험은 통과했다.** 같은 비용 견적이었고 첫 회차가 비용 0으로 끝난 뒤라 앞서 받은 사용자 승인 안(어림 $0.27~$0.59, 최악 $0.81~$1.77)에서 `--yes`로 다시 쳤다. 재고 없음 때문에 파드 후보 셋(A5000, 3090, A40 파드 둘)이 400으로 실패하고 마지막 후보인 공유 A40 한 대에서 떴다. 시험은 `-m llm_local` 네 개가 모두 통과했고(42.72초) 두 모델(`GotoAI-Inc/gemma-4-26B-A4B-it-W4A16`, `openai/gpt-oss-20b`)을 같은 GPU에 올렸다. 대상 커밋은 푸시한 `b34a735bb`이다. 전체 걸린 시간은 838.9초, 시간당 $0.59이므로 약 $0.14가 든 셈이다(단가는 위의 웹 요약 값). LLM 토큰은 6,297(입력 6,191, 출력 106)이고 트레이스를 남기지 않은 시험 둘은 세지 못했다. 끝난 뒤 `list-pods`로 파드가 0개인 것을 봤다. 회차 파일은 `C:\Users\User\.agent-os\llm-local\feature%2F06-backup-list-now-and-delete-routes\records\round-0002-20261208T155043Z.json`이다.

**러너.** `uv run python tools/run_checks.py` 한 바퀴(19분 26초). check-notes, check-ticket, zizmor, lint-imports, check-type-escapes, check-instructions, pyright, pyright-linux, run-hooks, web-verify(197파일, 3802 시험)는 통과다. pytest는 9244개 통과에 1개 실패였고, 실패는 이 변경이 건드리지 않은 `tests/tools/test_rerun_runner.py::test_같은_갈래가_두_번_든_파일럿의_두_회차가_함께_돌아도_번호가_다르다`(두 회차가 겹쳐 도는 시간 단언)다. 같은 시험을 홀로 돌리면 통과한다(2 passed, 77.9초). 러너에 없는 린트 둘은 `ruff check`가 통과, `ruff format --check`가 2850파일 이미 정리됨이다.

**`-m llm`.** 24개 통과(840초)다. `main.py`가 바뀌어 쳤다.

**관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`, 19개).** 이 워크트리에서는 전체 실행이 두 번 모두 같은 두 시험(`chat-write.e2e.ts:57`, `decision.e2e.ts:13`)에서 실패했다. 5초 안에 "승인했다: add"가 뜨기를 기다리다 "모델을 부르는 중, 결말 없음"에 머물렀다. 나머지 17개는 통과다. 원인을 가르려고 둘을 같은 방식으로 돌렸다.

| 대조 | 결과 |
|---|---|
| 깨끗한 `origin/dev`(`16bc9dce9`, 수정 파일 0개) 새 설치 | 19개 통과(2.7분) |
| 같은 깨끗한 사본에 이 변경(패치와 새 파일)을 얹음(26파일) | 19개 통과(2.3분) |

변경을 얹은 깨끗한 사본에서 통과하므로 원인은 이 변경이 아니다. 이 워크트리에만 있는 로컬 상태(앞 실행의 `test-results`, `storybook-static`, 낡은 `.next` 빌드 캐시 같은 것)가 의심되지만 어느 것인지는 가르지 않았다(남은 프로세스는 없었다). 먼저 "낡은 `.next`가 원인"이라고 한 판단은 전체 실행이 다시 실패해 철회했다. CI의 `e2e` 잡이 깨끗한 체크아웃으로 이 PR을 다시 잰다.

**카나리아.** 새 규칙 문서 둘의 명세 `admin_rule_backup_routes.toml`, `http_rule_manage_backups.toml`을 `--shape`, `--preflight`, 실제 실행으로 쳐 둘 다 통과 4다(각 명세의 `# 최신 결과:`).

**시간 시험 재실행.** 러너에서 불안정했던 시험 셋은 홀로 돌려 통과했다(3 passed, 326초).

## 회고

후보 5개를 냈다. 승인 2, 기각 3, 넘김 0이다. 만료할 항목은 없었다(`tools/queue_open_rows.py`).

| 후보 | 판정 | 근거가 된 조건 |
|---|---|---|
| 스크래치패드 안의 대조용 워크트리가 윈도 긴 경로로 실패(`Could not reset index`) | 승인(회차 1) | 사건: 이 세션에서 만들다 만 폴더가 남아 지우고 다시 만들었다. 층: 지침(환경 함정 한 줄). 되돌림: 한 PR. 더하는 것이라 다섯 번째에 반영한다. 항목 `scratchpad-worktree-long-path`, 대기열 검색에서 같은 일을 다룬 항목이 없었다 |
| `tests/tools/test_rerun_runner.py`의 시간 단언이 부하의 전체 러너에서 빨갛고 홀로 돌리면 통과 | 기각 | 부하에서 흔들리는 시간 시험은 받아들이고 닫은 종류다(0306, 0332). 새 사례는 회차를 더하지 않고 일지에만 적는다(`## 검증 결과`에 적었다) |
| 이 워크트리에서만 관리 화면 e2e 두 시험이 빨간 원인을 미리 "낡은 `.next`"로 단정했다가 철회 | 기각 | 사건은 하나이고 원인을 가르지 못해 층과 처방을 정할 수 없다. 전체 실행이 다시 실패해 철회했고, 깨끗한 `origin/dev`와 변경을 얹은 사본의 대조가 그 단정을 거를 길이었다. 같은 모양이 되풀이되면 다시 본다 |
| 소스를 고친 뒤 그 줄을 원문으로 든 다른 변이 표를 `mutate.py --staged`로 먼저 보지 않아, 이 세션에서 두 번(권한 변이 6번, 번호 후보 변이 7번) 커밋 시도의 끝에서야 `check-mutations`에 막혔다 | 승인(회차 5) | 사건: 두 번 모두 pre-commit 한 바퀴(약 16분)를 쓴 뒤 막혔다. 층: 이미 열린 항목의 처방(`probes.md` 첫 항목 끝의 한 줄, 지침). 항목 `mutation-table-checked-late`에 5회차로 더했고 chore가 반영한다. 대기열 검색에서 같은 처방을 든 열린 항목이 걸려 새 항목을 쓰지 않았다 |
| 만들 때 `clients.test-d.ts`의 경로 목록을 손으로 고쳐야 한다는 것을 러너의 web-verify가 처음 알렸다 | 기각 | 이미 있는 검사(web-verify)가 그 자리에서 알렸다 |

이 세션에서 반영한 것은 없다. 승인 하나는 새 항목으로, 하나는 기존 항목의 회차로 대기열에 뒀다.

## 다음

- **티켓 07과 10이 풀린다.** 이 티켓이 경로와 권한을 계약에 올렸으므로 관리 화면의 백업 목록(10)과 예약(07)이 이 경로 위에 선다.
- **백업 도구 호출의 기한을 정한다.** `adapters/backups.py`의 `subprocess.run`에 기한이 없어 `pg_dump`나 `psql`이 멈추면 `.backup.lock`이 풀리지 않고 이후 '지금 백업'이 계속 409다. 기한을 둘지, 서버를 내릴 때 강제로 끊을지는 설계 결정이다(PR 직전 리뷰의 보류, PR 698 본문 "남긴 위험").
- **병합 뒤 `llm_local.py sweep`을 돈다.** 로컬 모델 시험은 둘째 회차에 통과했다(위 검증 결과). 병합 조건은 채웠고 남은 일은 병합 뒤 정리 확인뿐이다.
