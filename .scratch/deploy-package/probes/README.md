# deploy-package 프로브

명세(`.scratch/deploy-package/spec.md`)가 근거로 드는 측정 스크립트다. 규약은 `docs/agents/issue-tracker.md`의 "프로브와 근거", 짓는 규칙은 `.claude/rules/probes.md`다. 둘 다 ADR 0072가 명세에 넘긴 것이다(그 ADR의 Consequences "확인하지 못한 것"과 "명세가 정할 것"). 결과와 재지 못한 것은 폴더마다의 `README.md`에 있다.

| 폴더 | 재는 것 | 근거로 드는 자리 | 다시 돌 때 | 잰 판 |
|---|---|---|---|---|
| `join_shape/`(`probe.py`) | 따로 도는 Compose 프로젝트 둘의 컨테이너 하나씩(`serve`, `server`)을 바깥에서 만든 네트워크에 더 붙이고 `server`에 `rag-engine`이라는 이름을 주는 모양이 서는지. 잇는 파일을 `-f`로 고르는 길과 `COMPOSE_FILE` 환경 변수로 고르는 길 둘 다. 잇는 파일이 `default`를 빼면 `serve`가 자기 데이터베이스를 잃는 대조. `compose.override.yaml`이 다른 파일만 고르면 실리지 않고 함께 적으면 실리는 것. 진짜 두 구성 파일이 그 모양의 전제(서비스마다의 `networks:` 줄이 없고 네트워크가 `default` 하나)를 지키는지 | 명세 "두 묶음을 잇는 파일", "잇는 파일을 싣는 길" | Docker, Compose 2.20.2의 실행 파일(`https://github.com/docker/compose/releases/download/v2.20.2/docker-compose-linux-x86_64`, sha256 `b9385dabb7931636a3afc0aee94625ebff3bb29584493a87804afb6ebaf2d916`), 문서 검색 서버 저장소의 `deploy/standalone/compose.yaml`, 이 저장소의 구성 파일을 꺼낼 커밋(`--agent-os-rev`. 잰 판과 같게 보려면 `edd2de47255df3bfcafb7160d589ecf6ac5ab1c2`) | 2026-12-28. Docker Engine 28.3.3과 29.10.2, Compose 2.20.2와 5.8.1, agent-os `edd2de47`, 문서 검색 서버 dev `fde2deb`(구성 파일 sha256 `bce09d2d…8608f`). 2026-12-30에 고정한 판 `0.1.0-rc.7`의 구성 파일(sha256 `0503520f…8e8d`)로 Engine 29.10.2에서 다시 돌렸고 결과가 같다 |
| `proxy_cookie_log/`(`probe.py`) | 양쪽 프록시의 기록(접속 기록과 오류 기록)에 `Cookie` 머리의 값과 쿼리 문자열이 남는지. 진짜 설정 폴더와 구성 파일이 고정한 nginx 이미지로 띄워 리스너마다 다른 표지를 실은 요청을 보낸다. 접속 기록의 형식만 요청 줄과 쿠키를 찍게 바꾼 대조(리스너마다 두 표지가 다 잡혀야 한다) | 명세 "로그인 쿠키와 프록시의 기록" | Docker, 문서 검색 서버 저장소의 `deploy/standalone` 폴더, 이 저장소의 프록시 설정을 꺼낼 커밋(`--agent-os-rev`. 잰 판과 같게 보려면 `edd2de47255df3bfcafb7160d589ecf6ac5ab1c2`) | 2026-12-28. Docker Engine 29.10.2, agent-os `edd2de47`, 문서 검색 서버 dev `fde2deb`, nginx `sha256:583b7f2f…c311`(양쪽이 같은 digest) |
| `canary/`(`deploy_reference_rule.toml`) | 규칙 `.claude/rules/deploy-reference.md`가 `deploy/reference/`의 파일을 Read로 열 때 실리고 밖의 파일에서는 실리지 않는지 | 티켓 02 | `claude`, `tools/canary.py`(명세 머리의 "돌리는 법") | 2026-12-30, claude 2.1.358. 2026-12-31에 티켓 04가 규칙의 문장 하나를 지운 뒤 다시 통과 4 |
| `up_real/`(`probe.py`) | 손으로 채운 두 묶음을 `bash manage.sh up`으로 띄워 `serve`와 `worker`가 `rag-engine`에 닿는지, 잇는 네트워크에 붙은 컨테이너가 셋뿐인지, 폴더에서 `serve`를 다시 만들어도 통로가 남는지, 켜기를 다시 쳐도 컨테이너가 그대로인지 | 티켓 03, 명세 "켜기, 끄기, 상태 보기"의 켜기와 "잇는 파일을 싣는 길" | 리눅스, Docker, openssl, root, 빈 80·443·3000·8443·8444·8445·9443 포트, 인터넷. 바깥 통신을 가로채는 프록시가 있으면 `--ca-bundle <파일>` | 2026-12-31, Engine 29.10.2, Compose 5.8.1, 문서 검색 서버 `0.1.0-rc.7`, 저장소에서 지은 이미지(기점 `ad14b4d`의 작업 트리). 측정 15회차 |
| `setup_real/`(`probe.py`) | root 가 아니고 `docker` 그룹에만 든 계정의 `bash manage.sh setup` 과 `up`. 컨테이너 안에서 놓은 키의 주인과 권한, root 만 읽는 원본, 바꿔 주었거나 PEM 이 아니거나 짝이 아닌 인증서와 키의 거절, 밖에서 열리는 포트 다섯과 서버 자신에서만 열리는 9443, `setup` 이 알린 명령으로 새 인증서가 들어가는 것 | 티켓 04, 명세 "처음 채우기 돕기" | `up_real` 과 같고 `setpriv` 가 더 든다. 바깥 통신을 가로채는 프록시가 있으면 `--ca-bundle <파일>` | 2026-12-31, Engine 29.10.2, Compose 5.8.1, 문서 검색 서버 `0.1.0-rc.7`, 저장소에서 지은 이미지(기점 `125b3a72`의 작업 트리) |
| `setup_mutations.toml` | 처음 채우기 돕기의 시험이 안전장치(틀린 옵션, 비밀 다시 만들지 않기, 로그를 끈 비밀 만들기, 포트 값 두고 알리기, 서버 이름의 꼴, 권한 좁히기)를 뺀 코드를 잡는지 | 티켓 04 | `uv`, `tools/mutate.py`(표 머리의 "사용") | 2026-12-31, 변이 7 모두 기대대로 |
| `joint_runner/`(`probe.py`) | 두 묶음이 GitHub의 검사 기계 한 대에 함께 오르는지. Agent OS의 이미지 여섯 짓기, 브라우저 설치, 두 묶음 띄우기(문서 검색 서버의 `proxy`만 빼고), 문서 하나 넣기, 검색 한 번, 큰 문서 넣기를 하며 컨테이너마다의 메모리, 단계마다의 남은 디스크와 시간을 잰다 | 티켓 01, 명세 "통합 배포 시험" | 리눅스, Docker, Node 24, pnpm, openssl, python 3.12 이상, `sudo`(root가 아니면), 비어 있는 80·443·3000·8443·8444 포트, 인터넷(GitHub Release, Docker Hub, ghcr.io, huggingface.co). 문서 검색 서버 묶음 `v0.1.0-rc.6`(sha256은 아래 "손으로 본 것"의 값) | 2026-12-28, GitHub `ubuntu-latest`(CPU 4, 15.61GiB). 올랐다 |
| `reference_bundle_mutations.toml` | 통합 배포의 묶음을 짓는 시험(`tests/tools/test_release_reference.py`)이 안전장치(해시, 링크, 폴더 밖 이름, 빠진 파일, 자리 표지, 겹치는 이름, https)를 뺀 코드를 잡는지 | 티켓 11 | `uv`, `tools/mutate.py`(표 머리의 "도는 법") | 2026-12-31, 변이 10 모두 기대대로 |

