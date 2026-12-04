# ops-backup-upgrade standalone_bundle 프로브

## 무엇을 왜 재나

ADR 0068은 배포 안내에 적을 명령을 "실제 배포 파일 묶음으로 돌려 본 뒤에 적는다"고 명세에 넘겼다(결정 "복원"의 둘째 항목, "새 서버로 옮기기", "예시 플러그인"). 백업 명령은 아직 없으므로, 그 명령과 무관하게 지금 잴 수 있는 compose의 동작과 운반을 지금 저장소의 배포 파일 묶음으로 본다. 여기서는 결정하지 않고 본 것만 적는다.

- A. serve 이미지의 진입점. `docker compose run --rm --no-deps serve <하위 명령>`이 도는지. 판 기록 표 `alembic_version`의 번호를 모르는 번호로 바꿔 "데이터베이스가 이 판보다 새로운" 상태를 흉내 냈을 때 `up -d serve`가 뜨지 않고 `run --no-deps`는 도는지. run 컨테이너의 볼륨과 환경 변수가 serve 컨테이너와 같은지. `postgres`만 뜬 채 `run --no-deps`가 데이터베이스에 닿는지.
- B. 덧씌움 compose 파일로 serve에 새 이름 있는 볼륨을 `/data/backups`로 붙이고, 이미지에 그 폴더를 10001 소유로 만들어 둔 파생 이미지로 띄웠을 때 처음 붙은 볼륨의 소유.
- C. 운반. 도는 serve와 멈춘 serve에서 `docker compose cp`로 꺼내기와 넣기, 넣은 파일의 소유와 권한, uid 10001이 그 파일을 읽고 지울 수 있는지, 대안 둘(`docker cp <컨테이너>`, `run --no-deps -v <호스트 폴더>`), 그리고 새 서버처럼 `postgres`만 띄워 serve 컨테이너가 아직 없는 프로젝트에서 넣는 길.
- D. 예시 플러그인 받기. 파생 이미지가 예시 플러그인을 마운트에 가려지지 않는 둘째 자리(`/usr/share/agent-os/plugins`)에도 둘 때, `run --no-deps --entrypoint ls`로 목록을 보고 `--entrypoint cp`로 하나를 `/app/plugins`에 복사한 파일의 소유와, 도는 serve의 `GET /plugins`가 그것을 내는지.

파일은 셋이다. `probe.sh`가 재고, `serve_client.py`는 serve 컨테이너 안에서 관리 API에 로그인해 목록을 읽는 도우미다(`released_versions/probe.sh`도 쓴다). 단계마다 재려는 상황이 실제로 났다는 표지(출력에 판 번호가 찍혔다, migrate 로그에 바꾼 번호가 찍혔다, 데이터베이스에서만 얻는 값이 나왔다, 지운 뒤의 목록에 그 플러그인이 없었다 등)를 보고 `[측정]`이나 `[측정 아님]`을 찍는다. 결과(종료 코드, 오류 줄, 소유)는 본 대로 찍는다. 그래서 `compose cp`가 실패로 끝난 회차도 측정이다. `[측정 아님]`이 하나라도 있거나 끝에 `obu-probe-bn-` 자원(컨테이너, 볼륨, 네트워크, 이미지)이 남으면 종료 코드가 1이다.

서비스는 serve와 그 의존(`postgres`, `migrate`)만 띄운다. 프록시와 관리 화면, 위젯 쪽은 띄우지 않으므로 호스트 포트를 발행하지 않는다. compose 프로젝트 이름은 `-p obu-probe-bn-cur`(A, B, C1~C4, D)와 `-p obu-probe-bn-new`(C5, 새 서버 흉내)다. 묶음의 `name: agent-os`를 그대로 쓰면 이 PC에 있을 수 있는 사용자의 볼륨과 겹치기 때문이다.

## 다시 돌리는 법

저장소 루트에서 친다. 한 바퀴에 326초가 걸렸다(스크립트가 끝에 찍는 걸린 시간, 셋째 실행).

