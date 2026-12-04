# ops-backup-upgrade file_lock 프로브

## 무엇을 왜 재나

ADR 0068의 결정 "한 번에 하나"는 백업을 한 번에 하나만 만들고 백업과 복원이 겹치지 않게 하라고 적고, 그 장치가 `serve` 프로세스 안이 아니라 백업 볼륨에서 보여야 하며 죽은 프로세스가 남긴 표지를 산 것과 가를 수 있어야 한다고 적는다. 명세가 고르려는 장치는 늘 도는 `serve` 컨테이너와 `docker compose run`으로 잠깐 띄운 명령 컨테이너가 함께 붙이는 이름 있는 볼륨 안의 파일 하나에 커널 파일 잠금 `fcntl.flock`을 거는 것이다. 그 장치가 기대는 동작 다섯을 Docker로 본다. 여기서는 결정하지 않고 본 것만 적는다.

- L1. 같은 볼륨을 붙인 컨테이너 A가 `LOCK_EX`를 쥐었을 때 컨테이너 B의 `LOCK_EX|LOCK_NB`와 `LOCK_SH|LOCK_NB`.
- L2. A 안에서 잠금을 쥔 프로세스만 `kill -9`로 죽였을 때(컨테이너는 산다) 미리 기다리던 B가 언제 얻는지.
- L3. A를 `docker kill`로 컨테이너째 죽였을 때 미리 기다리던 B가 언제 얻는지.
- L4. A가 `LOCK_SH`(서버가 떠 있는 동안 쥐는 공유 잠금으로 쓰려 한다)를 쥐었을 때 B의 `LOCK_SH|LOCK_NB`와 `LOCK_EX|LOCK_NB`.
- L5. 대조군. A가 볼륨 1의 `backup.lock`을 쥔 동안 볼륨 2의 같은 이름 파일과, 같은 때 볼륨 1의 파일.
- 덤(W1~W3). 윈도 호스트에서 `msvcrt.locking`으로 두 파이썬 프로세스가 같은 일을 했을 때. 시험이 윈도에서 돌기 때문이다. `fcntl`은 윈도에 없다.

컨테이너는 모두 serve와 같은 조건이다. 이미지는 `deploy/images/serve.Dockerfile`의 `PYTHON_IMAGE` digest 그대로의 파이썬 이미지, 사용자 10001, 읽기 전용 루트, 권한 모두 빼기, `no-new-privileges`, 쓰는 곳은 `/data/backups`에 붙인 볼륨뿐이다. 실제 serve 이미지가 아니라 그 바탕 이미지라서, 볼륨의 `/data/backups`는 준비 단계에서 root 컨테이너가 10001에게 넘긴다(실제 이미지가 폴더를 10001 소유로 만들어 두면 새 볼륨이 그 소유를 받는다는 것은 `../pg_tools_and_major/`의 D가 본 것이다).

파일은 넷이다. 넷째 `child_lock.py`는 아래 "자식이 살아 있을 때"가 설명한다.