## 손으로 본 것

프로브로 남기지 않고 명령을 손으로 쳐서 본 것이다. 명세는 이것을 "손으로 봤다"로 든다. 모두 2026-12-28, 이 저장소의 클라우드 세션(리눅스 x86-64, Docker Engine 29.10.2, root로 도는 Docker)에서 봤다.

- **`.env`의 `COMPOSE_FILE`.** `join_shape` 프로브와 같은 모양의 busybox 프로젝트 둘에서, 폴더마다의 `.env`에 `COMPOSE_FILE=compose.yaml:../join/a.yaml`(저쪽은 `b.yaml`)을 적고 그 폴더에서 `-f` 없이 `docker-compose up -d`를 쳤다(Compose 2.20.2). `serve`가 `rag-engine:8000`으로 저쪽 `server`에 닿았고, 자기 `postgres`에도 그대로 닿았으며, 이쪽 `postgres`는 `rag-engine`을 찾지 못했다(`wget: bad address 'rag-engine:8000'`, 종료 1. 같은 컨테이너에서 `serve`는 찾았다). 함께 본 것이 둘이다. `env_file: .env`를 적은 서비스는 `COMPOSE_FILE`의 값을 컨테이너의 환경 변수로도 받았다(`docker exec … env`). 잇는 네트워크에서는 서로의 서비스 이름도 보였다. `serve`에서 `server:8000`이, `server`에서 `serve:8000`이 닿았다. 프로브는 이 길을 환경 변수로만 잰다. 프로브가 `.env`라는 이름의 파일을 만들어야 하는데, 이 세션의 권한 설정이 그 이름의 파일을 읽고 고치는 것을 막기 때문이다(막히기 전에 지나간 한 번의 결과가 위의 것이다).
- **묶음에 든 이미지의 `openssl`.** `docker run --rm --entrypoint sh njh6803/agent-os-runtime:0.1.0-rc.10 -c 'command -v openssl; openssl version; id'`가 `/usr/bin/openssl`, `OpenSSL 3.5.7 9 Jun 2026`, `uid=10001(agentos) gid=10001(agentos)`를 냈다. 같은 명령을 agent-os 구성 파일이 고정한 두 바깥 이미지에도 쳤다. postgres(`sha256:b9f6b8ff…e553`)에는 `openssl` 3.5.7이 있고, nginx(`sha256:583b7f2f…c311`)에는 없다.
- **컨테이너로 키를 만들고 주인을 맞추기.** `docker run --rm --user 0:0 -v <빈 폴더>:/work --entrypoint sh njh6803/agent-os-runtime:0.1.0-rc.10 -c 'openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out /work/portal.pem && chown 0:10001 /work/portal.pem && chmod 640 /work/portal.pem && openssl pkey -in /work/portal.pem -pubout'`가 공개 키를 표준 출력에 내고 0으로 끝났다. 호스트에서 그 파일은 `0:10001`, 권한 `640`이었다(`stat -c '%u:%g %a'`). 같은 폴더를 읽기 전용으로 붙인 컨테이너에서 이미지의 사용자(uid 10001)는 그 파일을 읽었고, `--user 12345:12345`는 `Permission denied`로 읽지 못했다. 이 세션의 셸은 root 계정이었다. 키를 만들고 주인을 맞추는 일이 모두 컨테이너 안에서 일어났으므로 root가 아니어도 Docker를 쓸 수 있는 계정이면 `sudo` 없이 될 것으로 보고 어림으로 적어 두었는데, 티켓으로 나누는 세션이 그런 계정으로 봤다(아래 "root가 아닌 계정"). rootless Docker(컨테이너의 root가 호스트의 root가 아닌 설치)에서는 보지 않았다.
- **잇는 네트워크의 IPv6.** `docker network create <이름>`으로 만든 네트워크에 `docker network inspect <이름> --format '{{.EnableIPv6}}'`를 치니 `false`였다. `docker network create --ipv6=false <이름>`도 0으로 끝났고 같은 값이 `false`였다. Docker Engine 28.3.3의 데몬(`join_shape/README.md`의 결과가 적은 그 데몬)에서도 두 명령이 같은 값을 냈다.
- **셸 문법 검사 도구.** `uv run --no-project --with shellcheck-py shellcheck --version`이 `version: 0.12.0`과 `license: GNU General Public License, version 3`을 냈다. PyPI의 꾸러미 정보(`https://pypi.org/pypi/shellcheck-py/json`)에서 읽은 것은 판 0.12.0.1, 이용 조건 MIT, 파이썬 3.11 이상, 올라온 설치 파일이 리눅스 x86-64와 윈도 x86-64와 macOS 둘이라는 것이다. 윈도에서는 깔아 보지도 돌려 보지도 않았다.
- **컨테이너에서 호스트에 뜬 서버에 닿기.** 호스트에서 `uv run python -m http.server 18099 --bind 0.0.0.0`을 띄우고, `docker network create`로 만든 네트워크에 붙인 busybox 컨테이너에서 `wget`으로 불렀다. 호스트의 주소(이 기계에서는 `192.0.2.2`)로도, 그 네트워크의 게이트웨이 주소(`172.18.0.1`)로도 0으로 끝났다. 통합 배포 시험이 가짜 모델 서버를 검사 기계의 호스트에 띄울 수 있는지를 보려던 것이다. GitHub의 검사 기계에서는 보지 않았다.
- **문서 검색 서버의 묶음 받기.** `curl -sL https://github.com/njh6803/rag-engine/releases/download/v0.1.0-rc.6/rag-engine-0.1.0-rc.6.tar.gz`가 200으로 45,124바이트를 냈고 sha256은 `18d953e7f6578a322948a2616f1466d2ae2020cc0c43db6214889e4657116ed4`였다. 로그인 정보를 따로 주지 않고 받았지만, 로그인 없이 받아진다는 증거는 아니다(까닭은 아래 "고정한 판의 묶음 받기" 줄). 묶음 안은 `rag-engine-0.1.0-rc.6/` 아래의 `.env.example`, `README.md`, `compose.yaml`, `models/`, `proxy/`, `sources/`, `tls/`다(`tar -tzf`).
- **서버가 거부하는 모델 서버 주소.** 저장소 루트에서 `uv run python`으로 `agent_os.sdk.manifest.parse_manifest`에 `provider = "openai-compatible"`인 모델 파일을 `base_url`만 바꿔 아홉 번 넣었다(`edd2de47`의 코드). 받은 것은 셋이다(`http://10.0.0.5:8000/v1`, `https://llm.example/v1`, `http://10.0.0.5:8000/v1#frag`). 거부한 것은 여섯이고 까닭은 다섯이다. `ftp://10.0.0.5/v1`과 `10.0.0.5:8000/v1`은 "base_url 은 http 나 https 주소여야 한다", `http://10.0.0.5:8000/v1?key=1`은 "base_url 에 쿼리 문자열을 적을 수 없다", `http://user:pw@10.0.0.5:8000/v1`은 "base_url 에 사용자 정보를 적을 수 없다", `http:///v1`은 "base_url 에 호스트가 있어야 한다", `http://[::1/v1`은 "base_url 이 주소 모양이 아니다"였다. 명세의 첫 판은 거부하는 꼴을 셋으로 닫아 적었고 셀프 리뷰가 짚었다. 같은 코드를 묶음에 든 이미지 안에서도 불러 봤다. `docker run --rm --network none -v <폴더>:/work:ro --entrypoint python njh6803/agent-os-runtime:0.1.0-rc.10 -c '<parse_manifest로 /work의 파일 하나를 읽는 한 줄>' /work/<파일>`이 받는 주소의 모델 파일에는 0으로, `http:///v1`을 적은 모델 파일에는 "base_url 에 호스트가 있어야 한다"를 찍고 1로 끝났다.
- **잇는 네트워크가 없을 때의 Compose 명령.** `join_shape` 프로브와 같은 모양의 busybox 프로젝트 하나에서, 잇는 파일이 바깥 네트워크(`external: true`)를 적는데 그 네트워크를 만들지 않은 채 `-f compose.yaml -f ../join/a.yaml`로 명령을 쳤다. Compose 2.20.2에서는 `up -d postgres`, `run --rm --no-deps serve true`, `up --no-start --no-deps serve`가 모두 `network … declared as external, but could not be found`를 찍고 1로 끝났다. Compose 5.8.1에서는 `up -d postgres`가 0으로 끝났고 나머지 둘은 같은 글로 1로 끝났다. `config -q`, `ps -a -q`, `stop`, `logs`, `down`은 두 판 모두 0이었다(`ps`, `stop`, `logs`는 잇는 파일 없이 먼저 띄워 둔 컨테이너로 봤다). 이 틈은 PR 직전 리뷰가 짚었다. `docker network create --label dpptry=1 <이름>` 뒤의 `docker network prune -f --filter label=dpptry=1`이 그 네트워크를 지우는 것도 봤다(붙은 컨테이너가 없었다).
- **묶음에 든 이미지의 YAML 라이브러리.** `docker run --rm --network none --entrypoint python njh6803/agent-os-runtime:0.1.0-rc.10 -c 'import yaml; print(yaml.__version__)'`가 `6.0.3`을 냈다.
- **컨테이너 안에서 도는 명령의 인자.** `docker run -d --rm --name dpp-hand-ps busybox:1.36 sleep 31337`로 컨테이너를 띄우고 호스트에서 `ps -eo pid,args`를 치자 `sleep 31337`이 그 목록에 보였다(Docker Engine 29.10.2, root). 컨테이너는 지웠다. 명세 "관리 명령이 늘 지키는 것"이 컨테이너 안에서 도는 명령의 인자에도 비밀 값을 싣지 않는다고 정한 근거다.
- **값을 함께 적어 친 명령 줄과 셸의 기록.** `DPP_HIST_PROBE=secret-xyz true`와 `exit` 두 줄을 파일에 적어 `HISTFILE=<기록 파일> bash --norc -i`의 표준 입력으로 넘겼다. 끝난 뒤 기록 파일에 `secret-xyz`가 든 줄이 하나 있었다(GNU bash 5.2.21). 명세 "처음 채우기 돕기"가 안내에 그 꼴을 싣지 않는다고 정한 근거다.
- **`sudo`와 내보낸 환경 변수.** `export DPP_SUDO_PROBE=1` 뒤에 `sudo env`의 출력에는 그 변수가 없었고 `sudo --preserve-env=DPP_SUDO_PROBE env`의 출력에는 있었다(Sudo 1.9.15p5, 이 컨테이너의 기본 설정, root). 다른 배포판의 `sudo` 설정은 보지 않았다.

