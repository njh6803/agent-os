# 2026-12-08 (11:55) 백업 볼륨과 도구, 예약 표, 서버 잠금을 배포에 들인다 (ops-backup-upgrade 03)

브랜치 `feature/03-backup-volumes-tools-schedule-table-and-server-lock`, 워크트리 `.claude/worktrees/backup-03-volumes`. 모델 Sonnet 5.5 / high. 티켓은 `.scratch/ops-backup-upgrade/issues/03-backup-volumes-tools-schedule-table-and-server-lock.md`다. 고정점은 `origin/dev` `5e4d1bdef`(02의 병합 커밋)이다. 이 PR은 제목에 느낌표를 붙이는 PR이다(`compose.yaml`을 바꾸고 표 판이 오른다).

## 사용자 프롬프트

이 세션은 다른 세션이 연 것이라 사용자가 직접 친 말은 없고, 결정을 사용자에게 묻지 않았다. 위임문 원문은 이렇다.

> 사용자(위임한 세션): Background (from the session that started this one):
> Agent OS 저장소의 `ops-backup-upgrade` 기능을 티켓 순서대로 구현하는 중입니다. 티켓 01(`agent-os backup create`와 `backup list`, PR 690)과 티켓 02(`widget-admin backup create`와 `backup list`, PR 694)가 `dev`에 병합되어 03이 막힘 없이 풀렸습니다. 01에서 만든 `LocalBackups`(`src/agent_os/adapters/backups.py`), 규칙(`src/agent_os/http/backups.py`), 시험 이음매(`tests/backup_tools.py`)가 03의 기반입니다. 봇 리뷰에서 보류한 Minor 항목(`try_lock`의 명령·질의 섞임, 목록이 폴더를 바꾸는 것)은 티켓 06이 정할 일이라 03에서 다루지 않습니다. 주 체크아웃 `C:\project\agent`는 아직 당기지 않았으니, 새 워크트리는 `origin/dev`를 기준으로 땁니다.
>
> Task:
> /implement .scratch/ops-backup-upgrade/issues/03-backup-volumes-tools-schedule-table-and-server-lock.md
>
> 범위는 "티켓까지"입니다. 티켓과 명세(`.scratch/ops-backup-upgrade/spec.md`), ADR 0068을 먼저 읽고 시작합니다. 직전 일지(`docs/journal/2026-12-05-0551-agent-os-backup-create-and-list.md`와 티켓 02의 일지)의 "다음"과 보류 항목도 확인합니다.
>
> 끝은 PR을 열고 CI가 초록이 되는 데까지입니다. 이 티켓은 `compose.yaml`을 바꾸므로 PR 제목에 느낌표(깨는 변경 표시)를 붙이는지 `tools/check_notes.py`와 `docs/constitution/operations.md`로 확인하고 따릅니다. 병합은 사용자가 따로 말할 때만 합니다.

## 만든 것

