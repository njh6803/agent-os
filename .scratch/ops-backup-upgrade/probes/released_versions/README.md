# ops-backup-upgrade released_versions 프로브

## 무엇을 왜 재나

ADR 0068의 결정 "이미 낸 판에서 올릴 때"와 "옛 트레이스의 견본", Consequences "복원한 서버의 로그인"이 명세에 넘긴 것을, 이미 낸 판 `v0.1.0-rc.1`~`rc.6`의 실제 이미지로 본다. 백업 명령은 아직 없고 그 판들에도 없으므로, 그 판들에서 손으로 하는 백업과 복원이 어떤 명령으로 되는지를 본다. 여기서는 결정하지 않고 본 것만 적는다.

1. 판마다의 serve 이미지(`njh6803/agent-os-runtime:<판>`)가 Docker Hub에 있는지, 받은 이미지의 `agent-os --version`과 revision 라벨이 그 판과 태그의 커밋인지.
2. 옛 트레이스의 견본을 뽑는 길. 판마다의 이미지 안에서 LLM을 부르지 않는 echo 에이전트를 플러그인 폴더에 더해 `agent-os run`으로 실행 하나를 끝내고, 그 트레이스 파일의 머리의 형식 번호와 줄마다의 키, 그리고 지금 저장소의 JSONL 어댑터(`src/agent_os/adapters/jsonl.py`의 `JsonlTrace.read`와 `JsonlTrace.list`)가 그 파일을 읽는지.
3. rc.6의 배포 파일 묶음으로 serve와 위젯 관리 서버까지 띄워 계정 하나, 실행 하나(serve의 `POST /runs`), 위젯 쪽 사이트 줄 하나를 만든 뒤, 백업 명령 없이 손으로 백업하고, 볼륨을 모두 지운 뒤 같은 판에 손으로 복원해 계정, 실행 목록, 위젯 설정, 플러그인이 돌아오는지. 옛 로그인 쿠키가 복원한 서버에서 통하는지도 본다.

파일은 둘이다. `probe.sh`가 재고, `read_traces.py`는 폴더 안의 트레이스 파일을 지금 저장소의 코드로 읽어 줄마다 찍는 도우미다. serve 안의 관리 API는 `../standalone_bundle/serve_client.py`로 부른다. 단계마다 재려는 상황이 실제로 났다는 표지(레지스트리의 digest, 이 회차의 요청 글자가 든 트레이스, 백업한 tar에 든 그 실행의 파일, 복원 뒤 목록의 그 계정과 실행 등)를 보고 `[측정]`이나 `[측정 아님]`을 찍는다. `[측정 아님]`이 하나라도 있거나 끝에 `obu-probe-bn-` 자원이 남으면 종료 코드가 1이다.

3의 compose 명령은 묶음 폴더 안에서 `docker compose -p obu-probe-bn-rc6 …` 꼴로 친다. 운영자가 칠 명령과 `-p` 하나만 다르게 하려는 것이고, 묶음의 `name: agent-os`를 그대로 쓰면 이 PC에 있을 수 있는 사용자의 볼륨과 겹치기 때문이다. 친 명령은 로그에 `$ ` 머리로 남는다(아래 "손 백업과 손 복원의 명령"이 그것을 옮긴 것이다). proxy, admin, widget, portal은 띄우지 않으므로 호스트 포트를 발행하지 않는다.

## 다시 돌리는 법

저장소 루트에서 친다. 한 바퀴에 402~611초가 걸렸다(스크립트가 끝에 찍는 걸린 시간, 세 번. 그동안 같은 Docker에서 다른 세션의 프로브가 함께 돌았다).

```bash
bash .scratch/ops-backup-upgrade/probes/released_versions/probe.sh
```