아래 일곱은 명세를 티켓으로 나누는 세션이 2026-12-28에 본 것이다. 같은 모양의 클라우드 세션(리눅스 x86-64, Docker Engine 29.10.2)이다. 넷째와 일곱째를 뺀 다섯은 명세를 검토한 서브에이전트가 먼저 봤고 본 세션이 같은 명령을 다시 돌려 같은 결과를 봤다. 넷째의 셋을 붙인 모양은 본 세션이, 없는 서비스의 거부는 둘 다 봤다. 임시 스크립트는 커밋하지 않았다.

- **root가 아닌 계정.** `setpriv --reuid 12345 --regid 12345 --groups <docker 소켓의 그룹>`으로 docker 그룹에만 든 계정이 되어, 위 "컨테이너로 키를 만들고 주인을 맞추기"의 명령을 `sudo` 없이 쳤다. 0으로 끝났고 파일은 `0:10001`, 권한 `640`이었다. 같은 계정의 셸은 만들어진 키를 읽지 못했고(`cat: … Permission denied`), root만 여는 폴더(권한 700)에 든 원본 키(권한 600)를 `cp`로 복사하지 못했으며(`cannot stat … Permission denied`), 이미 놓인 `0:101`, `640`의 키를 덮어쓰지 못했다(`cannot create … Permission denied`). 같은 계정이 `docker run --user 0:0 -v <폴더>:…`으로 띄운 컨테이너 안에서는 복사와 덮어쓰기가 모두 0으로 끝났다.
- **토큰을 실은 `/mcp` 요청.** Docker 네트워크 하나에 `pgvector`와 `njh6803/rag-engine-server:0.1.0-rc.6`을 환경 변수만 주어 띄우고(별칭 `rag-engine`, `RAG_ALLOWED_HOSTS=agent.example.com,rag-engine`), `rag-engine bootstrap-token`의 관리 토큰으로 `POST /api/v1/admin/tokens`를 불러 역할 `reader`의 토큰을 만들었다. 요청은 `njh6803/agent-os-runtime:0.1.0-rc.10`의 컨테이너에서 환경 변수 `DOC_SEARCH_AUTHORIZATION`을 읽어 파이썬 `urllib`로 보냈다. 토큰 값은 찍지 않고 길이만 찍었다.

  | 상황 | 답 |
  |---|---|
  | 맞는 토큰, `initialize` POST(`Accept: application/json, text/event-stream`) | 200, 0.02초 |
  | 맞는 토큰, `Accept` 없는 GET | 406 |
  | 맞는 토큰, `Accept: text/event-stream`인 GET | 200, 본문이 8초 제한까지 끝나지 않음 |
  | 맞는 토큰, 빈 POST | 400 |
  | 맞는 토큰, HEAD | 405 |
  | 토큰 없음, 회수한 토큰(`initialize` POST와 GET 둘 다) | 401 |
  | 모르는 토큰(GET) | 401 |
  | `Host`가 목록에 없는 이름, 맞는 토큰 / 모르는 토큰 | 421 / 401 |
  | 데이터베이스를 멈춘 뒤, 맞는 토큰 | 500 |