- **배포.** `deploy/standalone/compose.yaml`에 백업 볼륨 둘(`backups`, `widget-backups`)을 더하고 두 서버의 `/data/backups`에 붙였다. 두 서버의 `command:`가 `--backups /data/backups`를 준다.
- **이미지.** `deploy/images/serve.Dockerfile`과 `widget-admin.Dockerfile`이 compose가 고정한 PostgreSQL 이미지(같은 digest)에서 `pg_dump`, `pg_restore`, `psql`과 라이브러리를 옮겨 온다. `/data/backups`는 10001 소유이고 `CMD`가 `--backups`를 준다. serve 이미지는 예시 플러그인을 `/usr/share/agent-os/plugins`에도 root 소유로 둔다.
- **표.** 마이그레이션 `0003_backup_schedules.py`와 Core `Table`(`adapters/postgres/backup_schedule_tables.py`), 정의와 실제 표를 견주는 시험(`tests/adapters/test_postgres_backup_schedule_tables.py`).
- **서버 잠금.** `LocalBackups.try_server_lock`과 `.server.lock`. 두 서버(`main.py`, `widget_admin/main.py`)가 뜰 때 쥐고 떠 있는 내내 쥔다. 쥐지 못하면 "같은 백업 폴더를 쓰는 서버가 떠 있거나 복원이 도는 중이다." 한 줄을 찍고 1로 끝난다. 뜰 때 `.backup.lock`을 걸어 보아 쥐었을 때만 만들다 만 `.partial`을 치운다. `--backups`는 기본값 없이 받는다(없으면 argparse 2). 서버를 띄우는 자리(`tests/test_assistant_llm.py`, `tests/test_main.py`, `tests/widget_admin/*`, `web/packages/e2e-stack`, `web/apps/admin/e2e/stack.ts`, 단독 배포 e2e)는 모두 자기 백업 폴더를 준다.
- **판 내기.** `release.yml`이 compose가 고정한 PostgreSQL 이미지에도 같은 Syft·Grype 문턱을 돌린다(`tools/release_ci.py`). `docs/constitution/tech.md`의 "워크플로는 아직 고치지 않았다"를 지웠다. 헌법 판은 3.1.15로 올렸다(형제 브랜치가 3.1.14를 먼저 매겨 두었다).
- **업그레이드 노트.** `docs/release-notes/upgrade/backup-volumes.md`. 손 백업(rc.1, rc.2~rc.4, rc.5 이후), 새 compose로 바꾸기, 새 판의 백업 명령, 되돌리기 일곱 단계.
- **시험.** `tests/test_serve_server_lock.py`, `tests/widget_admin/test_server_lock.py`(별도 프로세스 둘로 둘째가 1과 한 줄로 끝나는 것), 이미지 digest 시험(`tests/test_postgres_image_pin.py`), 릴리스 시험 셋, 단독 배포 e2e 이미지 시험 셋(`pg_dump` 등의 `--version`, 백업 볼륨 소유와 쓰기, `/usr/share/agent-os/plugins/agents`).
- **프로브.** `.scratch/ops-backup-upgrade/probes/upgrade_note/`. 노트의 명령을 rc.6 묶음과 이 변경의 이미지로 그대로 쳐 본다.
- **규칙.** `.claude/rules/adapters.md`, `.claude/rules/widget-admin.md`에 `.server.lock` 항목을 더했다.

## 티켓이 정하지 않아 이 세션이 고른 것

- 첫 항목(multi-instance가 먼저 지어졌는지)은 `.scratch/multi-instance/`에 `plan.md`뿐이고 티켓도 코드도 없어, 서버를 여럿 띄우는 배치가 없음을 보고 넘어갔다.
- `.gitignore`에 `/backups/`와 `/widget-backups/`를 더했다. README의 개발 실행 명령(`--backups backups`, `--backups widget-backups`)이 저장소 뿌리에 만드는 폴더라서다.
- `backup create`는 `.server.lock`을 보지 않는다(명세 160·163·164행). 서버를 먼저 멈추라는 안내는 일관된 사본을 얻으려는 것이지 명령이 막아서가 아니다.

## 시험과 구현에서 드러난 것

- 프로브 첫 판은 둘을 드러냈다. 노트가 `new-backup` 폴더를 만들게 하지 않아 `docker compose cp`가 `no such directory`로 1이었고(노트 1번이 두 폴더를 만들게 고쳤다), 프로브가 사이트 파일의 공개 키 경로를 윈도 경로로 바꾸지 못해 서버가 건강하지 못했다. 고친 둘째 판은 측정 43, 측정 아님 0, 종료 코드 0이다.
- 노트 첫 문단의 주장(표 판이 `0003`인 데이터베이스를 옛 판의 `migrate`가 거부한다)과 되돌리기 1~7(`down -v`가 새 볼륨 둘만 남긴다, 손 복원 넷으로 계정·위젯 설정·표 판 `0002`·표지 파일이 돌아온다, 지웠던 예시 플러그인이 되살아난다, `rotate-key`가 0)을 모두 프로브가 쳐서 맞았다.
- 에디터의 pyright 진단이 새 테스트 파일에 낡은 오류를 찍었으나 `uv run pyright`는 0 errors였다(02에서도 같았다).

## 셀프 리뷰(표준 축 + 명세 축)

고정점 `5e4d1bdef`, 고친 파일 35, 미추적 7, 커밋 0. 두 축을 서브에이전트로 돌렸고 Critical은 없었다. 아래는 보고를 이 세션이 코드와 명세로 다시 본 뒤의 판정이다.

**고친 것**

