# 14: 단독 배포 e2e의 백업·복원 왕복

**What to build:** 실제 배포 파일 묶음과 이미지로 띄운 배치에서 계정 하나와 실행 하나를 만든 뒤, 두 쪽을 서버 명령으로 백업해 서버 밖으로 꺼낸다. 볼륨이 하나도 없는 새 배치에 데이터베이스만 띄우고, 꺼낸 백업을 넣고, 두 쪽을 복원한 뒤 띄우면, 같은 계정으로 로그인되고 실행 목록과 그 트레이스와 위젯 설정이 백업한 때와 같다. 기능 계획의 수락 조건 가운데 자동 시험의 몫이다(ADR 0068 결정 "수락").

두 쪽의 복원 명령(04, 05)이 선 뒤에 든다. 도구가 이미지 안에서 도는지와 백업 볼륨의 소유는 03의 이미지 시험이 이미 본다.

근거는 명세 `.scratch/ops-backup-upgrade/spec.md`의 Testing Decisions 5, "서버 명령", "배포 안내의 명령"(꺼내기와 넣기), "리눅스에서 다시 볼 것"의 위젯 글머리다. 결정은 ADR 0068 결정 "수락", "새 서버로 옮기기"다.

**Blocked by:** 04, 05

**Status:** done

### 왕복

- [x] `web/packages/e2e-standalone`에서 계정 하나와 echo 에이전트의 실행 하나와 위젯 설정을 만든 뒤, 두 쪽을 서버 명령으로 백업한다. 명령은 배포 안내에 실을 꼴 그대로 폴더 인자를 모두 준다(`docker compose run --rm --no-deps serve agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups`와 위젯 쪽의 같은 꼴)
- [x] 백업을 `docker compose cp serve:/data/backups/<이름>.tar <호스트 폴더>`(위젯 쪽은 `widget-admin:`)로 꺼낸다
- [x] 볼륨이 하나도 없는 새 배치(다른 프로젝트 이름)에 데이터베이스만 띄우고, 꺼낸 파일의 권한을 600으로 둔 채 넣기 명령(`docker compose run --rm --no-deps -T --entrypoint sh serve -c 'set -C; cat > /data/backups/<이름>.tar' < <파일>`, 위젯 쪽은 `widget-admin`과 그 백업 폴더)으로 넣는다. 넣은 파일이 uid 10001 소유인지 본다. 같은 파일을 같은 이름으로 한 번 더 넣으면 0이 아닌 코드로 끝나고, 먼저 넣은 파일의 sha256이 그대로인지 본다. 지우는 명령(`docker compose run --rm --no-deps -T --entrypoint rm serve /data/backups/<이름>.tar`, 위젯 쪽은 `widget-admin`과 그 백업 폴더)으로 그 파일을 지우면 같은 이름으로 다시 들어가고 sha256이 꺼낸 파일과 같다(명세 "배포 안내의 명령"의 넣기).
- [x] 두 쪽을 같은 폴더 인자와 `-T --yes`로 복원하고 띄운다. 같은 계정으로 로그인되고, 실행 목록과 그 트레이스와 위젯 설정이 같다
- [x] 위젯 관리 서버 이미지로 친 `docker compose run --rm --no-deps widget-admin widget-admin backup …`이 이 PC의 Docker Desktop에서 도는 것을 이 왕복이 본다(명세 "리눅스에서 다시 볼 것"의 위젯 글머리). 리눅스 셸에서 따라 치는 것은 15다
- [x] 넣기 명령이 이 배치에서 서지 않으면 배포 안내에 적을 꼴이 없어지므로, 멈추고 사람에게 묻는다(명세 "배포 안내의 명령"의 넣기). 넣기 명령은 이 PC의 Docker Desktop에서 섰고 멈출 일이 없었다. 다만 이 PC는 윈도라 호스트 파일의 권한 600이 실제로 걸리지 않는다. 시험은 `chmodSync(0o600)`을 치지만 윈도에서는 읽기 전용 표지만 바뀐다. 운영자 계정(uid 1000)의 600 파일이 표준 입력 꼴로 uid 10001 소유가 되는지는 15가 리눅스 셸에서 본다

### 왕복이 드러낸 결함

- 복원 명령의 도구 오류 글 임시 파일(`_pipe_restore`의 `tempfile.TemporaryFile()` 둘)이 기본 임시 폴더에 만들어져, 단독 배포의 두 서비스(루트가 읽기 전용이고 `deploy/standalone/compose.yaml`에서 serve는 tmpfs가 `/home/agentos`뿐, widget-admin은 tmpfs가 없다) 이미지에서는 복원이 `덤프를 읽지 못했다`로 실패했다. 단위 시험은 임시 폴더가 있는 호스트에서만 돌아 잡지 못했다. 이 티켓의 수락이 이 왕복이라 같은 변경에서 두 쪽의 임시 파일을 백업 폴더(`dir=self._directory`)로 옮겼고, 회귀 시험을 두 쪽에 먼저 썼다(`test_쓸_수_있는_기본_임시_폴더가_없어도_복원한다`). 티켓 16이 같은 `_pipe_restore`의 다른 틈을 고치므로 `with` 줄 근처에서 겹칠 수 있다.

### 검증

- [x] `CLAUDE.md`의 검증 명령이 모두 초록이다. 구현 뒤 `uv run python tools/run_checks.py`가 초록이었고, 셀프 리뷰 반영 뒤에는 ruff와 vitest를 쳤으며 나머지 다섯은 커밋의 pre-commit이 돈다
- [x] 단독 배포 e2e(`pnpm -C web/packages/e2e-standalone exec playwright test`)를 로컬에서 친다(Docker와 빈 80·443·3000·8443 포트가 든다). CI의 `e2e-standalone` 잡은 main으로 가는 PR에서만 시험하므로, 로컬에서 친 결과를 일지에 적는다. 결과는 일지에 적었다