필요한 것은 Docker 데몬과 Compose, `uv`, `openssl`(Git Bash에 든 것), 태그 `v0.1.0-rc.1`~`rc.6`이 든 git, Docker Hub에 닿는 네트워크다. 이미지가 없으면 받는다. serve 이미지 여섯(`njh6803/agent-os-runtime:0.1.0-rc.1`~`rc.6`), rc.6의 `njh6803/agent-os-widget-admin:0.1.0-rc.6`, 묶음이 digest로 고정한 `postgres:18`이다. 받은 이미지는 지우지 않는다. rc.6의 묶음은 `git archive --format=tar v0.1.0-rc.6 deploy/standalone`으로 꺼내고(`git show`나 `git worktree`를 쓰지 않는다), `.env.example`의 자리 표지 둘(`@AGENT_OS_VERSION@`, `@AGENT_OS_NAMESPACE@`)을 `tools/release.py bundle`처럼 바꿔 `.env`를 만든다. rc.6의 `deploy/standalone/compose.yaml`은 지금 dev의 것과 글자까지 같았다(`git archive`로 꺼낸 사본과 `diff`, 손으로 봤다). 임시 폴더는 `mktemp -d`로 만들고 표지 파일이 있을 때만 지운다. 시작할 때와 끝날 때 이 스크립트의 compose 프로젝트 둘(`obu-probe-bn-rc6`, `obu-probe-bn-rc6fresh`)만 지운다.

## 판

- Windows 10의 Docker Desktop, 엔진 29.9.2, Compose v5.6.1. Git Bash에서 돌렸다. 저장소 커밋 `a8018e79a`.
- 레지스트리의 digest(`docker buildx imagetools inspect`가 낸 매니페스트 digest)와 이미지의 revision 라벨.

| 판 | 매니페스트 digest | revision 라벨 = 태그 커밋 |
|---|---|---|
| rc.1 | `sha256:1b014560c579…` | `b9cb23f4a` |
| rc.2 | `sha256:b13fe140218c…` | `bb741d513` |
| rc.3 | `sha256:bc112d6d8b25…` | `702f79c83` |
| rc.4 | `sha256:e2de7fb04330…` | `cbef2c7d5` |
| rc.5 | `sha256:4776ab66f704…` | `ce35a36f5` |
| rc.6 | `sha256:cd92d54400f4…` | `1ed632125` |

## 결과

아래는 모두 `probe.sh`의 둘째 실행(측정 16, 측정 아님 0, 종료 코드 0)이 찍은 것이다. 첫째 실행도 같은 결과였다(줄마다의 키는 둘째 실행에서 더했다).

### 1. Docker Hub의 판

여섯 판 모두 Docker Hub에 있었다. 받은 이미지의 `agent-os --version`이 그 판(`0.1.0-rc.1`~`0.1.0-rc.6`)을 찍었고, revision 라벨이 그 태그의 커밋(`git rev-parse v0.1.0-rc.N^{commit}`)과 같았다. 진입점과 기본 명령과 사용자는 여섯 모두 지금과 같았다(`["/usr/bin/tini","--"]`, `agent-os serve --plugins-root /app/plugins --traces /data/traces`, `10001:10001`. `docker image inspect --format '{{json .Config.Entrypoint}} {{json .Config.Cmd}} {{.Config.User}}'`를 여섯에 쳐 손으로 봤다).

두 실행 뒤에 PR 직전 리뷰(CodeRabbit CLI)가 짚어 이 단계의 한 갈래를 고쳤다. digest를 읽지 못한 판을 까닭과 상관없이 "레지스트리에서 찾지 못했다"는 측정으로 세던 것을, 오류 글에 `: not found`가 있을 때만 측정으로 세고 그 밖(네트워크나 인증의 실패)은 측정 아님으로 세게 했다. 없는 판의 오류 글은 `docker buildx imagetools inspect njh6803/agent-os-runtime:0.1.0-rc.99`가 `ERROR: docker.io/njh6803/agent-os-runtime:0.1.0-rc.99: not found`를 내고 1로 끝난 것을 손으로 봤다. 두 실행은 여섯 판 모두 위 표의 digest를 읽어 고친 갈래를 지나지 않았으므로 결과가 바뀌지 않는다. 고친 스크립트로는 다시 돌리지 않았고 `bash -n`만 지났다.