```bash
bash .scratch/ops-backup-upgrade/probes/standalone_bundle/probe.sh
```

필요한 것은 Docker 데몬과 Compose, `uv`, `openssl`(Git Bash에 든 것), 이 PC에 이미 있는 이미지 둘이다. serve 이미지 `agent-os-e2e/agent-os-runtime:0.1.0-rc.1`(e2e 스택이 저장소에서 지은 것. 다른 이미지로 재려면 `OBU_NAMESPACE`와 `OBU_VERSION`)과 묶음이 digest로 고정한 `postgres:18`이다. 이미지를 받지 않는다(파생 이미지 짓기도 `--pull=false`). 스크립트는 묶음을 `tools/release.py bundle --number 0.1.0-rc.1 --namespace agent-os-e2e`로 짓고 `mktemp -d`의 임시 폴더에 풀어, 운영자가 채우는 자리(`.env`의 비밀번호 둘, `site/sites.toml`의 공개 키)를 시험 값으로 채운다. 시작할 때와 끝날 때 이 스크립트의 두 compose 프로젝트와 파생 이미지 `obu-probe-bn-serve:local`만 지운다. 같은 폴더의 다른 프로브와 이름이 겹치지 않는다(`obu-probe-bn-`). 다만 `backup_roundtrip`은 끝에 `obu-probe-`로 시작하는 자원을 모두 남은 것으로 세므로, 둘을 같은 Docker에서 한꺼번에 돌리면 그쪽이 1로 끝날 수 있다(어림, 함께 돌려 보지 않았다).

## 판

- Windows 10의 Docker Desktop, 엔진 29.9.2, Compose v5.6.1. Git Bash에서 돌렸다.
- serve 이미지 `agent-os-e2e/agent-os-runtime:0.1.0-rc.1`. `org.opencontainers.image.revision` 라벨이 `8f24b93b1`이고 이미지 안의 판은 `0.1.0-rc.1`이다(e2e 스택이 지을 때 붙이는 번호이고, 낸 판 rc.1과 다른 이미지다). 묶음은 저장소 커밋 `a8018e79a`(dev 머리)에서 지었다. `8f24b93b1`과 `a8018e79a` 사이에는 `.scratch/`와 `docs/` 밖의 변경이 없다(`git diff --name-only 8f24b93b1 a8018e79a`를 손으로 봤다).
- 파생 이미지는 위 serve 이미지에 `USER root`로 `/data/backups`(10001 소유)와 `/usr/share/agent-os/plugins`(`/app/plugins`의 사본, root 소유)를 더한 것이다. 짓는 글은 `probe.sh`의 `Dockerfile` heredoc이다.

## 결과

아래 수와 문구는 모두 `probe.sh`의 셋째 실행(측정 15, 측정 아님 0, 종료 코드 0)이 찍은 것이다. 둘째 실행도 같은 결과였다.

### A. 진입점과 `run --no-deps`

- 진입점. 이미지의 `ENTRYPOINT`는 `["/usr/bin/tini","--"]`, `CMD`는 `["agent-os","serve","--plugins-root","/app/plugins","--traces","/data/traces"]`, `USER`는 `10001:10001`이다. 그래서 `docker compose run serve <명령…>`의 명령이 `CMD` 자리를 통째로 바꾸고 tini 아래에서 돈다. `--entrypoint`를 주면 tini도 바뀐다.
- A1. 아무것도 띄우지 않은 프로젝트에서 `docker compose run --rm --no-deps -T serve agent-os --version`이 종료 코드 0으로 `0.1.0-rc.1`을 찍었다. 그 뒤 프로젝트에 서비스 컨테이너가 하나도 없었다(`compose ps -a`가 빈 목록). 프로브가 찍은 compose의 진행 줄(표준 오류)을 손으로 보면 이 run이 프로젝트의 이름 있는 볼륨(`plugins`, `traces`, `database`)과 네트워크를 만들었다. `postgres`는 띄우지 않았으나 그 볼륨은 만들었다(프로브는 이것을 단언하지 않는다).
- A2(양성 대조). 새 볼륨으로 묶음 그대로 `up -d --wait serve`를 치면 종료 코드 0이고 serve가 healthy였다.
- A3. 판 기록을 `UPDATE alembic_version SET version_num = 'obu9999'`로 바꾸고 `up -d --wait serve`를 치자 종료 코드 1이었다. `migrate`가 종료 코드 1로 끝나며 이렇게 찍었고, serve는 `exited`인 채 시작하지 않았다.

  ```
  데이터베이스가 이 판보다 새롭습니다. 되돌리려면 올리기 전의 백업을 복원하십시오.
    표의 판은 obu9999이고 이 판이 아는 마지막 판은 0002입니다.
  ```

