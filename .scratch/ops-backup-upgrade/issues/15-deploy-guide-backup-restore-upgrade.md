# 15: 배포 안내의 백업·복원·판 올림 절과 WSL 확인

**What to build:** 운영자가 배포 안내(`deploy/standalone/README.md`)를 열면 새 절들이 있고, 그대로 붙여 넣을 수 있는 명령으로 다음을 따라 한다. 두 쪽을 백업하고 서버 밖으로 꺼내기, 복원하기, 판 올리기, 판 되돌리기, 새 서버로 옮기기, 새 판의 예시 플러그인 받기, 위젯 쪽 정기 백업을 서버의 cron에 걸기다. 에이전트 세션이 이 PC의 WSL Ubuntu에서 그 안내를 처음부터 리눅스 셸로 따라 쳐 보고 프로브로 남긴다(ADR 0068 결정 "수락"의 둘째 몫).

명령이 모두 선 뒤에 든다. 왕복 e2e(14)가 이 PC에서 명령의 꼴을 이미 본 뒤에 리눅스에서 다시 보고, 예시 플러그인 받기는 릴리스 노트의 '바뀐 예시 플러그인' 절(12)을 가리킨다.

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 "배포 안내의 명령", "복원한 서버의 로그인", "이미 낸 판에서 올릴 때", "PostgreSQL 이미지와 부 판", "리눅스에서 다시 볼 것", "티켓을 나눌 때 함께 둘 것"의 배포 안내 글머리다. 결정은 ADR 0068 결정 "판 올림", "판 되돌리기", "새 서버로 옮기기", "예시 플러그인", "수락"과 Consequences "구현 티켓이 함께 고칠 자리"의 배포 안내 글머리다.

**Blocked by:** 12, 14

**Status:** done

### 배포 안내의 절

- [x] 백업: 두 쪽의 서버 명령(폴더 인자를 모두 적은 꼴)과 꺼내기 명령(`docker compose cp`). 백업에는 비밀번호 해시와 로그인 서명 키가 들므로 비밀로 다루라고 적는다
- [x] 복원: 서버를 멈추고 데이터베이스만 띄운 채 `run --no-deps`로 친다. 복원이 성공으로 끝나기 전에는 서버를 띄우지 않는다. 실패하면 같은 백업으로 다시 친다. 복원한 서버에서는 백업한 때의 로그인이 기한 안이면 다시 통하므로, 옛 서명 키로 만든 로그인 쿠키를 끊으려면 `agent-os operator rotate-key`를 친다(갱신으로 이어지는 로그인은 끊지 않는다)(명세 "복원한 서버의 로그인")
- [x] 넣기: 표준 입력 꼴(`docker compose run --rm --no-deps -T --entrypoint sh serve -c 'set -C; cat > /data/backups/<이름>.tar' < <파일>`)이다. `set -C`는 같은 이름의 백업이 이미 있으면 그 파일을 비우지 않고 넣기를 실패로 끝낸다. 안내는 `cannot create …: File exists`가 같은 이름의 백업이 이미 있다는 뜻이라고 적는다(명세 "배포 안내의 명령"의 넣기). 전송이 끊겨 반쯤 남은 파일이 이름을 차지하면 같은 명령이 같은 오류로 막히므로, 그 파일을 지우는 명령(`docker compose run --rm --no-deps -T --entrypoint rm serve /data/backups/<이름>.tar`, 위젯 쪽은 `widget-admin`)을 함께 적고 지운 뒤 다시 넣으라고 한다. `chmod 644`는 적지 않는다. 호스트의 폴더에 백업을 두는 길은 적지 않는다
- [x] 판 올림과 판 되돌리기의 차례(ADR 0068 결정 "판 올림", "판 되돌리기"), 배포 파일 묶음을 푼 폴더의 사본을 남기는 것, 이미 낸 판에서 올릴 때는 그 판의 "올릴 때 할 일" 원고(03)를 보라는 것. 부 판만 바뀌는 PostgreSQL digest의 올림에는 따로 할 일을 적지 않는다
- [x] 새 서버로 옮기기의 차례(ADR 0068 결정 "새 서버로 옮기기")
- [x] 예시 플러그인: 목록 보기(`docker compose run --rm --no-deps -T --entrypoint ls serve /usr/share/agent-os/plugins/agents`, `mcp`·`skills`·`models`도 같다)와 받기(`docker compose run --rm --no-deps -T --entrypoint cp serve -r /usr/share/agent-os/plugins/agents/<이름> /app/plugins/agents/`). 그 이름이 플러그인 폴더에 이미 있으면 먼저 옮겨 두라고 적는다. 릴리스 노트의 '바뀐 예시 플러그인' 절을 가리킨다
- [x] 위젯 쪽 정기 백업의 cron 줄: 배포 폴더로 옮겨 가 `docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups --keep <N>`을 치는 한 줄. 아래 WSL 확인에서 리눅스의 cron으로 돌려 본 뒤에 적는다
- [x] 이 절들로 거짓이 되는 지금의 문장을 고친다. 8절의 "데이터베이스를 백업하고 복원하는 절차는 이 안내가 아직 다루지 않습니다."와 "필요한 파일을 직접 복사하십시오."(새 판의 예시 플러그인 받기 명령으로 바꾼다), 11절의 "판을 올리는 절차 전체는 이 안내가 다루지 않습니다."와 "그 절차는 아직 이 안내에 없습니다."다. 그 밖의 문장은 `deploy/standalone/README.md`를 "다루지 않"·"아직"·"백업"으로 grep해 다시 본다. 배포 안내의 시험(`tests/tools/test_deploy_guide.py`)이 초록이다