- `probe.sh`: Docker 쪽(L1~L5). 갈래마다 재려는 상황이 실제로 났다는 표지를 보고 `[측정]`이나 `[측정 아님]`을 찍는다. 표지는 A가 잠금을 쥐었다는 줄(`held=yes`와 그 회차의 표지), B가 A와 같은 파일(inode)과 A가 볼륨에 쓴 표지를 봤다는 줄, 두 쪽이 uid 10001·읽기 전용 루트(`/`에 쓰면 `EROFS`)·빈 권한 집합(`CapEff`·`CapBnd` 0)·`NoNewPrivs: 1`로 돌았다는 줄이다. L2·L3은 죽이기 전에 기다리는 B의 첫 시도가 막혔다는 줄과, 죽인 것이 실제로 죽었다는 표지(L2는 A의 셸이 찍은 `holder_exit=137`과 A 컨테이너가 `running`, L3은 A의 상태 `exited exit=137`)를 더 본다. L5는 볼륨 2의 B가 A의 표지를 보지 않았고 볼륨 1의 B는 봤다는 것을 본다. 결과(얻었다, 막혔다와 errno, 밀리초)는 본 대로 찍을 뿐 기대와 맞추지 않는다. `[측정 아님]`이 하나라도 있거나 끝에 이 프로브의 자원이 남으면 종료 코드 1, 이미지가 없거나 도구 볼륨을 채우지 못하면 2다.
- `lockctl.py`: 컨테이너 안에서 잠금을 거는 손잡이(`hold`, `try`, `wait`). `probe.sh`가 도구 볼륨에 넣고 읽기 전용으로 붙인다. 셈은 하지 않는다.
- `win_msvcrt.py`: 윈도 쪽(W1~W3). 셈은 `tools/probe_kit.py`의 `Rounds`다. 표지는 A가 `held=yes`와 그 회차의 표지를 찍었고 그때 살아 있었다는 것(W1·W2), 끄기 전의 시도가 막혔고 `taskkill`이 0으로 끝났으며 그 pid의 프로세스가 0개가 됐다는 것(W3)이다.

프로세스를 끄는 자리는 셋이고 모두 `.claude/rules/probes.md`의 끄기 항목을 따른다. L2는 A 컨테이너 안에서 `/proc/<pid>/cmdline`에 그 회차의 표지(임의의 16진 문자열)가 있을 때만 `kill -9`를 친다. L3은 `docker inspect`의 `Args`에 그 회차의 표지가 있을 때만 그 이름의 컨테이너에 `docker kill`을 친다. W3은 PowerShell의 `Get-CimInstance Win32_Process`로 그 pid의 명령줄을 읽어 표지가 있을 때만 `taskkill /F /PID`를 친다. 정리는 이 프로브가 쓰는 이름의 컨테이너를 `docker rm -f`로, 윈도의 자식은 `Popen.kill`(pid가 아니라 프로세스 핸들)로 끈다.

## 다시 돌리는 법

저장소 루트에서 친다.

```bash
bash .scratch/ops-backup-upgrade/probes/file_lock/probe.sh
uv run python .scratch/ops-backup-upgrade/probes/file_lock/win_msvcrt.py
```

- `probe.sh`: 도는 Docker 데몬과 bash(Git Bash나 리눅스), GNU `date`(L3에서 `-d`로 RFC 3339 시각을 읽는다). 이미지는 `serve.Dockerfile`의 `ARG PYTHON_IMAGE=` 값을 읽고(다른 이미지는 환경 변수 `OBU_PY_IMAGE`), 없으면 받지 않고 종료 코드 2로 멈춘다(모든 `docker run`에 `--pull never`). 이 PC에는 없어서 2026-12-04에 아래 명령으로 받았다. 호스트 포트를 발행하지 않는다. 만드는 컨테이너와 볼륨의 이름은 모두 `obu-probe-lk-`로 시작하고, 시작할 때와 끝날 때 그 이름들만 지운다. 한 번에 하나만 돌린다. 한 바퀴 130초 안팎이다(아래 실행 기록).
- `win_msvcrt.py`: 윈도에서만 돈다. `tempfile.mkdtemp`로 만든 폴더에 잠금 파일을 두고 끝에 지운다. 몇 초 걸린다.

```bash
docker pull python@sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b
```

## 판

스크립트의 "판 기록" 단계와 `win_msvcrt.py`의 첫 줄이 찍었다. 2026-12-04, 같은 PC(Windows 10 Home 10.0.19045).

| 무엇 | 값 |
|---|---|
| Docker 서버 | 29.9.2, linux/amd64(Docker Desktop) |
| 컨테이너의 커널 | Linux 6.18.58.1-microsoft-standard-WSL2(Docker Desktop의 WSL2 가상 머신) |
| 파이썬 이미지 | `python@sha256:5e2bdb1b0d542d5039cffb8181c65930093949194a65c365dfb1b0fe13a4fa5b`(`serve.Dockerfile`의 `PYTHON_IMAGE`와 같다). 이미지 ID `sha256:78976a69c067520ef8be34cde307ef9f6fea6dcefa50edb57039773d241ca0db`. 안의 파이썬 3.12.16 |
| 윈도 쪽 파이썬 | 3.12.10, 저장소의 `.venv\Scripts\python.exe`(`uv run python`) |