- A4. 같은 상태에서 `docker compose run --rm --no-deps -T serve agent-os --version`은 묶음만 쓴 compose로도 덧씌움을 더한 compose로도 종료 코드 0으로 판 번호를 찍었다. `--no-deps`는 `migrate`를 기다리지 않는다.
- A5. 같은 상태에서 `run -d --no-deps --name obu-probe-bn-runx serve sleep 300`으로 띄운 run 컨테이너와 멈춰 있는 serve 컨테이너를 `docker inspect`로 견줬다. 마운트(볼륨 `plugins`→`/app/plugins`, `traces`→`/data/traces`, 덧씌움의 `backups`→`/data/backups`와 `backups-plain`, 묶음의 `site/`→`/etc/agent-os/site` 읽기 전용)가 같았고, 환경 변수는 이름도 값도 모두 같았다. `AGENT_OS_DATABASE_URL`이 같고, serve가 `env_file: .env`로 받는 것(`ANTHROPIC_API_KEY`, 두 데이터베이스 비밀번호 등)도 run에 똑같이 들어 있었다. 사용자(`10001:10001`), 읽기 전용 루트, `/home/agentos` tmpfs, 네트워크도 같았다. 둘째 실행의 출력에서는 묶음 폴더 bind의 경로 글자가 빗금 방향만 달랐다(serve 쪽이 `C:\…\site`. 셋째 실행부터 스크립트가 빗금을 맞춘 뒤 견주고 "마운트 차이 없음"을 찍었다).
- A6. 같은 상태(postgres는 running, serve는 exited)에서 `run --rm --no-deps -T serve python -`에 asyncpg로 `AGENT_OS_DATABASE_URL`에 붙어 `alembic_version`을 읽는 글을 넣자 `version_num obu9999`가 나왔다. 데이터베이스에서만 얻는 값이다. `postgres`를 멈춘 뒤 같은 명령은 종료 코드 1로 이름 풀기 실패(`gaierror: [Errno -2] Name or service not known`)를 냈고, 그 뒤에도 `postgres`는 `exited`였다. `run --no-deps`는 데이터베이스를 스스로 띄우지 않는다.
- A7(원인 갈래). 판 기록만 처음 값(`0002`)으로 되돌리자 같은 compose의 `up -d --wait serve`가 종료 코드 0이고 serve가 healthy였다. A3의 실패는 바꾼 번호 때문이다.

### B. 새 백업 볼륨의 소유

덧씌움 파일(`probe.sh`의 `compose.obu-probe.yaml` heredoc)은 serve의 `image`를 파생 이미지로 바꾸고 `volumes`에 `backups:/data/backups`와 `backups-plain:/data/backups-plain`을 더한다. `up -d --wait serve`가 serve를 다시 만들어 healthy로 띄웠고, 컨테이너 안에서 본 소유는 이렇다.

| 자리 | 소유와 권한 | uid 10001의 쓰기 |
|---|---|---|
| `/data/backups`(이미지에 10001 소유로 만든 폴더) | `10001:10001 755` | 됐다 |
| `/data/backups-plain`(이미지에 없는 자리, 대조군) | `0:0 755` | `Permission denied` |