### 2. 옛 트레이스의 견본

판마다 이렇게 돌렸다. 이미지의 `/app/plugins`를 컨테이너 안 `/tmp/p`로 복사하고 echo 에이전트(`plugin.toml`과 `agent.py`, e2e의 `writeEchoAgent`와 같은 글)를 `/tmp/p/agents/echo`에 더한 뒤, `AGENT_OS_MODEL=claude-opus-5`로 `agent-os run --plugins-root /tmp/p --traces /tmp/t echo obu-sample-rcN`을 친다. 모델 플러그인은 이름으로만 골라지고 echo가 모델을 부르지 않으므로 API 키가 없어도 끝난다. 여섯 판 모두 종료 코드 0으로 `chars:14`를 찍고 세 줄짜리 트레이스(머리, `run_started`, `run_finished`)를 썼다. `agent-os run --help`의 사용법 줄(앞 세 줄, 인자 `agent`, `request`, `--continuation`, `--model`, `--verbose`, `--traces`, `--plugins-root`)은 여섯 판이 글자까지 같았다(세 줄의 md5를 여섯에 견줘 손으로 봤다).

| 판 | 머리의 형식 | `run_started`의 키 | 지금 코드의 단건 읽기 | 목록 |
|---|---|---|---|---|
| rc.1~rc.4 | `"3"` | `agent, previous_run, principal, request, run_id, shortcuts, ts, type` | 형식 3, 이벤트 `run_started, run_finished`, 모르는 이벤트 0 | `RunSummary finished` |
| rc.5, rc.6 | `"3"` | 위에 `requesting_account`가 더해진다 | 같다 | 같다 |
| rc.6 serve(3의 `POST /runs`가 쓴 것) | `"3"` | rc.5·rc.6과 같다 | 같다 | 같다 |

`run_finished`의 키는 여섯 판 모두 `output, run_id, ts, type`이었다. 같은 형식 번호 3 안에서 rc.5부터 `run_started`에 키가 하나 는다. 지금 이미지(`agent-os-e2e/agent-os-runtime:0.1.0-rc.1`)로 같은 길을 손으로 한 번 돌린 견본에서는 `requesting_account`가 `null`, `principal`이 `"agentos"`였다. serve의 실행 경로가 그 값에 무엇을 쓰는지는 이 프로브가 찍지 않는다(e2e `deployment.e2e.ts`는 그 값이 로그인한 계정 이름이라고 단언한다. 시험을 읽었다).

양성 대조. rc.6 견본의 머리를 `"schema_version":"99"`로 바꾼 사본은 지금 코드의 단건 읽기가 `PluginError`를 던지고 목록이 `UnreadableTrace`를 냈다. 읽기 도우미가 읽지 못하는 파일을 실제로 가른다.

### 3. rc.6의 손 백업과 손 복원