- **새로 푼 묶음에서 이미지 목록 읽기.** 공개된 두 묶음(`agent-os-0.1.0-rc.10`, `rag-engine-0.1.0-rc.6`)을 푼 폴더에서 `.env` 없이 `docker compose config --images`를 치니 Compose 2.20.2와 5.8.1이 모두 `required variable … is missing a value`로 끝났다. 문서 검색 서버 쪽은 필요한 변수를 환경으로 다 주어도 `env file …/.env not found`(2.20.2는 `Failed to load …/.env`)로 끝났다.
- **평가 worker까지 셋을 붙인 모양과, 없는 서비스를 적은 잇는 파일.** `join_shape` 프로브와 같은 모양의 busybox 프로젝트 둘에 `worker` 서비스를 하나 더하고, 잇는 파일이 `serve`와 `worker`를 `default`와 바깥 네트워크 둘 다에 붙이게 했다. Compose 2.20.2와 5.8.1에서 모두 `worker`가 `rag-engine:8000`과 자기 `postgres`에 닿았고, 자기 쪽 `postgres`는 `rag-engine`을, 저쪽 `postgres`는 `worker`를 찾지 못했다(`bad address`). `docker network inspect`가 센 붙은 컨테이너는 `serve`, `worker`, `server` 셋이었다. 구성 파일에서 `worker`를 지우고 잇는 파일은 그대로 두면 두 판 모두 `service "worker" has neither an image nor a build context specified: invalid compose project`로 거부했다.
- **읽기 토큰으로 문서 지우기.** 위 "토큰을 실은 `/mcp` 요청"과 같은 모양으로 띄운 `njh6803/rag-engine-server:0.1.0-rc.6`에서, 서버 컨테이너 안의 파이썬으로 `DELETE /api/v1/ingest/documents?external_id=x`를 불렀다. 역할 `reader`의 토큰은 403, 관리 토큰은 422였다. `GET /api/v1/admin/tokens`는 읽기 토큰이 403, 관리 토큰이 200이었다. 명세 "통합 배포 시험"의 근거다.
- **심볼릭 링크인 인증서 원본.** `live/k.pem`이 `../archive/k1.pem`을 가리키게 하고 두 가지로 붙였다. 폴더째 붙인 `docker run --rm -v <폴더>/live:/in:ro busybox:1.36 cat /in/k.pem`은 `No such file or directory`와 1이었고, 파일 하나를 붙인 `-v <폴더>/live/k.pem:/in/k.pem:ro`는 내용을 읽고 0이었다. 명세 "처음 채우기 돕기"의 근거다.
- **로그를 끈 컨테이너의 출력.** `docker run --rm --log-driver none --entrypoint openssl njh6803/agent-os-runtime:0.1.0-rc.10 rand -hex 24`의 표준 출력을 셸 변수로 받으니 48자였고 0으로 끝났다. 같은 옵션으로 띄운 busybox 컨테이너에 `docker logs`를 치니 `configured logging driver does not support reading`과 1이었다. 명세 "관리 명령이 늘 지키는 것"의 근거다.