compose의 덧씌움으로 붙인 볼륨에서도 `pg_tools_and_major`의 D(평범한 `docker run`)와 같은 갈림이 났다.

### C. 운반

| 길 | serve 상태 | 종료 코드 | 결과 |
|---|---|---|---|
| `docker compose cp serve:/data/backups/<파일> <호스트 폴더>` | 도는 중 | 0 | 꺼낸 파일의 sha256이 컨테이너 안과 같다 |
| 같은 명령 | 멈춤(`exited`) | 0 | 같다 |
| `docker cp <컨테이너>:/data/backups/<파일> <호스트 폴더>` | 멈춤 | 0 | 같다 |
| `docker compose cp <호스트 파일> serve:/data/backups/` | 도는 중 | 0 | 넣은 파일 `0:0 755`. uid 10001이 읽고 지웠다 |
| `docker compose cp -a <호스트 파일> serve:/data/backups/` | 도는 중 | 0 | 넣은 파일 `10001:10001 755`. 읽고 지웠다 |
| `docker compose cp <호스트 파일> serve:/data/backups/` | 멈춤 | 0 | `0:0 755` |
| `docker cp <호스트 파일> <컨테이너>:/data/backups/` | 멈춤 | 0 | `0:0 755` |
| `docker compose run --rm --no-deps -T -v <호스트 폴더>:/out --entrypoint cp serve /data/backups/<파일> /out/` | 멈춤 | 0 | 꺼낸 파일의 sha256이 같다 |
| `docker compose run --rm --no-deps -T -v <호스트 폴더>:/in:ro --entrypoint cp serve /in/<파일> /data/backups/` | 멈춤 | 0 | 넣은 파일 `10001:10001 755`, sha256 같음, 지웠다 |

새 서버 흉내(C5, 프로젝트 `obu-probe-bn-new`에 `up -d --wait postgres`만 친 상태).

- `docker compose cp <호스트 파일> serve:/data/backups/`는 종료 코드 1로 `no container found for service "serve"`를 냈다. serve 컨테이너가 한 번도 만들어지지 않았기 때문이다.
- `docker compose run --rm --no-deps -T -v <호스트 폴더>:/in:ro --entrypoint cp serve /in/<파일> /data/backups/`는 종료 코드 0이었다. 이 run이 백업 볼륨을 처음 만들어 붙였고, 볼륨의 폴더는 `10001:10001 755`, 넣은 파일도 `10001:10001 755`였으며 sha256이 같았다. 그 뒤에도 프로젝트의 서비스 컨테이너는 `postgres` 하나였다.
- `docker compose create serve`는 종료 코드 0으로 `migrate`와 `serve` 컨테이너를 만들기만 했다(둘 다 `created`, 띄우지 않았다). 그 뒤 `compose cp`로 넣은 파일은 `0:0 755`였다.

### D. 예시 플러그인 받기

- 도는 serve의 플러그인 볼륨에서 `calc`를 지운 뒤 `GET /plugins`의 에이전트는 `assistant` 하나였다(지운 것이 서버에 보인다는 대조).
- `docker compose run --rm --no-deps -T --entrypoint ls serve -la /usr/share/agent-os/plugins/agents`는 종료 코드 0으로 `assistant`와 `calc`(둘 다 root 소유 `755`)를 보였다.
- `docker compose run --rm --no-deps -T --entrypoint cp serve -r /usr/share/agent-os/plugins/agents/calc /app/plugins/agents/`는 종료 코드 0이었다. 복사된 폴더와 파일 셋은 모두 `10001:10001 755`였고 uid 10001이 읽었다.
- serve를 다시 띄우지 않은 채 `GET /plugins`가 `assistant`와 `calc`를 냈다.

## 해석의 갈래와 양성 대조