| 지적 | 판정 | 처리 |
|---|---|---|
| 노트가 서버가 떠 있으면 `backup create`가 티켓 04의 복원용 문구를 찍고 1로 끝난다고 적었다(표준 Major, 명세 지적 1이 같다) | 유효. `create`는 `.backup.lock`만 걸고 그 글은 티켓 04의 것이다(명세 160·163·164행, 코드 `backup.py` 96행) | 서버가 떠 있어도 돈다는 것과, 다른 백업이나 복원이 도는 중이면 "다른 백업이나 복원이 도는 중이다."로 1이라고 고쳤다 |
| `.claude/rules/widget-admin.md`와 `adapters.md`가 아직 없는 복원 명령을 현재형으로 적었고 인용도 원문과 달랐다(표준 Major) | 유효. 규칙은 다음 실행에 바로 영향을 준다 | 서버의 한 줄(원문 글자 그대로)과 `backup create`는 보지 않는다는 것을 적고, 복원 명령은 "들어오면"으로 고쳤다 |
| `serve.Dockerfile` 주석이 쓰는 자리를 "플러그인 루트와 트레이스 폴더뿐"이라 했다(명세 지적 2) | 유효. 이 변경이 백업 폴더를 더했다 | 백업 폴더를 더했다 |
| 노트 4번이 rc.1만 가리키고 rc.1~rc.4가 `WIDGET_ADMIN_DATABASE_PASSWORD`도 요구한다는 말이 없다(표준 Minor, 명세 지적 4) | 유효. `widget-admin-server.md` 1·10행이 같은 사실이다 | 4번에 그 줄과, 없으면 컨테이너가 하나도 안 만들어진다는 것을 더했다 |
| 되돌리기 5번 "2번에서 뜬 백업"이 두 번호 목록 때문에 모호하다(표준 Minor) | 유효 | "처음 목록의 2번"으로 가리켰다 |
| `test_마이그레이션_0003이_가장_새_판이다`가 `== "0003"`이라 다음 마이그레이션이 오면 깨진다(표준 Minor) | 유효. 같은 PR이 `0002` 시험을 `>=`로 풀었다 | `>= "0003"`으로 풀고 이름을 `…0003까지_올라간다`로 바꿨다 |
| README의 `--backups backups`·`widget-backups`가 뿌리에 추적되지 않는 폴더를 만든다(표준 Minor, 명세 지적 3) | 유효 | `.gitignore`에 두 폴더를 더했다 |

**남긴 것과 이유**

- `tests/test_postgres_image_pin.py`의 `DOCKERFILE_COUNT`·`DOCKERFILE_SAMPLE`이 쓰는 시험 뒤에 정의됐다(Nit). 모듈 상수라 동작이 같고, 이 파일의 다른 상수도 같은 모양이라 두었다.
- `_hold_server_lock`과 `_sweep_on_start`가 두 `main.py`에 거의 같다(Duplicated Code), `SERVER_BUSY_MESSAGE`가 세 곳에 있다. 두 설치 묶음이 서로 import하지 않는 규칙(CLAUDE.md 레이어) 때문이다.
- 명세 지적 (a): compose의 `--backups`·볼륨과 Dockerfile `CMD`를 묶는 정적 시험은 더하지 않았다. 티켓이 요구하지 않았고, 단독 배포 e2e가 compose로 실제 서버 둘을 띄워 같은 것을 본다(코드를 읽었다).
- 봇 리뷰에서 보류한 `try_lock`의 명령·질의 섞임과 목록이 폴더를 바꾸는 것은 위임문대로 티켓 06 몫이다.

## 검증 결과

아래는 이 세션이 쳐서 출력을 직접 본 것이다.

- `uv run python tools/run_checks.py` 한 바퀴를 셀프 리뷰 반영 전에 쳐 통과를 봤다. 그 뒤에 고친 것(노트, 규칙 둘, Dockerfile 주석, `.gitignore`, 시험 하나, 헌법 판, 카나리아 명세)은 `uv run ruff check .`(통과), `uv run python tools/check_instructions.py`(종료 코드 0), 고친 시험 파일의 `uv run pyright`(0 errors), 마이그레이션 시험 둘(15개 통과)을 따로 쳤고, 커밋의 pre-commit이 한 번 더 본다.
- 로컬 e2e: 단독 배포 31개, 관리 화면 19개, 위젯 57개, 위젯 테스트 페이지 36개가 모두 통과했다.
- `uv run --env-file ../../../.env pytest -m llm -q`: 24개 통과, 실패 0.
- 업그레이드 노트 프로브 `bash .scratch/ops-backup-upgrade/probes/upgrade_note/probe.sh`: 측정 43, 측정 아님 0(노트의 명령을 고치지 않은 판이다. 노트 문장은 그 뒤 세 곳을 고쳤고 명령은 바뀌지 않았다).
- 새 `claude -p` 세션의 카나리아: `widget_admin_rule_server_lock.toml`(새, 이 티켓이 더한 항목) 통과 4, "없음" 섞임 0. 실험군 셋이 두 구절을 글자 그대로 옮겼고 대조군은 "없음"이었다. `adapters_rule_backup_lock.toml`(같은 `adapters.md`의 잠금 항목을 고쳤다)도 다시 돌려 통과 4, "없음" 섞임 0이었다. 둘 다 `tools/canary.py`가 찍은 집계다.
- **로컬 모델 시험은 돌리지 못했다.** 규약은 `uv run --env-file ../../../.env python tools/llm_local.py run`을 `--yes` 없이 쳐 예상 비용을 사용자에게 보인 뒤에만 `--yes`로 돌리는 것이다. 어림은 Runpod 웹 요약(2026-11-13, 원문 대조 안 함)의 시간당 값으로 RTX A5000 파드 둘 약 30분에 $0.27(90분 상한 $0.81)이다. 위임한 세션이 사용자의 허락("로컬 모델 시험 돌려도 돼")을 전해 `--yes`로 쳤으나 자동 모드 분류기가 Runpod 대여 실행을 거부했다(이 세션이 본 결과, 분류기의 이유는 "Destructive or Unwanted Actions"). 거부는 우회하지 않았다. 사용자가 "네, PR 먼저"라고 답해(위임한 세션이 전했다) 이 시험은 PR을 연 뒤에 사용자가 직접 돌리거나 권한을 허용할 때 돌린다.