## 결과

근거 칸의 "스크립트"는 `probes/file_lock/probe.sh`, "윈도 스크립트"는 `probes/file_lock/win_msvcrt.py`다. 값은 아래 실행 기록에서 지금 판이 돈 바퀴(Docker 둘, 윈도 둘)가 모두 같았고(밀리초와 시도 수, pid, 표지 말고), 표에는 첫째 바퀴의 값을 옮겼다.

### 먼저 볼 것

- 같은 이름 있는 볼륨의 같은 파일에 건 `flock`은 컨테이너를 넘어 서로 막는다. 막힌 쪽은 `BlockingIOError`, errno 11(`EAGAIN`)이다(L1, L4).
- 잠금을 쥔 프로세스가 `kill -9`로 죽거나 컨테이너째 `docker kill`로 죽으면, 기다리던 쪽이 몇 밀리초 안에 얻었다. 잠금 파일은 같은 inode로 남았다(L2, L3). 그래서 "파일이 있다"는 것은 잠금이 잡혀 있다는 표지가 아니다. 잠금이 잡혔는지는 `LOCK_NB`로 걸어 봐야 안다.
- `LOCK_SH`끼리는 함께 쥐고, A가 `LOCK_SH`를 쥐고 있는 동안 `LOCK_EX|LOCK_NB`는 막힌다(L4). 거꾸로 A가 `LOCK_EX`를 쥐고 있는 동안 `LOCK_SH|LOCK_NB`도 막힌다(L1).
- 윈도의 `msvcrt.locking`도 두 프로세스 사이에 막고(errno 13), 쥔 프로세스를 `taskkill /F`로 끝내면 곧 풀렸다(W1~W3).

### Docker(L1~L5)

| 갈래 | 상황 | 결과 | 근거 |
|---|---|---|---|
| L1-ex | A가 볼륨 1의 `/data/backups/backup.lock`에 `LOCK_EX`를 쥔 동안, B가 같은 파일(같은 inode, A가 쓴 표지를 읽었다)에 `LOCK_EX\|LOCK_NB` | 막혔다. `BlockingIOError` errno 11 `EAGAIN` | 스크립트(L1) |
| L1-sh | 같은 때 B가 `LOCK_SH\|LOCK_NB` | 막혔다. errno 11 `EAGAIN` | 스크립트(L1) |
| L2 | L1의 A 안에서 잠금을 쥔 파이썬(pid 7, 부모는 컨테이너의 셸)만 `kill -9`. 기다리던 B는 그 전에 첫 시도가 errno 11로 막혔다 | 파이썬은 137로 끝났고 A 컨테이너는 `running`이었다. B는 `kill`을 친 시각부터 5밀리초 뒤에 얻었다(둘째 바퀴 3밀리초). 잠금 파일은 남았고 inode가 A의 것과 같았다. 그 뒤 새 B의 `LOCK_EX\|LOCK_NB`도 얻었다 | 스크립트(L2) |
| L3 | 새 A가 같은 파일(남아 있던 것, 같은 inode)에 `LOCK_EX`를 쥐었고 기다리던 B의 첫 시도가 막힌 뒤, A를 `docker kill` | A는 `exited`, 끝 코드 137. B는 A의 `FinishedAt`부터 3밀리초 뒤에 얻었다(둘째 바퀴 0밀리초, 곧 1밀리초 안). 잠금 파일은 같은 inode로 남았다 | 스크립트(L3) |
| L4-sh | A가 `LOCK_SH`를 쥔 동안 B의 `LOCK_SH\|LOCK_NB` | 얻었다 | 스크립트(L4) |
| L4-ex | 같은 때 B의 `LOCK_EX\|LOCK_NB` | 막혔다. errno 11 `EAGAIN` | 스크립트(L4) |
| L5 | A가 볼륨 1의 파일에 `LOCK_EX`를 쥔 동안, 볼륨 2의 같은 이름 파일(미리 만들어 둔 것, 다른 inode, A의 표지가 없다)에 B의 `LOCK_EX\|LOCK_NB`와 곧이어 볼륨 1의 파일에 B의 `LOCK_EX\|LOCK_NB` | 볼륨 2는 얻었다. 볼륨 1은 막혔다(errno 11) | 스크립트(L5) |

