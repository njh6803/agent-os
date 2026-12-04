# 03: (느낌표 PR) 백업 볼륨과 도구, 예약 표, 서버 잠금을 배포에 들인다

**What to build:** 운영자가 이 판으로 올리면, 배포 파일 묶음의 `compose.yaml`에 백업 볼륨 둘(Agent OS 쪽과 위젯 쪽)이 생기고 두 서버(`serve`와 위젯 관리 서버)의 `/data/backups`에 붙는다. 두 서버 이미지에는 백업 도구 셋(`pg_dump`, `pg_restore`, `psql`)과 백업 폴더가 들어, 서버에서 `docker compose run --rm --no-deps serve agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups`와 위젯 쪽의 같은 명령이 실제로 백업을 만든다. serve 이미지는 예시 플러그인(이미지에 함께 든 플러그인)을 볼륨에 가려지지 않는 둘째 자리 `/usr/share/agent-os/plugins`에도 둔다. Agent OS 데이터베이스에는 백업 예약의 표가 생긴다(마이그레이션 `0003`). 두 서버는 뜰 때 백업 폴더의 서버 잠금(`.server.lock`)을 쥐고, 같은 백업 폴더로 서버가 이미 떠 있으면 "같은 백업 폴더를 쓰는 서버가 떠 있거나 복원이 도는 중이다." 한 줄을 찍고 뜨지 않는다.

운영자가 `compose.yaml`을 새 묶음의 것으로 바꿔야 하고 표가 오르므로, 이 PR은 제목 접두에 느낌표를 붙이고 "올릴 때 할 일" 원고(`docs/release-notes/upgrade/<이름>.md`)를 싣는다(ADR 0068 Consequences "운영자가 올릴 때 손댈 것이 생긴다", `docs/constitution/operations.md`의 "릴리스 노트 원고"). 이 기능에서 가장 큰 티켓이다. 명세 "티켓을 나눌 때 함께 둘 것"이 볼륨 둘, 두 이미지의 도구와 백업 폴더와 예시 플러그인의 둘째 자리, 마이그레이션 `0003`, 원고, 판 내기의 PostgreSQL 이미지 점검, 단독 배포 e2e의 이미지 시험, 두 서버의 잠금과 `--backups`를 한 변경에 함께 싣도록 정했기 때문이다. 원고의 되돌리기 차례가 "먼저 새 판의 백업 명령으로 두 쪽을 백업해 꺼낸다"를 치므로 두 쪽의 만들기 명령(01, 02)이 먼저 든다.

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "티켓을 나눌 때 함께 둘 것"(느낌표 PR, 서버 잠금과 `--backups`), "한 번에 하나", "만들다 만 것 치우기", "서버 명령", "이미 낸 판에서 올릴 때", "예시 플러그인과 릴리스 노트"의 이미지 글머리, "백업 도구와 이미지", "예약을 지켜보는 작업"의 표 칸, Testing Decisions 1의 "서버 잠금"과 5의 이미지 시험 몫이다. 결정은 ADR 0068 결정 "두는 곳", "백업 도구는 데이터베이스 이미지에서 옮겨 온다", "이미 낸 판에서 올릴 때", "예시 플러그인"과 그 이력 2026-12-04다.

**Blocked by:** 01, 02

**Status:** ready-for-agent

### 먼저 볼 것

- [ ] 코드를 고치기 전에 multi-instance(`.scratch/multi-instance/plan.md`와 그 티켓)가 먼저 지어져 서버를 여럿 띄우는 배치가 있는지 본다. 있으면 이 변경으로 둘째 서버부터 뜨지 않게 되므로 멈춰 사람에게 묻는다(명세 "티켓을 나눌 때 함께 둘 것", 그 기능 계획의 2026-12-04 문단)

### 배포 파일 묶음과 이미지

