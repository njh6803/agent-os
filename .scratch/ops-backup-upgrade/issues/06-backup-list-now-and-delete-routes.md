# 06: 백업 목록, '지금 백업', 지우기 경로와 권한 '백업 관리'

**What to build:** 시스템 관리자가 관리 API로 Agent OS 쪽 백업 목록을 쪽마다 읽고(백업 수, 크기의 합, 백업 볼륨이 든 디스크의 남은 자리를 담은 요약과 함께), '지금 백업'으로 백업 하나를 시작하고(202와 그 이름), 백업이나 실패의 기록 하나를 지운다. 다른 백업이나 복원이 도는 중에 온 '지금 백업'은 409 "다른 백업이나 복원이 도는 중이다."다. 이 경로들은 새 권한 '백업 관리'(`manage_backups`)를 요구하고, 그 권한은 시스템 관리자에게만 있다. 관리자 계정은 403이다.

경로를 짓는 이 티켓이 그 경로를 계약(`openapi.json`)에 더한다(명세 "티켓을 나눌 때 함께 둘 것"의 첫 글머리, ADR 0068 이력 2026-12-05). 그래서 dev의 어느 커밋에서든 계약에 적힌 경로에 실제 `serve`가 계약대로 답한다. `serve`가 백업 폴더를 받는 것(`--backups`)은 03이 들였으므로 03 뒤에 든다.

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "관리 경로"(`list_backups`, `create_backup`, `delete_backup`의 행과 그 아래 글머리), "겹친 요청의 답", "만들다 만 것 치우기", "예약을 지켜보는 작업"의 "백업은 따로 띄우고 기다리지 않는다", "디스크에 남은 자리", "층과 포트", "ADR과 문서"의 규칙 파일 글머리, Testing Decisions 2다. 결정은 ADR 0068 결정 "권한", "지금 백업", "층과 계약"과 그 이력 2026-12-04의 "겹친 '지금 백업'은 409다", 2026-12-05다.

**Blocked by:** 03

**Status:** ready-for-agent

### 경로

- [ ] `list_backups`(`GET /backups?after=&limit=`)가 200 `BackupPage {backups, next_cursor, summary}`를 낸다. 쪽 나누기는 실행 목록과 대화 목록의 꼴(불투명 커서, `limit` 기본 50·상한 200, `next_cursor`는 받은 행이 `limit` 개일 때만, 커서가 틀리면 422)이다(`.claude/rules/admin.md`). 정렬은 시작한 때의 내림차순이고 같으면 이름의 내림차순이다
- [ ] `summary`는 `{count, total_bytes, free_bytes}`이고 쪽과 상관없이 볼륨 전체의 값이다. 남은 자리는 백업 폴더에 `shutil.disk_usage`를 물어 얻는다
- [ ] 행 `Backup`은 `{name, started_at, finished_at, trigger, size_bytes, status, reason}`이고 `status`는 `succeeded`, `failed`, `running`이다. 백업 중인 행은 `finished_at`과 `size_bytes`가 비었고, 실패한 행은 `size_bytes`가 비었다. 머리 정보를 읽지 못하는 `.tar`와 읽지 못하는 실패의 기록은 실패한 행이고 `trigger`와 `finished_at`이 비었으며 `started_at`은 이름의 시각이다. 그래서 `trigger`는 비울 수 있는 칸이다
- [ ] 목록은 읽기 전에 남은 `.partial`을 치운다. `.backup.lock`을 기다리지 않고 걸어 보아, 쥐었을 때만 01의 치우기로 `.partial`을 실패의 기록(까닭 "만드는 중에 서버나 명령이 꺼졌다.")으로 바꾼 뒤 바로 푼다. 그 뒤에도 남은 `.partial`은 지금 만들어지는 것이라 백업 중인 행이다(명세 "만들다 만 것 치우기"). 그래서 서버가 떠 있는 동안 서버 명령이 죽으며 남긴 것이 '백업 중'으로 남아 화면의 '지금 백업'을 막지 않는다
- [ ] `create_backup`(`POST /backups`)은 백업을 앱 수명이 소유하는 작업으로 띄우고 202 `BackupStarted {name}`으로 바로 돌아온다. 트리거는 `{"kind": "now"}`다. 잠금을 쥐지 못하면 409 `conflict`이고 봉투의 글은 "다른 백업이나 복원이 도는 중이다."다. 서버가 내려가면 그 작업이 취소되고 남은 `.partial`은 다음에 뜰 때 치운다(03)
- [ ] `delete_backup`(`DELETE /backups/{name}`)은 `{name:verbatim}`과 01이 `agent_os.http`에 둔 이름 패턴으로 받는다(`.claude/rules/http.md`의 `verbatim` 규칙). 그 이름의 `.tar`나 `.failed.json`을 지우고 204다. 없으면 404, 백업 중이면 409, 꼴이 틀리면 422다. 지울 파일은 `http`의 함수가 포트가 돌려준 목록에서 고른다. 그 이름의 `.tar.partial`이 있으면 409, `.tar`나 `.failed.json`이 있으면 그 파일 이름 하나를 포트에 넘겨 지우고, 없으면 404다. 어댑터는 받은 파일 이름 하나를 지운다(명세 "층과 포트"). 지우기는 치우기를 부르지 않는다. 명세 "만들다 만 것 치우기"가 드는 때에 지우기가 없어서, 서버가 떠 있는 동안 서버 명령이 죽으며 남긴 `.partial`의 이름으로 목록을 읽기 전에 지우면 409다. 목록을 한 번 읽으면 그 `.partial`이 실패의 기록으로 바뀌어 지울 수 있고, 관리 화면은 목록의 행 메뉴에서만 지운다(10)
- [ ] 오류는 모두 지금의 봉투 `{code, message, violations, request_id}`다. `create_backup`의 202는 이 저장소의 첫 202다