- 띄우기. `run`으로 echo를 플러그인 볼륨에 얹은 뒤(e2e의 `compose.fixtures.yaml`과 같은 길) `up -d --wait serve widget-admin`이 종료 코드 0이었다. `agent-os operator system-admin`으로 계정 `obuadmin`을 만들고 serve 안에서 `POST /runs`로 echo를 돌려 실행 하나(`run_finished`, `chars:17`)를 만들었다. 위젯 쪽 데이터베이스의 `sites` 표에 줄 하나를 넣자 위젯 관리 서버의 `GET /widget-settings/obu-site`가 200이었다. 플러그인 볼륨에서 예시 플러그인 `assistant`를 지운 뒤 `GET /plugins`는 `calc, echo`였다.
- 백업. 서버 둘을 멈추고 넷을 떴다. 종료 코드는 모두 0이었고 크기는 Agent OS 덤프 12,579바이트, 위젯 쪽 덤프 5,049바이트, 플러그인 tar 51,200바이트, 트레이스 tar 10,240바이트였다. 덤프를 `pg_restore -l`로 읽으면 Agent OS 쪽 표 7개, 위젯 쪽 표 2개(`alembic_version`, `sites`)였다. 플러그인 tar에 echo가 있고 지운 `assistant`는 없었으며, 트레이스 tar에 그 실행의 파일이 있었다.
- 지우기. `down -v` 뒤 이 프로젝트의 볼륨이 0개였다.
- 갈래(복원하지 않은 새 서버). 다른 프로젝트 이름으로 새로 띄운 serve에서는 같은 비밀번호의 로그인이 401, 백업 전에 받은 쿠키로 `GET /accounts`가 401이었다.
- 복원. 데이터베이스 둘만 띄웠을 때 Agent OS 데이터베이스의 `public` 표는 0개였다. `pg_restore` 둘과 `tar` 풀기 둘이 모두 종료 코드 0이었고 진단 줄을 내지 않았다. 푼 뒤 `/app/plugins`, `/app/plugins/agents/echo`, `/data/traces`와 그 안의 파일이 모두 `10001:10001`이었다. 그 뒤 `up -d --wait serve widget-admin`이 종료 코드 0이었고 `migrate`는 "표가 이미 마지막 판(0002)입니다."를 찍었다.
- 돌아온 것. 같은 비밀번호로 로그인이 204였고 `GET /accounts`에 `obuadmin`, `GET /traces`에 백업 전의 실행, `GET /plugins`에 `echo`, 위젯 설정이 200이었다. 백업 전에 받은 쿠키로 `GET /accounts`가 200이었다.
- 되살아난 예시 플러그인. 백업 전에 지운 `assistant`가 복원 뒤 `GET /plugins`에 다시 있었다. 복원의 tar 풀기를 `run`이 하는데, 그 run이 새 플러그인 볼륨을 처음 붙이며 이미지의 예시 플러그인으로 채운 위에 tar를 풀었기 때문이다(`/app/plugins/agents`의 목록이 `assistant, calc, echo`였다). tar 풀기는 지운 것을 되돌리지 않는다.

### 손 백업과 손 복원의 명령

둘째 실행이 로그에 남긴 그대로다. 묶음 폴더(`deploy/standalone`을 꺼낸 자리)에서 쳤고, `../../../backup/`은 임시 폴더 안의 백업 폴더다. 운영자의 명령으로 옮길 때는 `-p obu-probe-bn-rc6`를 빼고 백업 폴더를 운영자가 고른 자리로 바꾼다고 본다(`-p` 없이 쳐 보지는 않았다, 어림).

```bash
# 서버 둘을 멈춘다(데이터베이스 둘은 떠 있다)
docker compose -p obu-probe-bn-rc6 stop serve widget-admin
# 백업
docker compose -p obu-probe-bn-rc6 exec -T postgres pg_dump -U agent_os -d agent_os -Fc > ../../../backup/agent-os.dump
docker compose -p obu-probe-bn-rc6 exec -T widget-admin-postgres pg_dump -U widget_admin -d widget_admin -Fc > ../../../backup/widget-admin.dump
docker compose -p obu-probe-bn-rc6 run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -cf - . > ../../../backup/plugins.tar
docker compose -p obu-probe-bn-rc6 run --rm --no-deps -T --entrypoint tar serve -C /data/traces -cf - . > ../../../backup/traces.tar
# 볼륨을 모두 지운다(프로브의 흉내. 새 서버로 옮기거나 디스크를 잃은 상황)
docker compose -p obu-probe-bn-rc6 down -v
# 복원: 데이터베이스만 띄우고 넣는다
docker compose -p obu-probe-bn-rc6 up -d --wait --wait-timeout 120 postgres widget-admin-postgres
docker compose -p obu-probe-bn-rc6 exec -T postgres pg_restore -U agent_os -d agent_os < ../../../backup/agent-os.dump
docker compose -p obu-probe-bn-rc6 exec -T widget-admin-postgres pg_restore -U widget_admin -d widget_admin < ../../../backup/widget-admin.dump
docker compose -p obu-probe-bn-rc6 run --rm --no-deps -T --entrypoint tar serve -C /app/plugins -xf - < ../../../backup/plugins.tar
docker compose -p obu-probe-bn-rc6 run --rm --no-deps -T --entrypoint tar serve -C /data/traces -xf - < ../../../backup/traces.tar
docker compose -p obu-probe-bn-rc6 up -d --wait --wait-timeout 240 serve widget-admin
```