- "run --no-deps가 실패 상태에서도 돈다"는 A3의 실패가 실제로 바꾼 번호 때문에 난 것이어야 선다. A3은 migrate 로그에 바꾼 번호(`obu9999`)가 찍힌 회차만 측정으로 세고, A7이 번호만 되돌리면 같은 compose가 뜨는 것을 보여 다른 원인(볼륨, 덧씌움, 서버 설정)을 가른다. A2가 묶음 그대로 뜬다는 양성 대조다.
- "run이 데이터베이스에 닿는다"는 A6이 데이터베이스에만 있는 값(바꾼 번호)을 읽은 것으로 서고, postgres를 멈춘 갈래가 run이 postgres를 스스로 띄우지 않는다는 것과 연결 실패가 표지로 보인다는 것을 함께 보인다.
- B의 소유는 대조군(이미지에 없는 자리)이 `0:0`으로 갈렸으므로, `10001`이 Docker의 기본값이 아니라 이미지의 폴더에서 왔다.
- C의 "uid 10001이 읽고 지웠다"는 `exec`의 `id -u`가 `10001`을 찍은 회차에서 본 것이다. `0:0` 파일을 지울 수 있는 것은 폴더가 10001 소유라서이고, 읽을 수 있는 것은 파일 권한이 `755`라서다. 뒤의 해석은 아래 "재지 못한 것과 어림"의 WSL 손 확인이 갈래다. 권한이 `600`인 파일을 평범하게 넣자 uid 10001이 읽지 못했다.
- D의 "서버가 읽는다"는 지운 뒤의 목록(대조)에 `calc`가 없고 복사한 뒤에 생긴 것으로 선다.

## 재지 못한 것과 어림

- 호스트의 파일 권한. 이 PC는 Windows라 프로브에서는 호스트 파일이 `755`로 들어갔다. 리눅스 쪽은 프로브가 아니라 손으로 한 번 봤다(2026-12-04, WSL의 Ubuntu에서 같은 Docker Desktop 데몬에 `docker cp`를 쳤다. `compose cp`가 아니다). WSL의 기본 사용자가 root라 호스트 파일은 `0:0 600`이었다. 평범한 `docker cp <파일> <컨테이너>:/data/traces/`로 넣은 파일은 `0:0 600`이고 uid 10001이 읽지 못했으며(지우기는 됐다), `docker cp -a`로 넣은 파일은 `10001:10001 600`이고 읽혔다. 호스트 uid가 0인데 `-a`가 10001을 남겼으므로 `-a`는 호스트의 소유를 옮기는 것이 아니라 컨테이너의 사용자로 맞춘다고 읽었다. 운영자 계정(uid 1000 등) 소유의 파일과 `compose cp -a`로는 보지 않았다(어림으로 같다고 본다). 손으로 친 명령의 줄기는 이렇다(WSL 안, 임시 폴더에서).

  ```bash
  umask 077; head -c 4096 /dev/urandom > plain600.bin; head -c 4096 /dev/urandom > archive600.bin
  docker run -d --pull never --name obu-probe-bn-wsl -v obu-probe-bn-wsl-vol:/data/traces agent-os-e2e/agent-os-runtime:0.1.0-rc.1 sleep 600
  docker cp plain600.bin obu-probe-bn-wsl:/data/traces/
  docker cp -a archive600.bin obu-probe-bn-wsl:/data/traces/
  docker exec obu-probe-bn-wsl sh -c 'id -u; stat -c "%n %u:%g %a" /data/traces/*.bin; cat /data/traces/plain600.bin > /dev/null'
  ```