아래 셋은 문서 검색 서버의 판 `0.1.0-rc.7`을 고정하며 2026-12-30에 본 것이다(리눅스 x86-64 클라우드 세션, Docker Engine 29.10.2, Compose 5.8.1, root). 임시 스크립트로 쳤고 그 스크립트는 커밋하지 않았다.

- **고정한 판의 묶음 받기.** `curl -sS -L -o rag-engine-0.1.0-rc.7.tar.gz -w '%{http_code} %{size_download}\n' https://github.com/njh6803/rag-engine/releases/download/v0.1.0-rc.7/rag-engine-0.1.0-rc.7.tar.gz`가 `200 51916`을 냈고, 그 파일의 `sha256sum`은 `bd9a0cb6e75808ff5b1d95ca6e25dba20876d2cb7197eee64a885d024026ba16`이었다. 잠금 파일(`deploy/reference/rag-engine.lock`)의 값이다. 이 `curl`은 로그인 없이 받아진다는 증거가 아니다. 이 세션의 프록시가 GitHub 요청에 인증을 넣기 때문이다(토큰 없이 친 `curl https://api.github.com/user`가 200이었다). 위의 `v0.1.0-rc.6` 줄도 같은 모양의 클라우드 세션에서 `curl`로 받은 것이다. 로그인 없이 받아지는 것은 같은 주소를 Claude의 WebFetch 도구(로그인이 필요한 주소는 받지 못한다고 그 도구 설명이 적는다)로 불러, 302와 `release-assets.githubusercontent.com`의 서명된 파일 주소가 오는 것으로 봤다. 그 서명된 주소의 파일까지 WebFetch로 받지는 않았다. 묶음 안은 `rag-engine-0.1.0-rc.7/` 아래의 `.env.example`, `README.md`, `compose.yaml`, `models/`, `proxy/`, `sources/`, `tls/`다(`tar -tzvf`).
- **`create-reader-token`과 토큰을 실은 확인.** 그 묶음의 `compose.yaml`로 `postgres`, `qdrant`, `migrate`, `server`를 띄웠다(`docker compose -p <이름> up -d --wait server`). `.env` 파일은 만들지 않았다. 덧씌우는 파일이 `migrate`·`server`·`worker`의 `env_file`을 비우고(`env_file: !reset []`), `server`를 바깥 네트워크 `agent-os-doc-search`에 별칭 `rag-engine`으로 붙였다. 값은 셸의 환경 변수로 주었고 `RAG_ALLOWED_HOSTS`는 `agent.example.com,rag-engine`이며 `migrate`에도 같은 값을 주었다. 명령은 `docker compose exec -T server rag-engine create-reader-token <이름> [--replace] </dev/null`로 쳤다. 요청은 `njh6803/agent-os-runtime:0.1.0-rc.10`의 컨테이너를 그 네트워크에 붙여, 환경 변수 `DOC_SEARCH_AUTHORIZATION`을 읽는 파이썬이 `http://rag-engine:8000/mcp`에 `initialize`를 POST했다(프록시 설정 없이, `Accept: application/json, text/event-stream`, 10초). 토큰 값은 찍지 않았다.

  | 친 것 | 결과 |
  |---|---|
  | 토큰 없이 요청 | 401 |
  | `create-reader-token agent-os` | 종료 0, 표준 출력은 47자 한 줄. 안내 글은 표준 오류 |
  | 그 토큰으로 요청 | 200 |
  | 같은 이름으로 다시 | 종료 1, 표준 출력 없음, 표준 오류에 "이미 있어 아무것도 바꾸지 않았습니다"와 `--replace` 안내. 첫 토큰은 그대로 200 |
  | `--replace` | 종료 0, 새 토큰 한 줄. 첫 토큰은 401, 새 토큰은 200 |
  | 관리 API로 만료를 정해 만든 같은 이름의 읽기 토큰이 있을 때(`--replace` 없이, 붙여서) | 둘 다 종료 1, 표준 출력 없음. 그 토큰은 회수되지 않았다(토큰 목록) |
  | 이름 없이 | 종료 2, 표준 오류에 쓰임새 |