## PR 직전 리뷰

기준 `origin/dev` 위의 커밋 `557a1469b`를 대상으로 `coderabbit-review` 서브에이전트가 돌렸다. CLI는 끝까지 돌았다(`coderabbit` 0.7.5, `review_completed`, 종료 코드 0, 서브에이전트 보고). `Seat: not assigned`였으나 리뷰는 돌았다. 첫 시도(`--committed --include-untracked`)는 옵션을 함께 쓸 수 없다는 인자 오류로 시작하지 못했고, `--committed --base origin/dev`로 다시 돌려 끝났다. 지적 8건 가운데 유효 4(모두 Minor), 오탐 4였다. 아래 판정은 이 세션이 코드로 본 것(`tools/release_ci.py`와 그 시험의 빨강)과, 서브에이전트의 보고를 그대로 받은 것(프로브 셋)을 가른다.

| 지적 | 판정 | 처리 |
|---|---|---|
| `tools/release_ci.py`의 `postgres_image()`가 따옴표로 감싼 `image:` 값을 놓쳐, 하나만 따옴표면 그 서비스가 점검 밖에 남는다(Minor) | 유효. 시험을 먼저 써서 "PostgreSQL 이미지를 읽지 못했다"로 빨간 것을 봤다(손으로 쳤다, `uv run pytest -q tests/tools/test_release_ci.py -k 따옴표`) | 값의 양쪽 따옴표를 벗기게 고쳤고 시험이 초록이다. 지금 compose는 따옴표가 없어 당장의 문제는 아니었다 |
| `probe.sh`의 표지 파일 검사가 두 볼륨을 합쳐 읽어 한쪽만 남아도 통과한다(Minor) | 보류 | 프로브는 근거 자료이고, 고치면 노트의 근거인 한 바퀴(약 3분, Docker)를 다시 돌려야 한다. 볼륨마다의 표지는 `docker compose exec`로 읽지 않은 채 둘의 합만 본다. 아래 "다음"에 적었다 |
| `probe.sh`의 서버 잠금 검사가 `.server.lock`이 보이는지만 본다(Minor) | 보류 | 쥠 자체는 `tests/test_serve_server_lock.py`와 `tests/widget_admin/test_server_lock.py`가 별도 프로세스 둘로 단언한다. 노트의 명령을 재는 것이 프로브의 일이라 둔다 |
| `probe.sh`의 `widget-admin serve --backups` 없는 검사가 종료 코드 2만 본다(Minor) | 보류 | `tests/widget_admin/test_commands.py`가 같은 입력의 오류 글을 본다. 프로브 쪽 보강은 위 첫 보류와 같이 다음에 한다 |
| `release.yml`의 점검 노트에 `--grype postgres=`가 빠졌다, `verify-files` 허용 목록에 postgres 두 파일이 없다, 되돌릴 때 `agent-os-old`에서 프로젝트 이름이 달라진다, `tests/widget_admin/support.py`가 빈 argv에서 터진다 | 오탐 | 서브에이전트가 `tools/release.py`와 `required_files`, compose의 `name: agent-os`, 호출처를 읽어 반박했다. 이 세션도 `tests/tools/test_release.py`의 postgres 경고 시험이 이 커밋에 들어 있음을 코드에서 봤다 |