### WSL 확인(명세 "리눅스에서 다시 볼 것")

- [x] 배포 안내의 명령을 리눅스 셸에서 처음부터 따라 친다(백업, 꺼내기, 새 배치에 넣기, 복원, 옛 판에서 올리기, 되돌리기). 한계: 올리기는 같은 이미지에 `0.1.0-rc.1`과 `0.1.0-rc.2` 두 태그를 붙여 친 것이고, 이미 낸 판(rc.1~rc.6)에서 올리는 손 백업의 길은 이 확인이 보지 않았다. 그 길은 `upgrade_note` 프로브(윈도, 티켓 03의 원고)가 쳤고 안내는 그 노트를 가리킨다(`probes/deploy_guide_wsl/README.md`의 "이 확인이 보지 못하는 것")
- [x] 운영자 계정(uid 1000 등) 소유의 권한 600 파일을 표준 입력 꼴로 compose의 `run`에 넘겼을 때, 백업 볼륨에 uid 10001 소유로 써지고 복원 명령이 그것을 읽는지 본다. 이 꼴이 서지 않으면 배포 안내를 쓰지 않고 멈춰 사람에게 묻는다
- [x] 복원 명령을 `-T` 없이 터미널에서 칠 때 묻는 글이 보이고 `y`가 들어가는지, `-T --yes`로 스크립트에서 칠 때 묻지 않는지 본다(Agent OS 쪽만 pty로 `y`를 넣어 봤다. 위젯 쪽의 `y` 질문은 보지 않았다. 프로브 README "이 확인이 보지 못하는 것")
- [x] 위젯 관리 서버 이미지로 친 `docker compose run --rm --no-deps widget-admin widget-admin backup …`을 리눅스 셸에서 따라 친다
- [x] 위젯 쪽 정기 백업의 cron 줄이 cron에서 도는지 본다. cron은 셸의 환경 변수와 작업 폴더를 물려주지 않는다
- [x] 이 확인을 `.scratch/ops-backup-upgrade/probes/` 아래 프로브로 커밋하고 그 `README.md` 표에 한 줄을 더한다(`docs/agents/issue-tracker.md`의 "프로브와 근거", `.claude/rules/probes.md`). 이 PC의 WSL `docker`는 Docker Desktop 데몬과 같으므로, 이 확인이 보는 것은 셸과 호스트 파일 권한이 리눅스인 것이고 볼륨 드라이버와 데몬은 같다고 README에 적는다
- [x] 이 확인에서 다른 프로브(`standalone_bundle`, `released_versions`, `file_lock`, `pg_minor_digest`, `restore_tools`, `cron_library`)를 다시 돌리면, 일지 `docs/journal/2026-12-04-0450-ops-backup-upgrade-spec.md`의 "다음"의 "프로브를 다시 돌릴 때"가 든 판(다시 돌리지 않은 판, 남긴 지적)을 읽고 값을 다시 읽는다

### 검증

- [x] `CLAUDE.md`의 검증 명령이 모두 초록이다
- [x] 배포 안내에 적은 명령은 모두 실제로 돌려 본 꼴이다(`CLAUDE.md` 원칙의 "실제로 돌려 본 뒤에 준다". 예외 하나: 예시 플러그인 절의 `docker compose run … --entrypoint cat serve …` 줄은 같은 이미지를 `docker run --entrypoint cat`으로 열어 본 것이고 그 줄 자체를 compose로 치지는 않았다)