- [ ] `deploy/standalone/compose.yaml`에 백업 볼륨 둘을 더하고 `serve`와 `widget-admin`의 `/data/backups`에 붙인다. 두 서버의 서버 명령(`command:`)이 `--backups /data/backups`를 준다
- [ ] `deploy/images/serve.Dockerfile`과 `deploy/images/widget-admin.Dockerfile`이 compose가 고정한 PostgreSQL 이미지와 같은 digest의 이미지에서 `pg_dump`, `pg_restore`, `psql`과 바탕에 없는 라이브러리를 옮겨 온다. 백업 폴더 `/data/backups`는 uid·gid 10001 소유로 만든다. 두 이미지의 기본 명령(`CMD`)도 `--backups /data/backups`를 준다
- [ ] serve 이미지가 예시 플러그인을 `/usr/share/agent-os/plugins`에도 root 소유로 둔다(명세 "예시 플러그인과 릴리스 노트")
- [ ] `tests/test_postgres_image_pin.py`에 두 Dockerfile이 도구를 옮겨 오는 이미지의 자리를 더해, 그 digest가 compose와 테스트 컨테이너와 CI의 것과 같은지 본다(명세 "백업 도구와 이미지")

### 예약 표

- [ ] 마이그레이션 `0003`이 백업 예약의 표를 만든다. 칸은 식별자(uuid), cron 표현식, 시간대, 보관 수, 켜짐, 다음 실행 시각(UTC, 꺼졌으면 빈 값), 만든 때, 고친 때다(명세 "예약을 지켜보는 작업"). 표의 정의는 지금의 PostgreSQL 어댑터 곁에 Core `Table`로 두고, 정의와 마이그레이션이 만든 실제 표를 견주는 시험을 둔다(선례 `.claude/rules/adapters.md`의 계정 저장소 항목과 `account_tables.py`). 예약을 읽고 쓰는 어댑터는 07이 짓는다

### 두 서버의 잠금과 `--backups`

- [ ] `serve`와 `widget-admin serve`가 백업 폴더를 `--backups`로 기본값 없이 받는다. 빠지면 argparse가 2로 끝낸다(명세 "서버 명령"의 "두 서버의 `--backups`도 기본값이 없다")
- [ ] 두 서버는 뜰 때 `.server.lock`을 01·02와 같은 잠금 규칙으로 쥐고, 떠 있는 내내 쥔다. 쥐지 못하면 표준 에러에 "같은 백업 폴더를 쓰는 서버가 떠 있거나 복원이 도는 중이다." 한 줄을 찍고 0이 아닌 코드로 끝난다(명세 "한 번에 하나")
- [ ] 두 서버는 뜰 때 `.backup.lock`을 기다리지 않고 걸어 보아, 쥐었을 때만 남은 `.partial`을 치운 뒤 바로 푼다. 쥐지 못해도 뜬다(명세 "만들다 만 것 치우기")
- [ ] 서버를 띄우는 자리마다 자기 백업 폴더(시험이면 그 시험의 임시 폴더)를 준다. 고칠 자리는 명세 "서버 명령"이 든 `tests/test_assistant_llm.py`, `web/packages/e2e-stack/src/serve.ts`, `web/packages/e2e-stack/src/widget-admin.ts`, `web/apps/admin/e2e/stack.ts`, `tests/test_main.py`와 `tests/widget_admin/`에서 서버를 띄우는 시험, `web/packages/e2e-standalone/e2e/deployment.e2e.ts`이고, 그 밖의 자리는 `serve`와 `widget-admin serve`를 grep해 찾는다
- [ ] 시험(명세 Testing Decisions 1의 "서버 잠금" 앞쪽): 같은 `--backups`로 서버를 별도 프로세스로 둘 띄우면 둘째가 0이 아닌 코드와 위 글 한 줄로 끝난다. 두 쪽 모두 둔다

### 판 내기

- [ ] `.github/workflows/release.yml`이 compose가 고정한 PostgreSQL 이미지에도 우리 이미지와 같은 Syft와 Grype를 돌려 그 보고를 곁에 두고, 고칠 수 있는 Critical의 문턱 실행(`--only-fixed --fail-on critical`)도 같게 돌린다. 걸리면 노트 맨 위의 경고에 그 이미지의 이름을 함께 싣고 판은 낸다(명세 "백업 도구와 이미지", ADR 0056 결정 "취약점 점검")
- [ ] `docs/constitution/tech.md`의 판 내기 점검 칸에서 "워크플로는 아직 고치지 않았다"를 지운다(명세 "ADR과 문서")