L2와 L3의 밀리초는 같은 커널의 벽시계로 잰 두 시각의 차이다. L2는 A 안의 셸이 `kill` 직전에 찍은 `date +%s%N`과 B가 얻은 때의 `time.time_ns()`, L3은 Docker 데몬이 적은 A의 `FinishedAt`과 B가 얻은 때다(데몬이 같은 WSL2 가상 머신에서 돌아 같은 시계라고 본다. 어림). B는 5밀리초마다 다시 걸었으므로 그만큼의 오차가 있고, 스크립트는 밀리초 아래를 버린다. `FinishedAt`이 컨테이너의 프로세스가 실제로 끝난 순간보다 늦게 적힐 수 있는지는 가르지 않았다(둘째 바퀴의 0밀리초는 그럴 수 있다는 쪽과 맞지만 가르는 갈래가 없다). 그래서 L3의 밀리초는 "몇 밀리초 안"이라는 데까지만 읽는다.

### 윈도(W1~W3)

| 갈래 | 상황 | 결과 | 근거 |
|---|---|---|---|
| W1 | 자식 프로세스 A가 임시 폴더 1의 `backup.lock` 첫 바이트를 `LK_NBLCK`로 쥔 동안, 이 프로세스가 같은 바이트에 `LK_NBLCK` | 막혔다. `OSError` errno 13, `winerror` 없음 | 윈도 스크립트(W1) |
| W2 | 같은 때 임시 폴더 2의 같은 이름 파일과, 곧이어 폴더 1의 파일 | 폴더 2는 얻었다. 폴더 1은 막혔다(errno 13) | 윈도 스크립트(W2) |
| W3 | 끄기 직전 시도가 막힌 것을 본 뒤 A를 `taskkill /F /PID`로 끝냈다 | `taskkill` 종료 코드 0, 그 pid의 프로세스 0개. 첫 시도에 얻었다(`taskkill`이 돌아온 뒤 0밀리초). 잠금 파일은 남았다 | 윈도 스크립트(W3) |

`uv run python`의 `sys.executable`은 가상 환경의 `python.exe`이고, 그것으로 띄운 자식의 `Popen.pid`와 자식이 찍은 `os.getpid()`가 두 바퀴 모두 달랐다(예 61320과 52996). 잠금을 쥔 것은 뒤의 것이라 그 pid를 껐다. 앞의 것(가상 환경의 실행 파일)은 그 뒤 끝 코드 1로 끝났다.

### 자식이 살아 있을 때(`child_lock.py`)

`child_lock.py`는 컨테이너 하나(serve 이미지 `njh6803/agent-os-runtime:0.1.0-rc.6`의 파이썬, uid 10001, 읽기 전용 루트, 권한 모두 빼기, 네트워크 없음) 안에서 잠금을 쥔 파이썬을 `Popen.kill`(SIGKILL)로 죽이고 그 자식이 살아 있을 때 다른 프로세스가 잠금을 얻는지를 쟀다. 잠금 파일은 컨테이너의 `/tmp`(tmpfs)에 둬 이름 있는 볼륨은 쓰지 않았다(그 차이는 재지 않았다, 어림). 값은 스크립트가 찍은 줄이다.