프로브만 하는 준비(운영자의 명령이 아니다)는 이렇다. echo를 얹는 `docker compose -p obu-probe-bn-rc6 run --rm --no-deps -T -v <묶음 폴더>\fixtures:/fixtures:ro --entrypoint cp serve -r /fixtures/. /app/plugins/`, 계정을 만드는 `printf '<비밀번호>\n' | docker compose -p obu-probe-bn-rc6 exec -T serve agent-os operator system-admin obuadmin`, 위젯 쪽 줄을 넣는 `docker compose -p obu-probe-bn-rc6 exec -T widget-admin-postgres psql -U widget_admin -d widget_admin -XAt -c "INSERT INTO sites (name, agent) VALUES ('obu-site', 'calc')"`, 예시 플러그인을 지우는 `docker compose -p obu-probe-bn-rc6 exec -T serve rm -rf /app/plugins/agents/assistant`.

## 해석의 갈래와 양성 대조

- "지금 코드가 옛 트레이스를 읽는다"는 형식 99의 사본이 읽히지 않는 양성 대조가 있어 선다. 도우미가 무엇이든 읽었다고 찍는 해석을 가른다.
- "견본이 그 판이 쓴 것이다"는 회차마다 다른 요청 글자(`obu-sample-rcN`)와 그 길이의 출력(`chars:14`)이 든 파일만 측정으로 세어 선다. 판은 1의 `--version`과 revision 라벨로 이미지를 가른다.
- "복원으로 돌아왔다"는 두 해석을 가른다. 볼륨을 지운 것이 실제로 데이터를 지웠는지는 `down -v` 뒤의 볼륨 수 0, 복원 전 표 0개, 그리고 복원하지 않은 새 서버의 로그인 401이 보인다. 복원 뒤의 계정과 실행은 그래서 백업에서 왔다.
- "옛 쿠키가 복원한 서버에서 통한다"는 백업 전의 같은 쿠키가 200(양성 대조)이고, 복원하지 않은 새 서버에서 401이며, 복원한 서버에서 200인 것으로 선다. 쿠키가 서버의 상태와 무관하게 통한다는 해석은 새 서버의 401이 가른다. 그래서 복원이 로그인 서명 키와 로그인 상태를 백업한 때로 돌린다는 ADR의 어림이 이 한 경우에 맞았다. 쿠키의 기한이 지난 뒤나 백업 뒤에 `rotate-key`를 친 경우는 보지 않았다.
- "assistant가 되살아난 것은 볼륨의 첫 채움 때문이다"는 tar에 `assistant`가 없었다는 것(그래서 tar가 되살린 것이 아니다)과 푼 뒤 폴더 목록으로 선다. 첫 채움 없이 푸는 길(빈 볼륨을 다른 이미지로 붙이기 등)과 견주지는 않았다. `backup_roundtrip`의 B가 세 가지 푸는 길을 견줬다.

## 재지 못한 것과 어림