- **`worker`를 호스트 이름으로 부르는 곳.** 그 저장소의 태그에서 `git grep -nE 'https?://worker|\bworker:[0-9]{2,5}\b|getaddrinfo\(.{0,5}worker' v0.1.0-rc.7 -- . ':!*.md' ':!*.png'`가 아무것도 내지 않고 1로 끝났다. 이 패턴에 걸리지 않는 꼴(이름을 변수로 조립하는 코드 같은)은 보지 못한다.

## 재지 못한 것

- **대상 사양의 메모리·디스크.** 검사 기계 한 대에 함께 올라가는지는 그 뒤에 티켓 01이 쟀다(`joint_runner/`). 명세를 쓴 세션에서는 진짜 두 묶음을 띄우지 못했다. 까닭이 둘이다. 임베딩 모델을 받는 `huggingface.co`가 이 세션의 네트워크 설정에서 막혀 있다(403). 두 묶음은 `.env` 파일이 있어야 뜨는데, 이 세션의 권한 설정이 그 이름의 파일을 만들고 고치는 것을 막는다. ADR 0072는 두 묶음이 함께 오르는지와 대상 사양의 측정을 티켓에 맡겼고(결정 "자동 시험", "대상 사양") 명세도 그대로 둔다.
- **rootless Docker와 사용자 네임스페이스 재매핑.** 필요한 도구가 세션의 컨테이너에 없었다. 명세는 두 모드를 보증하지 않는다고 적는다("처음 채우기 돕기").
- **폐쇄망 반입에서 임베딩 서비스 하나만 띄워 모델을 받는 길.** `huggingface.co`가 막혀 있어 돌려 보지 못했다. 모으기와 올리기를 짓는 티켓이 본다.
- **모델 서버의 키에 특수 문자가 있을 때.** 값에 `$`, `#`, 따옴표, 공백이 있으면 Compose가 `.env`의 값을 다르게 읽을 수 있다. 이 이름의 파일을 만들 수 없어 보지 못했다. 처음 채우기 돕기에서 모델 서버를 맡는 티켓이 본다.
- **윈도 개발 PC.** 가짜 `docker`를 경로 앞에 두고 bash 스크립트를 부르는 시험과 셸 문법 검사 도구가 윈도에서 도는지는 리눅스 클라우드 세션이라 볼 수 없었다.

처음에는 Docker Engine의 최소 판 28.3.3도 여기에 있었다. 셀프 리뷰가 명세 자리에서 봐야 한다고 짚어, 같은 날 프로브 `.scratch/deploy-package/probes/join_shape/`를 그 판의 데몬에서 돌렸다(결과는 그 폴더의 `README.md`).
