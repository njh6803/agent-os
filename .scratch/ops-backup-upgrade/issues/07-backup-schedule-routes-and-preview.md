# 07: 백업 예약을 만들고 고치고 켜고 끄고 지우며 다음 실행을 미리 보는 경로

**What to build:** 시스템 관리자가 관리 API로 백업 예약(cron 표현식, 시간대, 남길 개수, 켜짐)을 만들고, 고치고, 켜고 끄고, 지운다. 예약 목록의 행마다 다음 실행 시각, 그 예약의 가장 최근 백업이나 실패의 기록(`last`), 제때 돌지 않았으면 그 시각(`missed_at`)이 보인다. 예약 창이 적은 표현식과 시간대로 다음에 도는 세 때를 서버에 물으면 세 시각이 돌아온다. 표현식이 잘못되면 422와 칸의 위반 글("다섯 칸이 아니다. 분 시 일 월 요일로 적는다." 또는 "읽을 수 없는 표현식이다. 분 시 일 월 요일로 적는다."), 모르는 시간대면 "모르는 시간대다."다.

이 티켓은 예약을 저장하고 셈만 한다. 때가 되면 실제로 백업을 만드는 지켜보는 작업은 08이 짓는다. 그래서 이 티켓과 08 사이에는 켜진 예약의 시각이 지나면 `missed_at`이 서는데, 그것이 사실이다(예약이 돌지 않았다). 예약 표는 03의 마이그레이션 `0003`이 만들었다. 권한 `manage_backups`와 백업 포트는 06이 들였으므로 06 뒤에 든다. 경로를 짓는 이 티켓이 그 경로를 계약에 더한다(ADR 0068 이력 2026-12-05).

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "관리 경로"(예약의 여섯 행, "요청 본문", "경로 파라미터의 꼴", `BackupSchedule`의 글머리), "예약과 cron", "예약을 지켜보는 작업"의 "만들거나, 고치거나, 켜면" 글머리, "제때 돌지 않은 예약과 경고"의 첫 문단, "켜고 끄는 스위치", "다음 실행 미리 보기", "층과 포트", Testing Decisions 2다. 결정은 ADR 0068 결정 "백업 예약"과 그 이력 2026-12-04의 "예약마다의 켜고 끄기", "cron 라이브러리"다.

**Blocked by:** 06

**Status:** ready-for-agent

### 경로

- [ ] `list_backup_schedules`(`GET /backup-schedules`) 200 `BackupSchedules {schedules}`. 예약 목록은 쪽을 나누지 않는다(명세 "화면"의 끝 글머리)
- [ ] `create_backup_schedule`(`POST /backup-schedules`) 201 `BackupSchedule`. 본문은 `BackupScheduleFields {cron, timezone, keep}`이고 만든 예약은 켜진 채로 선다
- [ ] `update_backup_schedule`(`PUT /backup-schedules/{id}`) 200 `BackupSchedule`, 본문은 같다. 404, 422
- [ ] `set_backup_schedule_enabled`(`PUT /backup-schedules/{id}/enabled`) 204, 본문 `BackupScheduleEnabled {enabled}`. 플러그인의 `SetEnabled`와 컴포넌트 이름이 부딪히지 않게 따로 짓는다. 404, 422
- [ ] `delete_backup_schedule`(`DELETE /backup-schedules/{id}`) 204. 404, 422. 예약을 지워도 그 예약이 만든 백업은 남는다
- [ ] `preview_backup_schedule`(`POST /backup-schedules/preview`) 200 `ScheduleRuns {runs}`, 본문 `BackupSchedulePreview {cron, timezone}`. `runs`는 시간대를 붙인 ISO 8601 시각 셋이다
- [ ] `{id}`는 uuid로 받고 꼴이 틀리면 고치기, 켜고 끄기, 지우기 모두 422다. 권한은 형식보다 먼저 보므로 관리자 계정에는 꼴이 틀려도 403이다
- [ ] 위반의 `field`는 `body.cron`, `body.timezone`, `body.keep`이다. 보관 수는 1에서 100까지의 정수다

### 예약의 칸과 규칙(`agent_os.http`의 함수)

