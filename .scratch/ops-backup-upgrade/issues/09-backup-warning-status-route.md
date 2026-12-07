# 09: 백업 경고 상태 경로

**What to build:** 관리 화면의 '백업' 메뉴가 경로 하나(`GET /backup-status`)로 경고 세모를 붙일지 정한다. 답 `BackupStatus {warning}`의 `warning`은 아래 넷 가운데 하나이거나 비었고, 여럿이 겹치면 앞의 것 하나다.

| 차례 | `warning` | 붙는 때 |
|---|---|---|
| 1 | `missed` | 제때 돌지 않은 켜진 예약이 있다 |
| 2 | `latest_failed` | 가장 최근의 예약 백업이 실패했다 |
| 3 | `none_enabled` | 예약이 있지만 켜진 것이 없다 |
| 4 | `no_schedules` | 예약이 하나도 없다 |

메뉴가 백업 목록과 예약 목록을 모두 읽지 않게 하려고 경로를 따로 둔다. 경로를 짓는 이 티켓이 그 경로를 계약에 더한다(ADR 0068 이력 2026-12-05). 규칙은 07의 예약 칸(`missed_at`)과 06의 백업 목록에 기대므로 07 뒤에 들고, 08(지켜보는 작업)과는 나란히 갈 수 있다.

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "제때 돌지 않은 예약과 경고", "관리 경로"의 `get_backup_status` 행과 `BackupStatus` 글머리, Testing Decisions 2다. 결정은 ADR 0068 이력 2026-12-04의 "경고가 넷이다"다.

**Blocked by:** 07

**Status:** ready-for-agent

### 경로와 규칙

- [ ] `get_backup_status`(`GET /backup-status`) 200 `BackupStatus {warning}`. 권한은 `manage_backups`다
- [ ] 경고의 차례와 판정은 `agent_os.http`의 함수가 갖는다
- [ ] "가장 최근의 예약 백업"은 예약 트리거를 든 백업과 실패의 기록 가운데 시작한 때가 가장 늦은 것이다. 백업 중인 것은 세지 않는다. 지금 예약 표에 있는 예약의 것만 센다. 그래서 예약을 모두 지우면 지운 예약의 마지막 백업이 실패였어도 경고는 `no_schedules`이고, 다른 서버에서 옮겨 온 백업과 실패의 기록도 세지 않는다

### 계약

- [ ] 권한 표에 줄을 더하고, `openapi.json`과 생성한 TS 타입(`web/packages/api-client`)이 같은 커밋에 실린다

### 시험(명세 Testing Decisions 2의 경고 몫, `tests/test_server.py`)

- [ ] 권한(시스템 관리자만, 관리자 403, 로그인하지 않으면 401)
- [ ] 경고 넷이 각각 서고, 겹치면 차례의 앞 것 하나가 나온다. 아무 경고도 없으면 빈 값이다
- [ ] 백업 중인 행은 "가장 최근의 예약 백업"으로 세지 않는다
- [ ] 지금 표에 없는 예약의 실패는 `latest_failed`로 세지 않는다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다
- [ ] 서버 라우트와 api-client를 고쳤으므로 관리 화면 e2e를 로컬에서 친다