서브에이전트가 직접 읽은 것 가운데 Critical·Major는 없었다. 이미지를 빌드하지도 `ldd`를 돌리지도 않아 복사한 라이브러리 목록이 `psql`을 띄우기에 충분한지는 이 리뷰가 확인하지 못했다. 그 확인은 단독 배포 e2e의 `--version` 시험과 업그레이드 노트 프로브(둘 다 실제 이미지)가 이미 했다.

## 회고

후보 셋을 냈고 승인 0, 기각 3, 넘김 0이다. 만료할 항목은 없었다(`uv run python tools/queue_open_rows.py`의 "만료할 항목"이 없음이었다. 손으로 쳤다).

| 후보 | 판정 | 근거 |
|---|---|---|
| 아직 없는 복원 명령의 문구가 노트에는 `backup create`의 거짓 동작으로, 규칙 파일 둘에는 현재형으로 적혔다. 표준 축과 명세 축이 둘 다 잡았다 | 기각 | 리뷰가 잡도록 둔 기준(`code-review`의 두 브리프의 주장 검증)을 어겨 리뷰가 잡은 사건이라 리뷰가 제 몫을 한 것이다(4단계의 회차로 세는 것). 02의 회고가 같은 사건(규칙 파일의 복원 명령 현재형)을 같은 까닭으로 기각했고 이번이 둘째다. 검사로 옮길 수 있는 꼴이 아니다. 어느 문장이 아직 없는 기능을 가리키는지는 내용을 알아야 판정된다(어림) |
| 에디터의 pyright 진단이 새 시험 파일에 "Type of … is unknown"을 열 건 찍었으나 `uv run pyright`는 0 errors였다 | 기각 | 02의 회고가 같은 사건을 기각했고 까닭이 같다. 에디터의 도구는 저장소 밖이고 판정자는 `uv run pyright`다(원칙 III) |
| 규칙 파일 둘과 `tech.md`를 고친 뒤 커밋 직전에야 `sibling_overlap`이 헌법 판 올리기와 카나리아를 알렸다 | 기각 | 이미 있는 도구가 커밋 전에 알렸고 아무것도 잃지 않았다. 알림이 PR 열기 직전에 오는 것이 이 도구의 설계이고(`CLAUDE.md` 환경 함정의 커밋 전 절차), 일지도 같은 도구가 온 뒤에 썼다 |

일지에만 남기는 것: 위 기각 셋. 승인은 없어 대기열 항목은 쓰지 않았다. 사용자가 판정을 뒤집은 것은 없다.

## 다음

- **프로브 `upgrade_note/probe.sh`를 보강한다(PR 직전 리뷰가 보류한 Minor 셋).** 표지 파일을 볼륨마다 따로 읽고, `widget-admin serve`를 `--backups` 없이 띄웠을 때의 오류 글도 본다. 노트의 명령은 바뀌지 않으므로 한 바퀴를 다시 돌려 측정 수를 갱신한다.
- **로컬 모델 시험을 돌리고 티켓을 닫는다.** 사용자가 직접 `uv run --env-file ../../../.env python tools/llm_local.py run --yes`를 치거나 이 세션의 권한을 허용하면 돌리고, 끝나면 `llm_local.py sweep`도 돌려 남은 서버와 상태 폴더를 치운다. 결과(통과 수와 토큰 합계)는 이 일지와 PR 본문에 적는다. 티켓의 `Status`는 그 한 항목(로컬 모델 시험)이 남아 `in-progress`다. 시험이 통과하면 그 칸을 체크하고 `Status: done`으로 바꾸고 `uv run python tools/plan_table.py`를 돌려 `.scratch/plan.md`와 같은 커밋에 싣는다. PR의 CI는 가리키는 티켓이 `done`인지 보므로(`tools/check_ticket.py --ci`) 닫기 전에는 그 검사가 빨갛다.
- **티켓 04(복원 명령)가 `.server.lock`을 쥔다.** 서버가 떠 있는 동안 복원이 돌지 않게 하는 길이 서버가 그 잠금을 쥐는 것 하나라서, 이 변경이 그 전제를 지었다. 복원 명령이 `.backup.lock`도 함께 쥔다. 규칙 파일 두 곳의 "들어오면" 문장은 그때 현재형으로 고친다.
- **봇 리뷰가 보류한 `try_lock`의 명령·질의 섞임과 목록이 폴더를 바꾸는 것은 티켓 06이 정한다.**