### 포트와 조립

- [ ] 백업 볼륨과 도구를 맡는 포트를 `agent_os.http`에 Protocol로 선언한다. `agent_os.admin`의 관리 라우터가 그 포트를 받고, `server.create_app`이 넘기며, `src/agent_os/main.py`가 01의 어댑터로 만든다. 목록의 정렬, 쪽 나누기, 이름 가려내기, 읽지 못하는 행과 백업 중인 행의 규칙, 지우기가 지울 파일을 고르고 404와 409를 가르는 것은 `http`의 함수가 갖는다(명세 "층과 포트"). 어댑터가 고르면 가짜 포트를 넣는 아래 시험이 그 판정을 재지 못한다
- [ ] 계약 파일은 스텁 포트로 뽑으므로(`tools/export_openapi.py` 머리 독스트링) 새 포트의 스텁을 함께 둔다

### 권한과 계약

- [ ] 권한 표(`src/agent_os/http/permissions.py`)에 권한 `manage_backups`와 세 오퍼레이션의 줄을 더하고, 관리자 단계에는 주지 않는다. 전수 검사(`tests/test_permissions.py`)가 초록이다
- [ ] `openapi.json`과 생성한 TS 타입(`web/packages/api-client`)이 같은 커밋에 실린다
- [ ] `.claude/rules/admin.md`의 409를 내는 경로 문장에 백업 경로를 더하고, `.claude/rules/http.md`의 "권한은 다섯 … 관리자는 `manage_accounts`를 뺀 넷을 갖는다"를 여섯과 그 나눔으로 고친다. 새 라우터를 더하면 같은 항목의 "걸리는 라우터는 … 넷이다"도 고친다(명세 "ADR과 문서"의 "규칙 파일은 그 문장을 거짓으로 만드는 변경이 고친다"). 고치기 전에 Skill 도구로 `writing-for-agents`를 부르고, 고친 규칙은 새 세션에서 불러 본다

### 시험(명세 Testing Decisions 2의 이 세 경로 몫, `tests/test_server.py`)

- [ ] `create_app`으로 지은 앱을 httpx로 부른다. 포트는 가짜이고 규칙은 진짜가 돈다. 시각은 `create_app`이 받는 가짜 시계로 정한다
- [ ] 권한: 시스템 관리자만 되고, 관리자는 403, 로그인하지 않은 요청은 401이다. 권한은 형식보다 먼저 보므로 관리자 계정에는 꼴이 틀린 이름도 403이다
- [ ] 목록의 쪽 나누기와 요약, 실패한 행과 머리 정보를 읽지 못하는 행, 백업 중인 행
- [ ] 목록의 치우기: 가짜 포트의 치우기가 남은 `.partial`을 실패의 기록으로 바꾸게 두면 목록에 그 행이 실패한 행으로 보인다(경로가 읽기 전에 치우기를 부르는지를 잰다). 치우기가 잠금을 쥐지 못해 남긴 `.partial`은 백업 중인 행이다. 실제 잠금과 파일로 치우는 것은 01이 진짜 어댑터로 잰다
- [ ] '지금 백업'의 202와 겹칠 때의 409
- [ ] 지우기의 204, 404, 409, 형식이 틀린 이름의 422. 204에서는 가짜 포트가 받은 파일 이름이 그 이름의 `.tar`나 `.failed.json` 하나이고, 404와 409에서는 포트의 지우기가 불리지 않는다
- [ ] 기록의 이름: 포트가 같은 초의 `…Z.tar`, `…Z-2.failed.json`, `…Z-3.failed.json`을 돌려주면 목록이 세 행으로 보이고 지우기가 이름 하나만 지운다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다. 계약 최신성은 지금의 시험이 본다
- [ ] 서버 라우트와 api-client를 고쳤으므로 관리 화면 e2e(`pnpm -C web/apps/admin exec playwright test`)를 로컬에서 친다
- [ ] `src/agent_os/main.py`나 `src/agent_os/adapters/`를 고치면 `-m llm`과 로컬 모델 시험(`--yes` 없이 쳐 비용을 사용자에게 보인 뒤)도 친다