### "올릴 때 할 일" 원고

- [ ] `docs/release-notes/upgrade/` 아래 원고 하나를 쓴다. 담을 것은 다음과 같다(명세 "이미 낸 판에서 올릴 때", "서버 명령")
  - `compose.yaml`을 새 배포 파일 묶음의 것으로 바꾸고, 바꾸기 전에 배포 파일 묶음을 푼 폴더의 사본을 남긴다
  - 이미 낸 판(`v0.1.0-rc.1`~`rc.6`)에는 백업 명령이 없으므로, 올리기 전에 손으로 치는 백업 명령을 판의 무리마다 고르게 적는다(rc.1은 데이터베이스가 없고, rc.2~rc.4는 Agent OS 데이터베이스만, rc.5와 rc.6은 위젯 쪽까지 있다)
  - 그 판으로 되돌리는 차례를 적는다. 먼저 새 판의 백업 명령으로 두 쪽을 백업해 꺼내고, 서버를 멈추고, 옛 `compose.yaml`과 판 번호로 되돌리고, `docker compose down -v`, 데이터베이스 둘만 띄워 손 복원 넷, 띄운다. 옛 `compose.yaml`은 백업 볼륨 둘을 모르므로 `down -v`가 그 둘을 남긴다(명세 검토가 손으로 봤고 프로브로 잰 것은 아니다. 아래 다시 치기에서 함께 본다). 되살아난 예시 플러그인을 다시 지우라고 적는다
  - compose의 `command:`를 덧씌움 파일로 바꿔 쓰는 운영자는 `--backups /data/backups`를 더하지 않으면 서버가 뜨지 않는다
- [ ] 원고의 명령은 이 변경의 이미지와 배포 파일 묶음으로 다시 친다. 프로브 `released_versions`가 돌려 본 것은 rc.6뿐이고 나머지 판의 줄은 어림이다(명세 "이미 낸 판에서 올릴 때"). 프로브를 다시 돌리면 그 README와 일지 `docs/journal/2026-12-04-0450-ops-backup-upgrade-spec.md`의 "다음"의 "프로브를 다시 돌릴 때"를 읽고 값을 다시 읽는다
- [ ] PR 제목 접두에 느낌표를 붙이고 PR 서식의 "올릴 때 운영자가 손댈 것" 칸을 채운다

### 단독 배포 e2e의 이미지 시험

- [ ] `web/packages/e2e-standalone`에서 두 이미지 안의 `pg_dump`, `pg_restore`, `psql`의 `--version`이 돌고, 백업 볼륨의 소유가 10001이며, `/usr/share/agent-os/plugins/agents`의 목록에 예시 에이전트가 있는지 본다(명세 Testing Decisions 5의 이미지 시험 몫). 백업과 복원의 왕복은 14가 싣는다

### 검증

- [ ] `CLAUDE.md`의 검증 명령이 모두 초록이다
- [ ] 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`)를 로컬에서 친다. 배포 파일 묶음, 이미지 Dockerfile, 서버의 시작 인자, 단독 배포 e2e를 고쳤기 때문이다(Docker와 빈 80·443·3000·8443 포트가 든다)
- [ ] `src/agent_os/main.py`와 `src/agent_os/channel/`을 고치므로 `-m llm`과 로컬 모델 시험(`--yes` 없이 쳐 비용을 사용자에게 보인 뒤)을 친다. 서버를 띄우는 e2e의 자리(`web/packages/e2e-stack`, `web/apps/admin/e2e/stack.ts`)를 고치므로 그 자리를 쓰는 관리 화면, 위젯, 위젯 테스트 페이지의 e2e도 로컬에서 친다(명세 "LLM 시험의 계기")