- [ ] `BackupSchedule`은 `{id, cron, timezone, keep, enabled, next_run, last, missed_at}`이다. 시각은 시간대를 붙인 ISO 8601이다
- [ ] 예약을 만들거나, 고치거나, 켜면 다음 실행 시각을 지금부터 센다. 끄면 비운다
- [ ] `last`는 그 예약의 식별자를 트리거에 든 가장 최근 백업이나 실패의 기록 하나의 `{started_at, finished_at, status, reason}`이고 없으면 비었다. 서버가 마지막 종료 시각을 따로 기록하지 않고 백업 파일의 `finished.json`과 실패의 기록의 `finished_at`이 그 값이다
- [ ] `missed_at`은 켜진 예약의 다음 실행 시각이 지금보다 10분 넘게 지났으면 그 시각이고 아니면 비었다. 꺼진 예약은 대상이 아니다
- [ ] cron 표현식은 cronsim에 넘기기 전에 칸이 다섯인지 센다(cronsim은 여섯 칸을 받아 맨 앞을 초로 읽는다). cronsim의 예외는 `ValueError`가 아니라 `CronSimError`라 그 이름으로 잡는다. 시간대는 `zoneinfo`가 아는 이름만 받는다. 다음 실행은 그 시간대의 지금 시각(시간대를 붙인 값)을 cronsim에 넣어 센다(명세 "예약과 cron")

### 저장과 조립

- [ ] 예약 표를 읽고 쓰는 어댑터를 지금의 PostgreSQL 어댑터 곁에 둔다. 예약 표를 맡는 포트를 `agent_os.http`에 Protocol로 선언하고, 관리 라우터가 받으며, `server.create_app`이 넘긴다. 계약을 뽑는 스텁 포트도 함께 둔다
- [ ] 의존성 선언(`pyproject.toml`과 `uv.lock`)에 cronsim과 `tzdata`를 더하고, `docs/constitution/tech.md`의 런타임 의존성 칸에서 "아직 선언하지 않았으며"를 고친다(명세 "ADR과 문서"). 설치한 cronsim의 판을 프로브 `cron_library`가 잰 2.9와 견주고, major가 다르면 그 프로브의 사례를 다시 잰다(`docs/agents/issue-tracker.md`의 "프로브와 근거"). 그 프로브는 PR 봇의 지적을 반영한 판을 다시 돌리지 않았으므로, 다시 돌리면 일지 `docs/journal/2026-12-04-0450-ops-backup-upgrade-spec.md`의 "다음"의 "프로브를 다시 돌릴 때"를 읽고 값을 다시 읽는다

### 계약

- [ ] 여섯 오퍼레이션을 권한 표에 `manage_backups`로 더하고, `openapi.json`과 생성한 TS 타입(`web/packages/api-client`)이 같은 커밋에 실린다

### 시험(명세 Testing Decisions 2의 예약 몫, `tests/test_server.py`)

- [ ] 권한(시스템 관리자만, 관리자 403, 로그인하지 않으면 401)
- [ ] 만들기, 고치기, 켜고 끄기, 지우기와 404
- [ ] 표현식의 422 글 둘(여섯 칸과 `@daily`는 첫 글, cronsim이 거부한 `61 * * * *`·`0 3 * * 8`·`0 3 30 2 *`은 둘째 글), 모르는 시간대, 보관 수의 범위, 형식이 틀린 예약 번호의 422
- [ ] 미리 보기의 세 때. 서울과 뉴욕의 서머타임 사례(뉴욕의 가을에 두 번 오는 01:30은 그날 한 번, 봄의 없는 02:30은 그날 03시대에 한 번)는 프로브 `cron_library`의 사례를 옮긴다
- [ ] 예약 행의 `next_run`(켜면 지금부터 센 때, 끄면 빈 값)과 `last`(그 예약의 가장 최근 백업이나 실패의 기록), 가짜 시계를 10분 넘게 옮긴 뒤의 `missed_at`
- [ ] 예약을 지워도 그 예약의 백업이 06의 목록에 남는다
- [ ] 예약 표 어댑터의 시험은 진짜 테스트 데이터베이스(시험마다 복제한 것)로 한다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다
- [ ] 서버 라우트와 api-client를 고쳤으므로 관리 화면 e2e를 로컬에서 친다. `src/agent_os/adapters/`와 `src/agent_os/main.py`를 고치므로 `-m llm`과 로컬 모델 시험(`--yes` 없이 쳐 비용을 사용자에게 보인 뒤)도 친다