| 갈래 | 상황 | 결과 |
|---|---|---|
| pass(두 회차) | 보유자가 핸들을 자식에게 넘겨(`pass_fds`) 띄웠다. 죽이기 전 시도는 errno 11로 막혔고 자식은 살아 있었다(명령줄의 이 회차 표지로 봤다) | 보유자는 끝 코드 -9로 끝났고, 자식이 살아 있는 동안 다른 시도가 errno 11로 막혔다. 자식을 `SIGKILL`로 죽이자 5ms 안에 얻었다(두 회차 모두) |
| nopass(두 회차, 대조군) | 같은 보유자가 핸들을 넘기지 않고 띄웠다(`subprocess`의 기본값) | 보유자가 죽자 자식이 살아 있는데도 바로 얻었다 |

- 측정 6, 측정 아님 0, 종료 코드 0(`bash`로 `docker run --rm -i --init ... --entrypoint python njh6803/agent-os-runtime:0.1.0-rc.6 -I - < child_lock.py`, 이 PC에서 한 번 돌렸다).
- 갈래: "자식이 쥐어서 막혔다"와 "아직 보유자가 살아 있어서 막혔다"를 보유자의 끝 코드(-9)가 가르고, "잠금이 늘 안 풀린다"와 "자식이 끝나서 풀렸다"를 pass 회차의 둘째 줄(자식을 죽인 뒤 5ms)과 nopass 대조군이 가른다.
- 고친 판 없음. 첫 판이 곧 지금 판이다.

## 해석의 갈래와 양성 대조

- "B가 막힌 것은 컨테이너를 넘은 잠금 때문이다"와 "이 환경에서는 `LOCK_NB`가 늘 실패한다"를 L4-sh와 L5가 가른다. 같은 때 같은 조건의 B가 얻은 회차가 있다. 막힌 까닭이 권한이나 파일이 없어서가 아니라 잠금 충돌이라는 것은 예외의 종류(`BlockingIOError`)와 errno 11로 가른다. 권한 오류면 `PermissionError`(errno 13)가 났을 것이다.
- "B가 A와 같은 파일을 봤다"는 inode와 A가 볼륨에 쓴 표지(`holder-token`)로 본다. L5의 볼륨 2 쪽은 표지가 없고(`errno 2`) inode가 달라, 다른 볼륨이면 같은 이름이어도 다른 파일이라는 양성 대조다.
- "죽인 뒤 얻은 것은 죽어서 풀렸기 때문이다"와 "애초에 잠금이 잡혀 있지 않았다"를 기다리는 B의 첫 시도(죽이기 전, errno 11로 막혔다)가 가른다. "파일이 지워지고 새로 만들어져서 얻었다"는 해석은 죽인 뒤 B가 연 파일이 `existed_before=True`이고 inode가 A의 것과 같은 것으로 버린다.
- L2는 "프로세스가 죽으면 풀린다"와 "컨테이너가 끝나야 풀린다"를 가르려고 컨테이너를 살려 두었다. 컨테이너가 `running`인 채 풀렸다.
- 윈도 쪽도 같다. W2의 폴더 2가 얻은 것이 "`LK_NBLCK`가 늘 실패한다"를 버리고, W3의 끄기 전 시도가 "애초에 잡혀 있지 않았다"를 버린다. W1의 errno 13은 `PermissionError`와 번호가 같지만, 파일은 열린 뒤 `msvcrt.locking` 호출에서 난 것이고 같은 파일이 A가 끝난 뒤 얻어졌으므로 잠금 충돌로 읽는다.

## 재지 않은 것과 어림