- 리눅스 호스트의 bind. `run -v <호스트 폴더>:/out`으로 꺼낼 때 uid 10001이 그 호스트 폴더에 쓸 수 있어야 한다. Windows의 Docker Desktop은 막지 않았고, 리눅스에서는 폴더 권한에 달린다(어림).
- `docker compose run`에 `-T`를 늘 줬다. 확인을 묻는 복원 명령을 터미널에서 칠 때(`-T` 없이) 묻는 글이 보이고 답이 들어가는지는 재지 않았다.
- `cp -r`로 이미 있는 플러그인 폴더 위에 복사할 때(운영자가 고친 파일을 덮는지, 폴더 안에 폴더가 생기는지)는 재지 않았다.
- A5는 덧씌움을 더한 compose에서 견줬다. 묶음만 쓴 compose에서는 `--version`만 돌려 봤다(A4).
- serve가 `serve` 명령 대신 다른 하위 명령으로 떠 있는 동안(`run`이 serve와 함께 도는 동안) 무엇이 겹치는지는 보지 않았다. C2·C4·D의 run과 exec는 serve가 도는 중에도 같은 볼륨에 썼다.

## 실행 기록

- 2026-12-04 첫째 실행. 측정 11, 측정 아님 4, 종료 코드 1. 사이트 파일에 공개 키가 들지 않아(`MSYS_NO_PATHCONV=1` 아래에서 `openssl`에 `/tmp/…` 경로를 넘겼다) serve가 healthy가 되지 못했다. 스크립트가 `openssl`에 Windows 경로를 넘기고, 공개 키가 없으면 재지 않고 멈추게 고쳤다. serve 컨테이너를 `compose ps -aq serve`로 찾아 run 컨테이너가 섞였던 것도 compose 라벨로 찾게 고쳤다.
- 2026-12-04 둘째 실행. 측정 15, 측정 아님 0, 종료 코드 0. A5의 마운트 견줌이 빗금 방향으로 "다르다"를 찍어, 빗금을 맞춘 뒤 견주게 고쳤다(판정은 마운트를 읽었는지만 보므로 측정 수는 같다).
- 2026-12-04 셋째 실행. 측정 15, 측정 아님 0, 종료 코드 0, 326초. 끝에 남은 `obu-probe-bn-` 자원 0.
- 2026-12-04 셋째 실행 뒤 PR 직전 리뷰(CodeRabbit CLI)가 짚어 판정 넷을 좁혔고, 다시 돌리지 않았다(`bash -n`만 지났다). C1은 컨테이너 안에 꺼낼 파일을 만들지 못했으면 꺼내기의 실패를 측정으로 세지 않는다. C4는 두 길 가운데 하나만 0이어도 측정으로 세던 것을, 꺼낸 파일과 넣은 파일의 sha256이 모두 같을 때만 측정으로 센다. D는 복사한 뒤의 `GET /plugins`도 목록(`assistant`)을 냈을 때만 측정으로 센다. 끝의 남은 자원은 조회를 파이프로 세 docker의 실패가 0개로 보이던 것을, 조회마다 종료 코드를 보게 고쳤다(`restore_tools`와 같은 꼴). 셋째 실행이 찍은 값(C1 꺼낸 sha256이 같음, C4 두 길 모두 종료 0과 sha256 같음, D 복사 뒤 목록에 `assistant`와 `calc`, 남은 자원 0)은 좁힌 판정도 지나므로 측정 수가 바뀌지 않는다. 고친 뒤 `docker ps -a`, `docker volume ls`, `docker network ls`에 `--filter name=obu-probe`를, `docker images`에 `--filter "reference=obu-probe*"`를 쳐 남은 자원이 없는 것을 손으로 봤다.
- PR 685의 CodeRabbit 첫 회차(2026-12-04) 뒤 `probe.sh`의 판정 셋을 좁혔고 다시 돌리지 않았다(`bash -n`만 지났다). C1은 꺼낼 파일의 해시가 64자리 16진수일 때만 파일을 만든 것으로 본다. D는 복사 명령이 0으로 끝나고 복사한 파일을 읽었고(`read-ok`) 소유를 읽었을 때만 측정이다. A5는 두 컨테이너의 환경 조회가 0으로 끝나고 둘 다 `AGENT_OS_DATABASE_URL`이 있을 때만 측정이다.