- 2의 견본은 `agent-os run`이 쓴 것이다. ADR 0068은 "낸 판의 `serve`가 실제로 쓴 트레이스"를 말한다. serve가 쓴 것은 rc.6 하나(3의 실행)만 뽑아 읽었다. rc.1~rc.5의 serve로는 뽑지 않았다. rc.6에서 둘은 `run_started`의 키가 같았다. 값(`principal`, `requesting_account`)이 어떻게 다른지는 견주지 않았다.
- 견본은 판마다 이벤트 둘(`run_started`, `run_finished`)뿐이다. 도구 호출, 실패, 승인, 이어 가기 같은 다른 이벤트의 옛 모양은 이 길로 얻지 못한다. 그것들을 내는 에이전트에는 MCP 서버나 모델이 든다.
- 3은 rc.6에서만 돌렸다. 태그마다 `deploy/standalone/compose.yaml`의 서비스 머리(`postgres:`, `migrate:`, `widget-admin:`)를 `git grep -c`로 세어 보면(손으로 봤다) rc.1에는 하나도 없고, rc.2~rc.4에는 `postgres`와 `migrate` 둘, rc.5와 rc.6에는 `widget-admin`까지 셋이다. rc.1은 데이터베이스가 없고 rc.2~rc.4는 위젯 쪽이 없다. rc.1~rc.5의 묶음으로는 돌리지 않았다.
- 같은 판에 복원했다. 손 백업을 이 기능이 든 새 판에 넣거나, 새 판에서 rc.6으로 되돌리는 길(옛 `compose.yaml`로 되돌리기 포함)은 보지 않았다.
- `pg_restore`는 빈 데이터베이스에만 넣었다. 표가 있는 데이터베이스에 넣을 때는 `backup_roundtrip`과 `pg_tools_and_major`가 본다.
- 서버를 멈춘 채 백업했다. 도는 서버에서의 `pg_dump`와 tar는 보지 않았다.
- `-p`를 뺀 운영자의 꼴, 리눅스 서버의 셸, 묶음 폴더가 아닌 곳에서 친 경우는 보지 않았다. `docker compose run`에 `-T`를 줘서 표준 입력과 출력이 바이트 그대로 지나갔다. `-T` 없이(TTY를 붙여) 리다이렉트하면 어떻게 되는지는 재지 않았다.

## 실행 기록

- 2026-12-04 첫째 실행. 측정 16, 측정 아님 0, 종료 코드 0, 402초. 덤프의 표 수를 `TABLE`과 `TABLE DATA` 줄을 함께 세어 두 배로 찍었고(Agent OS 14개, 위젯 쪽 4개), 친 명령의 로그에서 따옴표와 리다이렉트가 빠졌다. 표는 `TABLE public` 줄만 세게, 로그는 빈칸이 든 인자를 큰따옴표로 감싸고 리다이렉트를 붙여 찍게 고쳤다. 판정에 쓰는 표지(표가 하나라도 있는지, `sites` 표)는 바꾸지 않았다. 견본의 줄마다의 키를 찍는 것도 이때 더했다.
- 2026-12-04 둘째 실행. 측정 16, 측정 아님 0, 종료 코드 0, 418초. 끝에 남은 `obu-probe-bn-` 자원 0.
- 2026-12-04 셋째 실행(PR 685의 CodeRabbit 첫 회차를 반영한 판). 측정 16, 측정 아님 0, 종료 코드 0, 611초(스크립트가 찍은 값. 그동안 같은 Docker에서 다른 세션의 일이 함께 돌았다). 끝에 남은 `obu-probe-bn-` 자원 0. 고친 것은 측정으로 세는 조건이다. 판마다의 견본은 읽기 도우미가 0으로 끝나고 지금 어댑터가 그 실행을 읽었고(`read` 줄, `read-error` 없음) 목록이 `RunSummary`로 냈을 때만 세고, 형식 99 대조는 `UnreadableTrace` 행까지 본다. 복원은 `down -v`가 0으로 끝나 볼륨이 0개였고, 복원 전 두 데이터베이스의 표가 0개였고, 복원 넷이 모두 0으로 끝났고, 옛 쿠키가 백업 전과 복원 뒤에 모두 `status 200`일 때만 센다. `read_traces.py`는 줄의 키를 읽는 관찰이 실패해도(비 UTF-8 바이트, 객체가 아닌 JSON) 어댑터 읽기를 이어 한다. 판마다의 값은 첫째·둘째 실행과 같았다(위 결과 표의 형식 3, 목록 `RunSummary`, 복원 뒤 계정·실행·위젯·플러그인, 옛 쿠키 복원한 서버 200과 새 서버 401. 스크립트 출력의 줄을 손으로 봤다).