- 실제 serve 이미지와 `docker compose run`으로 띄운 명령 컨테이너가 아니라, 같은 바탕 이미지에 같은 조건을 건 `docker run` 컨테이너 둘이다. compose가 붙이는 볼륨도 이름 있는 볼륨이라 같다고 보지만 어림이다.
- 모두 윈도의 Docker Desktop(WSL2 가상 머신의 커널 하나) 위다. 리눅스 서버의 Docker Engine에서도 컨테이너들이 호스트 커널 하나를 나눠 쓰므로 같다고 보지만 재지 않았다. 볼륨이 NFS 같은 네트워크 파일 시스템이거나 다른 볼륨 드라이버이면 `flock`의 뜻이 다를 수 있다(어림).
- 잠금을 쥔 프로세스가 자식 프로세스를 띄운 경우는 `probe.sh`가 보지 않았다. 아래 "자식이 살아 있을 때(`child_lock.py`)"가 같은 PR의 CodeRabbit 지적(2026-12-04)을 받아 따로 쟀다. 그 프로브가 재지 않은 것은 윈도의 `msvcrt.locking`(자식에게 이어지는지)과 `docker exec`로 띄운 도구(다른 프로세스 트리라 닿지 않는다)다.
- 같은 프로세스 안에서 두 번 연 파일, `fork` 뒤의 잠금, `fcntl.lockf`(POSIX 레코드 잠금)는 보지 않았다.
- 잠금을 쥔 프로세스가 끝없이 멈춘(죽지 않은) 경우는 보지 않았다. 그때는 잠금이 풀리지 않을 것이다(어림).
- `LOCK_SH`를 쥔 프로세스가 여럿일 때, `LOCK_EX`를 기다리는 쪽이 있는 동안 새 `LOCK_SH`가 들어오는지(기다리는 쪽이 굶는지)는 보지 않았다.
- 윈도 쪽은 바이트 하나에 건 `msvcrt.locking`이고 강제 잠금(다른 프로세스가 그 바이트를 읽고 쓰는 것도 막는다)이다. 잠금 파일에 내용을 읽고 쓰는 설계라면 따로 봐야 한다. 공유 잠금은 `msvcrt`에 없어 L4에 해당하는 갈래가 없다. 강제로 끝내기는 `taskkill /F`(TerminateProcess) 하나다.

## 실행 기록

모두 2026-12-04, 같은 PC.

| 실행 | 결과 | 비고 |
|---|---|---|
| `probe.sh` 첫째 | 측정 7, 측정 아님 0, 종료 코드 0, 130초. 남은 컨테이너와 볼륨 0 | 첫 판. 지금의 `probe.sh`다 |
| `probe.sh` 둘째 | 측정 7, 측정 아님 0, 종료 코드 0, 144초. 남은 컨테이너와 볼륨 0 | 같은 판. 첫째의 출력과 `diff`로 견주어(손으로 봤다. 여섯 자리 넘는 수와 16진 표지를 지우고) 다른 줄은 표지, 시도 수, L2·L3의 밀리초, `FinishedAt`, 걸린 초뿐이었다 |
| `win_msvcrt.py` 첫째 | 측정 3, 측정 아님 0, 종료 코드 0 | 첫 판. 측정과 결과는 뒤와 같았지만, 끝의 "pid가 사라졌다" 확인에서 PowerShell 출력을 UTF-8로 읽다 읽는 스레드에 `UnicodeDecodeError`가 났다. 그래서 출력을 바이트로 받아 바꿀 수 없는 글자를 바꿔 읽게 하고, 사라졌는지는 명령줄이 빈 값인지가 아니라 그 pid의 프로세스 수가 `0`인지로 보게 고쳤다(조회가 실패한 빈 값과 가르려고). 측정으로 세는 기준에서 그 확인이 더 엄격해졌다 |
| `win_msvcrt.py` 둘째, 셋째 | 둘 다 측정 3, 측정 아님 0, 종료 코드 0 | 고친 판. 지금의 `win_msvcrt.py`다. 결과 줄은 pid와 표지 말고 둘이 같았다 |

PR 685의 CodeRabbit 첫 회차(2026-12-04)가 `probe.sh`의 L1·L4·L5에 "B의 시도 때에도 A가 잠금을 쥐고 있었는지(같은 표지를 가진 보유자의 생존)를 시도 전후에 확인하라"고 짚었다(`hold`가 600초 뒤 끝나는데 한 바퀴는 130~144초라 두 실행에서는 닿지 않았다. 어림). 이 지적은 고치지 않았고 다시 돌릴 때 고친다.
