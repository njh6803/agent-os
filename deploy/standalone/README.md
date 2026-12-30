# agent-os 단독 배포 안내

이 문서는 서버 한 대에 agent-os를 올리는 운영자를 위한 안내입니다. 묶음을 푼 폴더 안에서 아래 순서대로 따라 하면 인증서와 키, 사이트 파일, 위젯 테스트 페이지 설정, 환경 변수 파일을 채워 띄우고, 떴는지 확인하고, 관리 화면에 닿을 수 있습니다.

## 1. 시작하기 전에

### 보증하는 환경

- 리눅스 x86-64 서버의 Docker Engine 28.3.3 이상과 Docker Compose 2.20.2 이상입니다. Engine 28.3.3에서 관리 화면을 서버의 `127.0.0.1`에만 열어 두는 보호가 서는 것을 확인했습니다. Engine 27.5.1에서는 보호가 서지 않아, 같은 네트워크 구간의 이웃 호스트가 관리 화면에 닿았습니다. 28.0.0과 28.3.3 사이의 판은 재지 않았고, 최소 판을 28.3.3으로 정한 이유는 아래 경고 둘이 적습니다.
- Compose는 상태 확인에 유예 동안의 짧은 확인 간격(`start_interval`)을 쓰기 때문에 2.20.2부터입니다.
- 0.1 판의 범위 밖입니다: Podman, RHEL 계열 전용 바탕 이미지, ARM 서버.
- 경고 하나. `DOCKER_INSECURE_NO_IPTABLES_RAW=1`을 준 데몬에서는 `127.0.0.1`에 발행한 포트에 같은 로컬 네트워크의 다른 호스트가 닿을 수 있다고 Docker 28.0.2의 릴리스 노트가 적습니다. 그 변수를 주지 마십시오.
- 경고 둘. Docker 28.0.0보다 오래된 판에서는 같은 네트워크 구간의 다른 호스트가 localhost에 발행한 포트에 닿는다고 Docker 문서가 적습니다. 28.3.3의 릴리스 노트는 firewalld를 다시 읽은 뒤 루프백에만 발행한 포트가 로컬 네트워크에서 닿던 문제(CVE-2025-54388)를 고쳤다고 적습니다. 그래서 최소 판이 28.3.3입니다.
- rootless 모드의 Docker와, firewalld나 ufw를 쓰는 서버에서는 관리 화면을 `127.0.0.1`에만 열어 두는 보호를 확인하지 못했습니다. 그런 서버에서는 올린 뒤 다른 호스트에서 서버 주소의 3000번 포트가 닫혀 있는지 직접 확인하십시오. 관리 화면용 포트를 `127.0.0.1`로 닫았다면(4절 "관리 화면용 포트 좁히기와 닫기") 그 8443번 포트도 같은 방법으로 확인합니다. 위젯 관리 화면용 포트(8444)를 닫았을 때도 같습니다.
- rootless 모드와 사용자 네임스페이스 재매핑(`userns-remap`)에서는 컨테이너의 GID가 호스트의 같은 번호와 대응하지 않습니다. 3-2와 3-3이 정한 키 파일의 그룹(101, 10001)이 컨테이너 안에서 읽히지 않아 프록시나 위젯 테스트 페이지가 시작에서 끝날 수 있습니다. 이 두 모드는 보증하는 환경이 아닙니다.

### 서버의 메모리

위젯은 뜰 때 빌드하지 않습니다. 이미지를 지을 때 빌드해 두었고, 뜰 때는 사이트 파일을 읽어 값을 적는 일만 합니다. 재 본 PC에서 뜬 직후 위젯이 쓴 메모리는 75MiB 안팎이었습니다. 오래 띄운 위젯의 메모리는 재지 않았으므로 compose 파일은 컨테이너에 메모리 제한을 두지 않고, 이 안내도 권하는 제한 값을 적지 않습니다.

### 공개 출처를 둘 도메인

방문자가 위젯과 위젯 테스트 페이지에 닿을 도메인(이 안내는 `agent.example.com`으로 적습니다)이 필요합니다.

- 그 도메인이 속한 등록 도메인 아래의 모든 호스트(형제 도메인 포함)를 같은 운영자가 믿을 수 있게 쥐고 있어야 합니다. agent-os는 도메인을 검사하지 않습니다.
- 도메인에는 IPv4 주소(A 레코드)만 등록하십시오. 이 배포는 443과 80을 서버의 IPv4 주소에만 열기 때문에, IPv6 주소(AAAA 레코드)를 함께 등록하면 IPv6로만 접속하는 방문자가 닿지 못합니다.
- 방문자에게 열 포트는 443과 80, 둘입니다. 80은 443으로 넘기기만 합니다. 관리 화면용 8443과 위젯 관리 화면용 8444는 기본으로 인터넷에 열리므로, 방화벽에서 운영자가 쓰는 주소로만 닿게 좁히십시오(4절 "관리 화면용 포트 좁히기와 닫기"와 "위젯 관리 화면용 포트").
- 서버에서 443, 80, 8443, 8444, 3000번 포트가 비어 있어야 합니다. 다른 프로그램이 쥐고 있으면 컨테이너가 뜨지 못합니다. 8443번은 관리 화면용 포트이고 `.env`의 `AGENT_OS_ADMIN_PORT`로 번호를 바꿉니다. 8444번은 위젯 관리 화면용 포트이고 `AGENT_OS_WIDGET_ADMIN_PORT`로 번호를 바꿉니다. 3000번은 관리 화면이 서버의 `127.0.0.1`에만 엽니다.

## 2. 묶음 풀기

릴리스에서 받은 `agent-os-<판 번호>.tar.gz`를 서버에서 풉니다. 풀면 같은 이름의 폴더가 하나 나옵니다. 이 안내의 명령은 모두 그 폴더 안에서 칩니다.

```bash
tar xzf agent-os-<판 번호>.tar.gz
cd agent-os-<판 번호>
```

폴더에는 아래가 있습니다.

- `compose.yaml`: 고치지 않습니다(7절).
- `.env.example`: 환경 변수 파일의 틀입니다. 판 번호와 이미지 이름공간은 채워져 있습니다.
- `tls/`: 인증서와 키를 두는 폴더입니다.
- `site/sites.toml`: 사이트 파일의 틀입니다.
- `portal/portal.toml`, `portal/keys/`: 위젯 테스트 페이지 설정의 틀과 개인 키를 두는 폴더입니다.
- `proxy/`: 프록시 설정입니다. 처음에는 고치지 않습니다.
- `evaluation-sets/`: 에이전트 평가에 올려 쓰는 평가 세트 파일과 그 안내입니다. 서버를 띄우는 데는 쓰지 않습니다.
- `LICENSE`: 이 제품의 라이선스 글입니다. 권리자에게 미리 허락을 받지 않고는 쓸 수 없습니다.
- `README.md`: 이 문서입니다.

## 3. 채우기

### 3-1. 환경 변수 파일

```bash
cp .env.example .env
chmod 600 .env
```

`.env`에는 비밀 값이 들어갑니다. 운영자만 읽을 수 있게 두십시오(위의 `chmod 600`). 이 파일을 통째로 받는 컨테이너는 `serve`와 `worker` 둘이고, 데이터베이스 비밀번호 둘은 compose가 각자의 PostgreSQL 컨테이너와 `migrate`와 `widget-admin-migrate`와 `widget-admin`에도 넘깁니다. 아래 칸을 채웁니다.

- `AGENT_OS_DATABASE_PASSWORD`: 데이터베이스의 비밀번호입니다. 아래 명령으로 만든 값을 씁니다. 영문자와 숫자만 쓰십시오. compose가 이 값을 그대로 끼워 데이터베이스의 주소를 짓기 때문에, `@`가 들면 주소를 읽지 못하고 `%` 뒤에 16진수 두 자리가 오면 다른 비밀번호로 풀립니다.
- `WIDGET_ADMIN_DATABASE_PASSWORD`: 위젯 쪽 데이터베이스의 비밀번호입니다. 위젯 설정을 담는 데이터베이스가 따로 있고 그 비밀번호입니다. `AGENT_OS_DATABASE_PASSWORD`와 다른 값을 만들어 쓰고, 같은 규칙으로 영문자와 숫자만 쓰십시오. 이 줄이 비었거나 없으면 `docker compose up`이 어느 줄이 없는지 말하고 아무것도 띄우지 않습니다.
- `AGENT_OS_MODEL`: 기본 모델 플러그인의 이름입니다. 틀의 값을 그대로 써도 됩니다. 이 판의 예시 모델 플러그인은 `claude-opus-5`, `claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`, `claude-opus-5-5`입니다. 이 가운데 `claude-opus-5-6`은 제공사가 요청을 30일 동안 보관하는 조건이 있어야 쓸 수 있습니다. 보관하지 않는 조건(zero data retention)으로도 쓸 수 있다고 제공사가 인정한 조직은 예외입니다.
- `ANTHROPIC_API_KEY`: 모델 제공사의 API 키입니다. 이 키로 모델을 부르므로 새어 나가지 않게 하십시오.

데이터베이스 비밀번호 둘은 아래 명령으로 만든 값을 쓰면 됩니다. 두 번 쳐서 서로 다른 값을 받습니다.

```bash
openssl rand -hex 32
```

데이터베이스 비밀번호는 처음 띄울 때 데이터베이스 안에 정해집니다. 그 뒤에 `.env`의 이 줄만 바꾸면 `migrate`와 `serve`와 `worker`(위젯 쪽은 `widget-admin-migrate`와 `widget-admin`)가 데이터베이스에 접속하지 못합니다. 바꿀 때는 12절을 따릅니다.

`AGENT_OS_VERSION`과 `AGENT_OS_NAMESPACE`는 판을 낼 때 채워져 있으므로 고치지 않습니다. 끝자리만 오른 판으로 올릴 때는 `AGENT_OS_VERSION` 한 줄만 바꿉니다(11절).

틀의 아래쪽에는 주석(`#`)으로 막힌 줄 아홉이 있습니다. 관리 화면용 포트의 주소와 번호(`AGENT_OS_ADMIN_ADDRESS`, `AGENT_OS_ADMIN_PORT`), 위젯 관리 화면용 포트의 주소와 번호(`AGENT_OS_WIDGET_ADMIN_ADDRESS`, `AGENT_OS_WIDGET_ADMIN_PORT`), 위젯 관리 화면이 링크로 쓰는 관리 화면과 위젯 테스트 페이지의 주소(`WIDGET_ADMIN_UI_ADMIN_URL`, `WIDGET_ADMIN_UI_PORTAL_URL`), 로그인 유지 시간 셋입니다. 넣지 않으면 줄에 적힌 기본값으로 돌므로 채우지 않아도 됩니다. 바꾸려는 줄만 `#`을 지우고 값을 고칩니다. 뜻은 4절 "관리 화면용 포트 좁히기와 닫기"와 "위젯 관리 화면용 포트"와 "로그인 유지 시간"에 있습니다.

### 3-2. 인증서와 키

프록시는 `tls/fullchain.pem`(인증서에 중간 인증서를 이어 붙인 것)과 `tls/privkey.pem`(키)을 읽습니다. 사내 인증 기관이 발급한 인증서도 같은 이름으로 두면 됩니다.

내 인증서가 없으면 시험 삼아 스스로 서명한 인증서를 만들어 먼저 띄워 볼 수 있습니다. 브라우저가 이 인증서를 믿지 않으므로 경고가 뜹니다. 공개하기 전에는 실제 인증서로 바꾸십시오.

```bash
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout tls/privkey.pem -out tls/fullchain.pem -days 30 \
  -subj "/CN=agent.example.com" \
  -addext "subjectAltName=DNS:agent.example.com"
```

어느 쪽이든 키 파일의 소유와 권한을 아래처럼 맞춥니다. 프록시는 uid 101로 돌기 때문에 `root`만 읽는 키(`root:root`, 0600)는 읽지 못해 프록시가 시작에서 종료 1로 끝납니다. 키의 주인은 root로 두고 그룹 101에 읽기만 엽니다.

```bash
sudo chown root:101 tls/privkey.pem
sudo chmod 640 tls/privkey.pem
```

인증서는 시간이 지나면 만료됩니다. 갱신은 운영자가 합니다. 새 파일을 같은 이름으로 `tls/`에 둔 뒤, 새 키 파일에도 위의 `chown`과 `chmod`를 다시 치고 6절의 차례대로 프록시 설정을 다시 읽게 하십시오. 새 키가 `root`만 읽는 파일이면 프록시가 읽지 못합니다.

### 3-3. 위젯 테스트 페이지의 개인 키

위젯 테스트 페이지는 방문자에게 줄 토큰에 이 키로 서명합니다. 서명을 확인하는 공개 키는 사이트 파일(3-4)에 들어갑니다.

```bash
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out portal/keys/portal.pem
sudo chown root:10001 portal/keys/portal.pem
sudo chmod 640 portal/keys/portal.pem
```

위젯 테스트 페이지는 uid·gid 10001로 돕니다. 위의 소유(주인 root, 그룹 10001)와 권한(640)으로 두어야 그 컨테이너가 키를 읽습니다. root만 읽는 0600의 키는 위젯 테스트 페이지가 시작에서 끝납니다. 공개 키는 아래 명령이 출력합니다. 이 명령도 키를 읽으므로 `sudo`가 필요합니다.

```bash
sudo openssl pkey -in portal/keys/portal.pem -pubout
```

이 키는 로그인 서버의 비밀 값(4절 "로그인 서버 등록하기")을 암호화하는 열쇠의 재료이기도 합니다. 키를 새로 만들면 저장해 둔 비밀 값을 풀 수 없게 되어, 위젯 관리 화면에서 로그인 서버마다 비밀 값을 다시 넣어야 합니다(목록에 "다시 넣어야 함"이 섭니다).

### 3-4. 사이트 파일과 위젯 테스트 페이지 설정

두 파일의 값은 서로 맞아야 합니다.

`site/sites.toml`에서 고칠 칸입니다.

- `issuer`: 사이트를 가리키는 이름입니다. 주소 꼴(`https://www.example.com`)로 적고, 위젯 관리 화면에서 사이트를 등록할 때 "발급자" 칸에 적는 값과 같게 둡니다("첫 사이트 등록하기").
- `allowed_origins`: 위젯을 끼워 넣을 수 있는 출처입니다. 위젯 테스트 페이지의 공개 출처(`https://agent.example.com`)도 여기 들어야 합니다.
- `agents`: 이 사이트의 방문자가 열 수 있는 에이전트입니다. 틀의 `calc`는 이미지에 든 예시 에이전트입니다. 운영자가 자기 에이전트로 바꾸십시오. 에이전트는 플러그인 폴더(8절)에 둔 것의 이름입니다. 틀에 쓰지 않은 `assistant`는 문서 검색 서버가 이 묶음 밖에 따로 있어야 답합니다.
- `[[sites.public_keys]]`의 `pem`: 3-3에서 출력한 공개 키를 `-----BEGIN PUBLIC KEY-----`부터 `-----END PUBLIC KEY-----`까지 붙여 넣습니다. `kid`는 `portal/portal.toml`의 `kid`와 같은 값입니다.
- 선택 `[sites.limits]`의 `request_chars`: 한 번에 받는 요청의 글자 수 상한입니다. 적지 않으면 기본 상한 20,000자를 씁니다. 17만 자 남짓보다 크게 올리면 프록시의 본문 크기 상한(1MiB)이 먼저 413으로 답할 수 있습니다.

`portal/portal.toml`에서 고칠 칸입니다.

- `public_origin`: 방문자가 닿을 공개 출처입니다. `https://`로 시작하고 포트를 붙이지 않습니다. `site/sites.toml`의 `allowed_origins`에도 들어 있어야 합니다.
- `private_key`: 이 설정 파일이 있는 폴더 기준의 개인 키 경로입니다. 3-3처럼 만들었다면 틀의 `keys/portal.pem`을 그대로 씁니다.
- `agent_os_url`: 위젯 테스트 페이지가 "지금 운영자로 로그인했는가"를 물어 확인하는 Agent OS 서버의 주소입니다. 틀의 `http://serve:8000`을 그대로 씁니다(같은 네트워크의 `serve` 서비스입니다). 이 칸이 없으면 위젯 테스트 페이지가 시작하지 않습니다.
- `admin_url`(선택): 관리 화면 주소입니다. 위젯 테스트 페이지의 문에 있는 "관리 화면에서 로그인" 링크가 이 주소를 새 탭으로 엽니다. 적지 않으면 `public_origin`의 호스트에 8443번 포트를 붙인 주소(`https://agent.example.com:8443`)를 씁니다. 관리 화면용 포트를 바꿨다면(`AGENT_OS_ADMIN_PORT`) 바뀐 주소를 적습니다. 이 주소의 호스트는 `public_origin`의 호스트와 같아야 합니다. 로그인 쿠키가 호스트에 묶여, 호스트가 다르면 관리 화면에서 로그인해도 위젯 테스트 페이지는 로그인을 알아보지 못합니다.
- `widget_admin_url`: 위젯 테스트 페이지가 보여 줄 사이트의 목록을 요청마다 받아 오는 위젯 관리 서버의 주소입니다. 틀의 `http://widget-admin:8100`을 그대로 씁니다(같은 네트워크의 `widget-admin` 서비스입니다). 이 칸이 없으면 위젯 테스트 페이지가 시작하지 않습니다.
- 사이트의 목록은 이 파일에 적지 않습니다. 사이트 이름, 발급자, 신원 확인 방식, 보고서 링크, 위젯이 열 에이전트와 제목과 테마와 고지 글은 모두 위젯 관리 화면에서 등록합니다(4절의 "첫 사이트 등록하기"). 판 `"3"` 이하 파일의 `[[sites]]`에 적던 값은 그 화면에 다시 넣고, 파일에서는 `[[sites]]`를 지웁니다.
- `host`와 `port`: 바꾸지 않습니다. 컨테이너 안에서 `0.0.0.0:3000`에 서야 프록시가 닿습니다.

## 4. 띄우기와 확인

```bash
docker compose up -d --wait --wait-timeout 600
```

처음에는 이미지 여섯과 프록시 이미지, PostgreSQL 이미지를 받으므로 받는 데 시간이 듭니다. 위젯은 뜰 때 빌드하지 않아서 이미지를 받은 뒤에는 오래 걸리지 않습니다. 데이터베이스가 준비되면 `migrate`가 데이터베이스의 표를 이 판까지 올리고 끝나며, 그 뒤에 `serve`와 `worker`가 뜹니다. 위젯 쪽도 같아서 `widget-admin-postgres`가 준비되면 `widget-admin-migrate`가 위젯 쪽 표를 올리고 끝나며, 그 뒤에 `widget-admin`이 뜹니다. 두 줄은 서로를 기다리지 않습니다.

`compose.yaml`의 서비스 이름과 Docker Hub의 저장소 이름은 다릅니다. 이미지를 직접 받거나 옮길 때는 아래 표로 찾으십시오. `<이름공간>`은 `.env`의 `AGENT_OS_NAMESPACE`이고, 태그는 `.env`의 `AGENT_OS_VERSION`입니다.

| 서비스 이름 | 하는 일 | Docker Hub 이미지 |
|---|---|---|
| `serve` | 런타임. 에이전트를 실행합니다 | `<이름공간>/agent-os-runtime` |
| `worker` | 에이전트 평가를 돌립니다. `serve`와 같은 이미지입니다 | `<이름공간>/agent-os-runtime` |
| `admin` | 관리 화면 | `<이름공간>/agent-os-admin` |
| `widget` | 위젯 | `<이름공간>/agent-os-widget` |
| `portal` | 위젯 테스트 페이지 | `<이름공간>/agent-os-widget-test-page` |
| `postgres` | 데이터베이스 | Docker Hub의 공식 이미지 `postgres`(digest로 고정) |
| `migrate` | 데이터베이스의 표를 올리고 끝납니다 | `<이름공간>/agent-os-runtime` |
| `widget-admin-postgres` | 위젯 쪽 데이터베이스 | Docker Hub의 공식 이미지 `postgres`(`postgres`와 같은 digest) |
| `widget-admin-migrate` | 위젯 쪽 표를 올리고 끝납니다 | `<이름공간>/agent-os-widget-admin` |
| `widget-admin` | 위젯 관리 서버. 위젯이 읽는 위젯 설정과 위젯 테스트 페이지에 보일 사이트의 목록을 냅니다 | `<이름공간>/agent-os-widget-admin` |
| `widget-admin-ui` | 위젯 관리 화면. 운영자가 사이트를 등록하고 위젯 설정을 고칩니다 | `<이름공간>/agent-os-widget-admin-ui` |

```bash
docker compose ps
```

컨테이너 여덟(`serve`, `admin`, `widget`, `portal`, `postgres`, `widget-admin-postgres`, `widget-admin`, `widget-admin-ui`. 위 표의 서비스 이름)이 모두 `healthy`이고 프록시와 `worker`가 `Up`이면 떴습니다. 프록시와 `worker`는 상태 확인이 없어 `Up`만 보이고 `healthy`가 붙지 않습니다. 떴는지는 컨테이너 기록의 `Ready` 줄이 아니라 이 상태로 보십시오. 관리 화면은 `Ready` 줄을 찍은 뒤에 서버로 가는 연결을 확인하다 실패할 수 있습니다.

`worker`는 에이전트 평가를 하나씩 돌리는 프로그램입니다. 웹 서버가 아니라서 떠 있는지는 `docker compose ps`의 `Up`으로 봅니다. 죽으면 Docker가 다시 띄우므로, `Restarting`이 되풀이되면 아래 명령으로 까닭을 봅니다.

```bash
docker compose logs worker
```

평가는 실행을 하나씩만 돌리지만 대화와 같은 모델 서버를 쓴다. 모델 서버가 하나면 그동안 대화의 답이 늦어질 수 있으니 사람이 적게 쓰는 시간에 돌린다.

`migrate`와 `widget-admin-migrate`는 표를 올리고 끝나므로 `docker compose ps`에는 보이지 않습니다. `docker compose ps -a`에는 둘 다 `Exited (0)`으로 남는데, 이것은 고장이 아니라 일을 마친 상태입니다. `docker compose up -d`를 칠 때마다 두 `migrate`가 다시 돌고, 올릴 것이 없으면 그대로 끝납니다.

`up`이 `service "migrate" didn't complete successfully: exit 1`로 끝나면 `serve`와 `worker`는 뜨지 않습니다. 위젯 쪽은 `service "widget-admin-migrate" didn't complete successfully: exit 1`이고 `widget-admin`이 뜨지 않습니다. 까닭은 아래 명령이 찍습니다. 위젯 쪽은 `migrate` 자리에 `widget-admin-migrate`를 씁니다.

```bash
docker compose logs migrate
docker compose logs widget-admin-migrate
```

까닭은 마지막 줄이 아닐 수 있습니다. 데이터베이스가 늦게 준비되면 다시 시도한다는 알림 한 줄이 먼저 찍히고, 그 뒤에 멈춘 까닭을 적은 첫 줄이 섭니다. 첫 줄 뒤에는 대개 할 일을 적은 설명 줄이 붙고, 표를 올리다 실패했으면 첫 줄(`표를 올리다 실패했습니다`로 시작합니다) 뒤에 자세한 기록이 길게 붙습니다. 그래서 마지막 줄이 아니라 멈춘 까닭을 적은 그 첫 줄과 설명 줄을 보십시오.

`serve`가 뜨지 않아 관리 화면을 볼 수 없을 때 먼저 칠 명령과 기록의 글을 읽는 법은 13절에 있습니다.

### 방문자 쪽 확인하기

위젯 테스트 페이지는 운영자로 로그인한 브라우저에만 사이트를 보여 줍니다. 로그인하지 않은 브라우저로 `https://agent.example.com/`을 열면 사이트와 위젯 대신 "위젯 테스트 페이지" 문이 뜨고, 이것이 정상입니다. 문의 "관리 화면에서 로그인"은 관리 화면을 새 탭으로 엽니다. 관리 화면에 로그인하는 방법은 바로 아래 "관리 화면에 닿기"에 있습니다. 로그인한 뒤 위젯 테스트 페이지 탭으로 돌아오거나 "다시 확인"을 누르면 사이트 화면이 열립니다. 위젯이 뜨고 질문에 답이 오면 됩니다. 명령으로 보려면 아래를 칩니다. 이 명령은 인증서를 검증하므로, 만료됐거나 도메인이 다른 인증서면 응답을 받기 전에 실패합니다. 스스로 서명한 인증서를 시험 삼아 쓸 때만 `curl`에 `-k`를 덧붙여 검증을 끕니다.

```bash
curl -sS -L -o /dev/null -w '%{http_code}\n' https://agent.example.com/
curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' http://agent.example.com/
```

첫 줄은 200이고(`/`는 위젯 테스트 페이지로 넘겨지므로 `-L`로 따라갑니다. 문 화면도 200입니다), 둘째 줄은 308과 `https://` 주소입니다.

### 관리 화면에 닿기

관리 화면은 프록시가 관리 화면용 포트(호스트의 8443번)로 엽니다. 브라우저로 `https://<이름>:8443/`을 엽니다. `<이름>`은 인증서가 발급된 서버 이름(위의 `agent.example.com`)입니다. 방문자용 443과 같은 인증서를 쓰므로 이름이 같고 포트만 다릅니다. 방문자용 443에서는 관리 화면의 로그인 화면(`/login`)과 관리 API(`/api/...`) 경로가 404입니다.

처음에는 운영자 계정이 하나도 없으므로 서버에서 첫 계정을 만듭니다. 시스템 관리자 계정이고, 비밀번호는 명령이 두 번 묻습니다.

```bash
docker compose exec serve agent-os operator system-admin <계정 이름>
```

그 뒤 브라우저로 `https://<이름>:8443/`을 열고 방금 만든 계정의 이름과 비밀번호로 로그인합니다. 로그인하면 플러그인 목록이 서고, 플러그인을 켜고 끌 수 있습니다. 계정이 없을 때의 로그인 화면은 입력 칸 대신 이 명령을 보여 줍니다.

### 관리 화면용 포트 좁히기와 닫기

8443은 기본으로 서버의 IPv4 주소 전체에 열려 인터넷에서 닿습니다. 이 판에는 로그인 비밀번호 말고 2단계 인증이 없으므로, 방화벽에서 8443번 포트를 운영자가 쓰는 주소로만 닿게 좁히십시오. 좁히는 곳은 서버 밖의 방화벽(클라우드의 보안 그룹 등)이나 Docker의 `DOCKER-USER` 규칙 묶음이 믿을 만합니다. Docker가 발행한 포트는 서버 안의 ufw나 firewalld의 일반 수신 규칙을 거치지 않고 열릴 수 있어, 그 규칙만 넣으면 막았다고 믿고도 열려 있을 수 있습니다(이 안내에서 재 보지 않았습니다). 어느 쪽이든 좁힌 뒤에는 허용하지 않은 다른 호스트에서 서버 주소의 8443번 포트가 거절되는지 직접 확인하십시오.

인터넷에 아예 열지 않으려면 `.env`에 아래 줄을 넣고 `docker compose up -d`를 칩니다. 프록시가 다시 만들어지고 8443은 서버 자신에서만 열립니다. 포트 번호를 바꾸려면 `AGENT_OS_ADMIN_PORT`에 번호를 넣습니다(기본은 8443). 두 줄은 `.env.example`에 주석으로 들어 있습니다.

```text
AGENT_OS_ADMIN_ADDRESS=127.0.0.1
```

닫은 뒤에는 내 PC에서 SSH 포트 포워딩으로 닿습니다.

```bash
ssh -L 8443:127.0.0.1:8443 <사용자>@<서버 주소>
```

인증서는 서버 이름(`<이름>`)으로 발급돼 있어 `https://127.0.0.1:8443/`은 인증서 경고를 띄웁니다. 터널을 쓰는 동안만 내 PC의 hosts 파일(리눅스와 맥은 `/etc/hosts`, 윈도는 `C:\Windows\System32\drivers\etc\hosts`)에 아래 줄을 더하고 `https://<이름>:8443/`으로 여십시오. 이 줄이 없으면 `<이름>`은 공개 주소로 풀려 터널을 거치지 않습니다. 터널을 닫으면 줄도 지웁니다.

```text
127.0.0.1 <이름>
```

터널로 관리 화면에 로그인한 뒤 위젯 테스트 페이지를 보려면 hosts 파일의 위 줄을 지우고 터널을 닫은 다음 `https://<이름>/`을 새로 엽니다. 줄이 남아 있으면 `<이름>`의 443번 포트도 내 PC로 풀려 위젯 테스트 페이지가 열리지 않습니다. 브라우저의 쿠키는 포트를 가리지 않고 호스트 이름에만 묶이므로 로그인은 그대로 유지될 것으로 보지만, 이 안내에서 재 보지는 않았습니다. 열었는데 문이 뜨면 관리 화면에 다시 로그인합니다.

닫았을 때 다른 호스트에서 서버 주소의 8443번 포트로 실제 연결이 거절되는지는 재 보지 않았습니다. 올린 뒤 다른 호스트에서 직접 확인하십시오.

### 위젯 관리 화면용 포트

위젯 관리 화면은 프록시가 위젯 관리 화면용 포트(호스트의 8444번)로 엽니다. 브라우저로 `https://<이름>:8444/`를 엽니다. 관리 화면용 포트와 같은 인증서를 쓰므로 이름이 같고 포트만 다릅니다. 이 포트로 온 요청은 모두 위젯 관리 화면의 컨테이너(`widget-admin-ui`)로 갑니다. 방문자용 443에서는 위젯 관리 서버의 운영자용 경로(`/operator/`)와 안쪽 경로(`/internal/`)가 404입니다.

**관리 화면과 같은 이름으로 여십시오.** 로그인 쿠키는 로그인한 이름에만 실립니다. `https://admin.example.com:8443`에서 로그인하고 `https://widget.example.com:8444`를 열면 위젯 관리 화면은 "로그인이 필요하다"만 보여 줍니다. 두 포트의 `<이름>`을 같게 쓰십시오.

위젯 관리 화면은 관리 화면과 위젯 테스트 페이지로 가는 링크를 둡니다. 둘의 주소를 따로 적지 않으면 지금 열린 이름으로 짓습니다(관리 화면은 같은 이름의 8443번, 위젯 테스트 페이지는 같은 이름의 `/portal/`). 관리 화면용 포트의 번호를 바꿨거나 두 주소가 다른 이름이면 `.env`에 `WIDGET_ADMIN_UI_ADMIN_URL`과 `WIDGET_ADMIN_UI_PORTAL_URL`로 적습니다(`https://admin.example.com:8443`처럼 http나 https 주소 하나입니다). 두 줄은 `.env.example`에 주석으로 들어 있습니다.

8444도 기본으로 서버의 IPv4 주소 전체에 열려 인터넷에서 닿습니다. 관리 화면용 포트와 같은 까닭으로, 방화벽에서 운영자가 쓰는 주소로만 닿게 좁히고(방법과 확인은 위 "관리 화면용 포트 좁히기와 닫기"와 같습니다) 좁힌 뒤 다른 호스트에서 8444번 포트가 거절되는지 직접 확인하십시오.

인터넷에 아예 열지 않으려면 `.env`에 아래 줄을 넣고 `docker compose up -d`를 칩니다. 프록시가 다시 만들어지고 8444는 서버 자신에서만 열립니다. 포트 번호를 바꾸려면 `AGENT_OS_WIDGET_ADMIN_PORT`에 번호를 넣습니다(기본은 8444). 두 줄은 `.env.example`에 주석으로 들어 있습니다.

```text
AGENT_OS_WIDGET_ADMIN_ADDRESS=127.0.0.1
```

닫은 뒤에는 내 PC에서 SSH 포트 포워딩으로 닿습니다. 관리 화면과 같은 이름으로 열어야 하므로, 관리 화면의 터널(위의 `ssh -L 8443:127.0.0.1:8443 …`)과 함께 열고 hosts 파일의 `127.0.0.1 <이름>` 줄도 같은 하나를 씁니다.

```bash
ssh -L 8444:127.0.0.1:8444 <사용자>@<서버 주소>
```

`AGENT_OS_WIDGET_ADMIN_PORT`로 번호를 바꿨다면 위 명령의 두 번째 8444(서버 쪽)를 그 번호로 바꾸고, 내 PC 쪽 번호와 접속 주소의 번호도 같은 번호로 맞춥니다. 그 뒤 `https://<이름>:8444/`로 엽니다. 터널로 열면 위젯 관리 화면의 "위젯 테스트 페이지" 링크는 내 PC의 443번 포트로 가는데 이 절차에는 443 터널이 없어 열리지 않습니다. 그 링크도 쓰려면 `ssh`에 `-L 443:127.0.0.1:443`을 더합니다. `.env`의 `WIDGET_ADMIN_UI_PORTAL_URL`에 같은 `<이름>`을 적는 길은 쓰지 마십시오. hosts 줄 때문에 그 이름은 내 PC로 풀려 링크가 서버가 아니라 내 PC의 443으로 갑니다. hosts 줄의 영향을 받지 않는 다른 공개 이름이 있을 때만 그 이름으로 `https://<다른 이름>/portal/`을 적을 수 있습니다. 닫았을 때 다른 호스트에서 서버 주소의 8444번 포트로 실제 연결이 거절되는지는 재 보지 않았습니다. 올린 뒤 다른 호스트에서 직접 확인하십시오.

### 첫 사이트 등록하기

사이트는 위젯 관리 화면에서 등록합니다. 사이트 하나마다 위젯이 열 에이전트와 제목, 소개, 테마, 고지 글이 있고, 그 사이트를 위젯 테스트 페이지에 담을지와 담을 때의 발급자, 신원 확인 방식, 보고서 링크도 같은 양식에서 정합니다. 위젯은 사이트 이름으로 위젯 관리 서버에서 설정을 받아 그리고, 위젯 테스트 페이지는 요청이 올 때마다 위젯 관리 서버에서 담을 사이트의 목록을 새로 받습니다. 사이트가 하나도 없으면 위젯이 "위젯 설정이 올바르지 않습니다."라는 알림을 그리고 질문을 막습니다. 위젯 테스트 페이지에는 열 사이트가 없다는 안내가 뜹니다.

먼저 위젯 관리 화면에 들어갈 운영자 계정이 필요합니다. 계정은 아래 "관리 화면에 닿기"에서 만들고, 위젯 관리 화면의 주소는 그 아래 "위젯 관리 화면용 포트"에 있습니다. 두 포트는 같은 이름으로 여십시오. 차례는 이렇습니다.

1. `https://<이름>:8444/`를 열어 운영자 계정으로 로그인합니다.
2. 사이트 목록에서 "사이트 등록"을 누릅니다.
3. 양식의 칸을 채웁니다. 칸마다 아래 설명이 있습니다.
4. 저장하면 목록에 사이트가 서고, 위젯 테스트 페이지를 새로 열면 그 사이트의 위젯이 뜹니다. 사이트 고르는 칸은 열린 사이트가 둘 이상일 때만 보입니다.

양식의 칸입니다.

- 사이트 이름(필수): 영문 소문자로 시작하고 소문자, 숫자, 하이픈만 쓰며 2~63자입니다. 위젯이 이 이름으로 설정을 받아 가므로 등록한 뒤에는 바꿀 수 없습니다. 바꾸려면 새 이름으로 등록하고 옛 사이트를 지웁니다.
- 에이전트: 위젯이 열 에이전트입니다. `site/sites.toml`의 `agents`에 든 것 하나입니다. 틀의 `calc`는 이미지에 든 예시 에이전트이니 운영자의 에이전트로 바꾸십시오.
- 위젯의 이름: 위젯 위쪽 띠에 그려지는 제목입니다. 위젯 테스트 페이지의 셀렉트에는 "위젯의 이름 (사이트 이름)" 꼴로 보입니다.
- 소개 한 줄, 입력창 안내 문구, 예시 질문, 문의 링크(선택): 위젯에 그려지는 글입니다.
- 색 테마와 처음 밝기(선택): 테마는 `guncheong`, `nokcheong`, `jacho`, `jjokbit` 가운데 하나이고, 밝기는 밝게와 어둡게 가운데 고릅니다.
- 고지의 짧은 줄(선택): 입력창 아래에 서는 한 줄입니다. 비워 두면 줄의 글은 없고, 고지 전문이 있으면 "고지 전문" 단추만 섭니다. 기본으로 쓸 글은 `AI가 쓴 답입니다. 중요한 내용은 출처의 문서에서 확인하세요.`입니다. 새 사이트를 등록하는 화면은 이 글과 아래 전문을 처음부터 채워 둡니다. 저장하기 전에 고치거나 지울 수 있습니다. 다만 위젯 테스트 페이지에 담는 사이트는 전문을 비우면 저장되지 않습니다.
- 고지 전문: 질문하기 전에 위젯이 보여 주는 글입니다. 문단은 빈 줄로 가릅니다. 비어 있으면 위젯이 고지 확인 덮개를 세우지 못해 질문을 막습니다. 기본으로 쓸 글은 아래와 같습니다. 셋째 문단은 익명 식별자 쿠키(30일)를 알리는 문장입니다. 자기 글로 바꿀 때는 이 쿠키 문장을 글 끝에 직접 덧붙이십시오. 서버가 더는 덧붙이지 않습니다. 고지를 고쳐도 이미 확인한 브라우저는 다시 확인받지 않습니다. 기록하는 것이나 데이터를 보내는 곳이 달라지는 고침이면 방문자에게 다른 길로 알려야 합니다.

```text
이 위젯의 답은 AI가 문서를 찾아 쓴 것이라 틀릴 수 있습니다. 참고로만 쓰고 최종 판단은 사람이 해야 합니다.

이 위젯에서 보낸 질문과 받은 출력은 기록되고, 출력을 만들기 위해 모델 API로 보내집니다.

이 브라우저를 알아보기 위해 익명 식별자를 쿠키로 둡니다. 쿠키는 마지막으로 질문한 뒤 30일 동안 남습니다.

로그인하면 질문이 로그인한 계정과 함께 기록됩니다.

이름, 연락처, 주민등록번호 같은 개인정보를 질문에 넣지 마세요.
```

위젯 테스트 페이지에 담을 사이트는 아래 칸도 채웁니다.

- 위젯 테스트 페이지에 담는다(체크): 체크하지 않으면 위젯 테스트 페이지의 셀렉트에 나오지 않습니다. 위젯만 쓰는 사이트는 체크하지 않아도 됩니다.
- 발급자(담을 때 필수): 사이트를 가리키는 주소 꼴의 이름(`https://www.example.com`)입니다. `site/sites.toml`에서 그 사이트를 고르는 열쇠(`issuer`)와 같은 값이어야 합니다.
- 신원 확인 방식(담을 때 필수): 익명, 로그인, 둘 다 가운데 고릅니다.
- 로그인 서버(로그인이나 둘 다를 고를 때): 등록해 둔 로그인 서버 가운데 하나를 고릅니다. 고르지 않으면 저장은 되지만 위젯 테스트 페이지가 그 사이트를 열지 않습니다(아래 "로그인 서버 등록하기").
- 보고서 링크(선택): 있으면 위젯 테스트 페이지가 평가 보고서 링크를 그립니다.

저장한 설정이 프록시를 거쳐 위젯에 닿는 모양은 아래 명령으로 봅니다. 이 설정에는 비밀이 없습니다.

```bash
curl -sS https://agent.example.com/widget-settings/main
```

사이트 이름을 `main`이 아닌 것으로 등록했다면 주소 끝을 그 이름으로 바꿉니다.

**위젯 테스트 페이지가 사이트를 열지 않을 때.** 위젯 테스트 페이지는 담을 사이트마다 위젯 관리 화면의 값과 사이트 파일(`site/sites.toml`), 위젯 테스트 페이지의 설정(`portal/portal.toml`)이 맞는지 요청마다 견주고, 맞지 않는 사이트와 로그인을 받는데 로그인 서버를 고르지 않은 사이트는 목록에서 뺍니다. 열림과 닫힘이 바뀔 때마다 위젯 테스트 페이지의 기록에 한 줄이 한 번 남습니다.

```bash
docker compose logs portal
```

```text
위젯 테스트 페이지 사이트 main: 열린다
위젯 테스트 페이지 사이트 main: 열리지 않는다(origin_not_allowed)
```

닫힌 까닭은 넷입니다.

- `issuer_not_in_site_file`: 위젯 관리 화면에 적은 발급자를 가진 사이트가 사이트 파일에 없습니다. 두 곳의 발급자를 같게 맞춥니다.
- `origin_not_allowed`: 위젯 테스트 페이지의 공개 출처(`portal/portal.toml`의 `public_origin`)가 그 사이트의 `allowed_origins`에 없습니다.
- `key_mismatch`: `portal/portal.toml`의 `kid`가 그 사이트의 공개 키에 없거나, 공개 키가 위젯 테스트 페이지의 개인 키에서 난 공개 키와 다릅니다.
- `login_server_missing`: 신원 확인 방식이 "로그인"이나 "둘 다"인데 로그인 서버를 고르지 않았습니다. 위젯 관리 화면에서 그 사이트의 "위젯 테스트 페이지" 탭 "로그인 서버" 칸에서 고르거나(등록한 것이 없으면 "로그인 서버" 화면에서 먼저 등록합니다), 신원 확인 방식을 "익명"으로 바꿉니다.

같은 판정을 위젯 관리 화면도 보입니다. 위젯 관리 서버가 운영자에게 답할 때마다 위젯 테스트 페이지 서버의 안쪽 길(`/internal/site-openness`)에 사이트가 열리는지 묻고, 사이트 목록의 "열리지 않음"과 표 위의 알림, 사이트 화면 머리 아래의 알림이 그 답입니다. 알림은 까닭마다 고치는 법을 한 줄씩 적습니다. 이 안쪽 길은 위젯 관리 서버가 같은 네트워크 안에서만 부르고(compose의 `WIDGET_ADMIN_PORTAL_URL`), 방문자용 포트로는 나가지 않습니다. 위젯 테스트 페이지가 2초 안에 답하지 않거나, 닿지 못하거나, 알아볼 수 없는 답을 주거나, 주소가 없으면 사이트 목록 위에 "위젯 테스트 페이지가 답하지 않아 사이트가 열리는지 확인하지 못했다."라는 알림이 서고(이 확인하지 못했다는 알림은 사이트 화면에는 두지 않습니다. 열리지 않는 사이트의 경고는 앞서 적은 대로 사이트 화면에도 섭니다), 사이트 저장과 위젯 설정은 그대로 됩니다. 이 알림은 위젯 테스트 페이지에 담은 사이트가 하나 이상일 때만 섭니다. 담은 사이트가 없으면 물을 것이 없어 주소가 없어도 서지 않습니다. `widget-admin` 서비스의 `environment:`를 자기 파일(`compose.override.yaml`이나 고쳐 쓴 `compose.yaml`)에서 다시 적었다면 `WIDGET_ADMIN_PORTAL_URL: http://portal:3000` 한 줄이 남아 있는지 보십시오. 빠졌으면 담은 사이트가 있는 한 이 알림이 늘 섭니다. 사이트 파일이나 위젯 테스트 페이지 설정을 고친 뒤에는 아래 5절의 명령으로 `portal`을 다시 띄워야 이 알림이 걷힙니다. 위젯 테스트 페이지는 사이트 파일과 개인 키를 뜰 때 한 번 읽기 때문입니다.

위젯 관리 서버가 2초 안에 답하지 않으면 위젯 테스트 페이지는 사이트 목록을 받지 못한 것으로 보고, 사이트 화면 대신 "위젯 관리 서버에 닿지 못했다"는 경고와 "다시 확인" 단추를 보입니다. 서버가 다시 뜬 뒤 단추를 누르면 사이트 화면이 열립니다.

### 로그인 서버 등록하기

로그인한 사람의 질문을 위젯 테스트 페이지에서 받으려면, 회사의 로그인 서버(OIDC)를 위젯 관리 화면에 이름 붙여 등록해 두고 사이트마다 그 가운데 하나를 고릅니다. 익명으로만 받는 사이트에는 필요 없습니다.

**미리 맞출 것.** 위젯 테스트 페이지의 공개 주소(`portal/portal.toml`의 `public_origin`)는 `https://`로 시작해야 사이트의 로그인 주소로 저장됩니다. 자기 PC에서 시험할 때 쓰는 `http://localhost`와 `.localhost`로 끝나는 이름은 됩니다. 위젯 테스트 페이지 서버가 켜져 있어야 등록할 수 있습니다. 비밀 값을 그 서버가 암호화하기 때문입니다.

차례는 이렇습니다.

1. `https://<이름>:8444/`에 로그인하고 "로그인 서버"에서 "로그인 서버 등록"을 누릅니다.
2. "이름" 칸에 이 로그인 서버를 부를 이름을 적습니다(영문 소문자로 시작하고 소문자, 숫자, 하이픈만 쓰며 2~63자입니다). 적으면 "회사 로그인 서버에 등록할 주소" 상자에 주소가 나옵니다.
3. 상자의 주소를 회사의 로그인 서버 담당자에게 전해 등록해 달라고 합니다. 늘 "로그인을 마치고 돌아오는 주소 (Redirect URI)"가 나오고, "나머지 설정"의 로그아웃을 "로그인 서버에서도 함께"로 고르면 "로그아웃하고 돌아오는 주소 (Post-logout Redirect URI)"가 하나 더 나옵니다. 글자 하나까지 같아야 합니다.
4. 담당자에게서 값 셋을 받아 적습니다. "로그인 서버 주소 (Issuer)", "클라이언트 식별자 (Client ID)", "비밀 값 (Client Secret)"입니다. 로그인 서버 주소는 `https://`로 시작하고, 그 서버가 알리는 글자 그대로 적습니다(끝의 `/`까지). 비밀 값은 암호화해 저장하고 다시 보여 주지 않습니다. 그 서버가 비밀 값을 요청의 본문으로 받는다면(`client_secret_post`) "나머지 설정"의 "비밀 값을 보내는 방법"도 바꿉니다.
5. "등록"을 누릅니다. 목록의 "비밀 값"이 "설정됨"이면 위젯 테스트 페이지 서버가 저장해 둔 값을 풀 수 있다는 뜻입니다. "다시 넣어야 함"은 위젯 테스트 페이지의 서명 키가 바뀐 것이고, "확인하지 못함"은 그 서버가 답하지 않는 것입니다. 저장할 때 로그인 서버에 닿는지는 보지 않으므로, "설정됨"은 주소나 값이 맞다는 뜻이 아닙니다.
6. 사이트 화면의 "위젯 테스트 페이지" 탭에서 신원 확인 방식을 "로그인"이나 "둘 다"로 두고 "로그인 서버" 칸에서 고른 뒤 저장합니다. 고르면 "로그인과 로그아웃" 탭의 로그인 주소와 로그아웃 주소 가운데 비어 있는 것(앞서 고른 로그인 서버의 주소가 든 칸 포함)이 채워집니다. 로그아웃 주소를 채울 때는 "로그아웃을 부르는 방법"도 로그인 서버의 설정에 맞춰 줍니다. 화면이 주소를 채우지 못하는 때에는 "로그인 서버" 칸 아래에 까닭이 나옵니다. 함께 로그아웃도 회사의 로그인이 서는 판부터 됩니다. 로그인 서버의 로그아웃을 "로그인 서버에서도 함께"로 뒀다면, 그때 사이트의 로그아웃 주소가 `<공개 주소>/portal/logout/<로그인 서버 이름>`이고 "로그아웃을 부르는 방법"이 "새 창으로 열기"여야 함께 로그아웃됩니다. 로그아웃 주소를 직접 적어 뒀거나, 사이트에서 고른 뒤에 로그인 서버의 로그아웃 설정을 바꿨으면 그 두 칸을 직접 확인하십시오.
7. 실제로 로그인해 확인합니다. 위젯 테스트 페이지(`https://<이름>/`)에 운영자 계정으로 들어와 그 사이트를 고르면 위젯에 로그인 단추가 섭니다. "로그인" 사이트(로그인한 사람의 질문만 받는 사이트)는 로그인하기 전에는 질문할 수 없고, "둘 다" 사이트는 익명으로도 질문할 수 있습니다. 단추를 누르면 새 창에 회사의 로그인 화면이 뜨고, 로그인을 마치면 창이 닫히며 위젯에 이름이 보입니다. 고지를 아직 확인하지 않았으면 확인한 뒤 질문합니다. 로그인 서버에서 돌아온 뒤에 로그인하지 못하면 새 창이나 위젯이 까닭을 알립니다.

**운영자 계정과 로그인 서버의 한계.**

- 운영자 계정은 믿는 사람에게만 주십시오. 자기가 띄운 로그인 서버를 등록하거나, "나머지 설정"의 "사람을 구별하는 값의 이름"을 사람이 스스로 고칠 수 있는 값으로 바꾸면 다른 사람의 식별자로 질문을 남길 수 있습니다. 막지 않고, 바꾼 기록에 계정과 바꾼 칸이 남습니다.
- 쓰던 사이트의 로그인 서버를 다른 조직의 것으로 바꾸지 마십시오. 로그인한 사람은 사이트의 발급자와 사람을 구별하는 값으로 가리므로, 다른 조직의 사람이 같은 값을 가지면 같은 사람으로 기록됩니다.
- 위젯 테스트 페이지 서버는 적은 로그인 서버 주소로 요청을 보냅니다. 사설 주소를 막지 않으므로, 사내의 다른 주소를 적으면 그 서버가 그 주소를 부르게 됩니다.
- 그 로그인 서버를 아직 쓰지 않던 사이트(다른 로그인 서버를 쓰던 사이트와 새로 등록하는 사이트 포함)의 화면에서 그것을 골라 두고 저장하기 전에, 다른 운영자가 그 이름을 바꾸거나 지운 뒤 옛 이름으로 다른 것을 등록하면, 앞 운영자의 저장은 새 것을 가리킵니다. 여럿이 함께 고칠 때는 저장한 뒤 로그인 서버 화면의 "쓰는 사이트"를 확인하십시오.

### 로그인 유지 시간

로그인이 유지되는 시간은 `serve`가 읽는 환경 변수 셋이 정합니다. 단위는 분이고, 값은 앞뒤에 공백이 없는 십진 정수입니다. `.env`에 넣지 않으면 기본값입니다.

| 환경 변수 | 뜻 | 범위(분) | 기본값(분) |
|---|---|---|---|
| `AGENT_OS_LOGIN_TOKEN_MINUTES` | 짧은 로그인 증표의 수명 | 1~15 | 5 |
| `AGENT_OS_LOGIN_IDLE_MINUTES` | 쉬는 시간. 갱신 없이 이만큼 지나면 로그인이 끝납니다 | 5~1440 | 30 |
| `AGENT_OS_LOGIN_TOTAL_MINUTES` | 총 시간. 로그인한 때부터 이만큼 지나면 로그인이 끝납니다 | 쉬는 시간~43200 | 480 |

짧은 로그인 증표의 수명은 쉬는 시간보다 짧아야 합니다. 값이 정수가 아니거나 범위를 벗어나거나 이 규칙을 어기면 `serve`가 뜨지 않고, 변수 이름과 받은 값과 범위를 적은 글을 찍은 뒤 종료 코드 2로 끝납니다(13절). 값이 빈 변수는 없는 것과 같이 기본값으로 읽습니다. 쉬는 시간을 총 시간의 기본값(480분)보다 길게 잡으려면 총 시간도 함께 올려야 합니다. 총 시간은 쉬는 시간 이상이어야 하는데, 총 시간을 비워 두면 기본값 480이 그보다 작아져 `serve`가 뜨지 않기 때문입니다.

### 로그인 기록의 주소

로그인 기록에는 프록시가 본 접속 주소가 남습니다. 프록시가 `X-Forwarded-For`를 받은 값에 덧붙이지 않고 그 주소 하나로 덮어쓰기 때문입니다. 한계가 둘 있습니다.

- 서버의 `127.0.0.1:3000`으로 바로 들어온 요청은 프록시를 거치지 않으므로, `X-Forwarded-For`를 보내는 사람이 기록의 주소를 지어낼 수 있습니다. 서버에 들어올 수 있는 사람만 닿는 길이고 이 길에도 로그인이 걸려 있습니다.
- Docker Desktop에서는 모든 접속 주소가 도커의 관문 주소 하나로 보입니다.

### 접속 기록과 로그인 주소

회사의 로그인을 마치고 돌아오는 주소의 `?` 뒤에는 로그인 서버가 내주는 일회용 인가 코드가 실립니다. 묶음의 프록시는 로그인 서버에서 돌아오는 그 주소(`/portal/login/` 아래)를 접속 기록(`docker compose logs proxy`)에 적을 때 `?` 앞까지만 남깁니다. 그래도 인가 코드가 기록에 남을 수 있는 자리가 있습니다.

- 묶음의 프록시 앞에 다른 프록시나 부하 분산기를 두면, 그 기록에는 로그인 주소의 `?` 뒤가 남을 수 있습니다. 그 기록은 그 장치의 설정에서 맞춰야 합니다.
- 프록시의 오류 기록에는 그 주소가 `?` 뒤까지 남을 수 있습니다. 위젯 테스트 페이지가 답하지 않는 동안 돌아온 요청이 그런 예입니다. 오류 기록도 `docker compose logs proxy`에 섞여 나오므로, 그 출력을 남에게 보내기 전에 확인하십시오.
- 접속 기록에도 남는 경우가 있습니다. 다른 요청의 `Referer` 머리에 로그인 주소가 실렸을 때와, 너무 길어 거절된 요청의 주소가 다르게 적혔을 때(`//`처럼 겹친 `/`, 글자를 `%6C`처럼 바꿔 적은 것, `https://`로 시작하는 전체 주소)입니다.

### 띄우기가 끊겼을 때

`up`이 도는 동안 Docker나 서버가 다시 켜지면 `up`이 1로 끝나고, `migrate`나 `serve`나 `worker`(위젯 쪽은 `widget-admin-migrate`나 `widget-admin`)가 만들어지기만 한 채(`Created`) 남을 수 있습니다. Docker는 다시 켜질 때 그런 컨테이너를 띄우지 않습니다. 아래 명령을 다시 치면 됩니다.

```bash
docker compose up -d --wait
```

처음 띄우는 `up`이 데이터베이스를 만드는 도중에 전원이 끊기면 데이터베이스가 반쯤 만들어진 채 남을 수 있습니다. 그 뒤로는 `up`을 다시 쳐도 `migrate`(위젯 쪽은 `widget-admin-migrate`)가 데이터베이스가 접속을 허락하지 않았다는 글이나 데이터베이스가 없다는 글로 멈추거나, `docker compose logs postgres`(위젯 쪽은 `docker compose logs widget-admin-postgres`)가 `could not open file "global/pg_filenode.map"`을 되풀이합니다. 이때는 아직 담긴 데이터가 없으므로 데이터베이스의 볼륨을 지우고 다시 띄웁니다. 어느 볼륨인지는 멈춘 글이 찍힌 컨테이너로 가릅니다. `migrate`의 기록이면 `agent-os_database`이고 `widget-admin-migrate`의 기록이면 `agent-os_widget-database`입니다. 둘 다 반쯤 만들어졌다면 둘 다 지웁니다.

```bash
docker compose down
docker volume rm agent-os_database
docker volume rm agent-os_widget-database
docker compose up -d --wait
```

위 두 `docker volume rm` 가운데 멈춘 글이 가리킨 쪽만 칩니다. 이 길은 처음 띄우기가 한 번도 끝나지 않은 배치에만 쓰십시오. 한 번이라도 뜬 데이터베이스는 전원이 끊겨도 다음에 뜰 때 스스로 복구하며, 그 볼륨을 지우면 데이터를 모두 잃습니다. `docker compose down -v`는 플러그인 폴더와 기록 폴더의 볼륨까지 지우므로 쓰지 않습니다.

## 5. 설정을 고친 뒤

설정을 고친 뒤 서비스를 다시 띄울 때는 `docker compose restart`가 아니라 `docker compose up -d`를 칩니다. `up -d`는 설정이 바뀐 컨테이너만 다시 만들고 나머지는 그대로 둡니다. `restart`는 데이터베이스가 준비되기를 기다리지 않고 모든 컨테이너를 한꺼번에 다시 띄웁니다. `docker stop`이나 `docker kill`로 멈춘 PostgreSQL 컨테이너는 저절로 다시 뜨지 않으므로 이때도 `docker compose up -d`로 띄웁니다.

### 사이트 파일이나 위젯 테스트 페이지 설정을 고쳤을 때

위젯은 뜰 때 사이트 파일을 읽어 허용 출처와 요청 글자 수 상한을 받고, `serve`와 위젯 테스트 페이지도 그 파일을 읽습니다. 고친 뒤에는 세 컨테이너를 다시 띄웁니다.

```bash
docker compose restart serve widget portal
```

위젯 관리 화면의 "위젯 테스트 페이지가 열지 않는 사이트가 있다" 알림은 `portal`이 다시 뜬 뒤 화면을 새로 열면 사라집니다. 위젯 관리 서버는 사이트 파일을 읽지 않고 물을 때마다 `portal`의 판정을 받으므로, 위젯 관리 서버는 다시 띄우지 않아도 됩니다.

위젯이 다시 뜨는 몇 초 동안은 위젯이 응답하지 않아 프록시가 502로 답할 수 있습니다. 재 본 PC에서는 위의 명령을 치고 프록시를 거쳐 새 값이 나가기까지 다섯 번 재어 1.6초에서 7.9초가 걸렸고, 그동안 프록시에서 위젯이 응답하지 않은 구간은 0초에서 6.3초였습니다. 서버의 사양에 따라 더 걸릴 수 있습니다. 이미 위젯을 열어 둔 화면은 새로 고쳐야 새 값을 받습니다. 고친 허용 출처가 듣지 않을 때는 이 세 컨테이너를 다시 띄웠는지 먼저 보십시오.

### 컨테이너를 다시 만들거나 판을 올린 직후

컨테이너 하나를 다시 만들거나 판을 올린 직후 약 10초 동안은 그 컨테이너로 가는 요청이 매달리거나 502로 끝날 수 있습니다. 프록시가 새 주소를 다시 찾는 시간입니다. 프록시를 다시 시작할 필요는 없습니다.

## 6. 프록시 설정을 고칠 때

프록시 설정은 `proxy/` 폴더째 컨테이너에 읽기 전용으로 얹혀 있어서, 호스트에서 파일을 고치면(편집기의 저장이나 `sed -i`도 같습니다) 컨테이너에 보입니다. 고친 뒤에는 먼저 문법을 보고, 이상이 없을 때만 다시 읽힙니다.

```bash
docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -t
docker compose exec proxy nginx -c /etc/agent-os/proxy/nginx.conf -s reload
```

설정이 깨져 있으면 첫 명령이 종료 1로 끝나고, 둘째 명령을 쳐도 옛 설정이 계속 답합니다. 인증서나 키 파일을 바꾼 뒤에도 같은 두 명령을 칩니다.

## 7. 고치지 말 것

`compose.yaml`은 고치지 않습니다. 특히 아래 셋입니다.

- `ports`: 밖에 열리는 것은 프록시의 443과 80, 프록시의 관리 화면용 8443, 프록시의 위젯 관리 화면용 8444, 서버의 `127.0.0.1`에만 열리는 관리 화면의 3000, 다섯뿐입니다. 관리 화면용 8443과 위젯 관리 화면용 8444는 `compose.yaml`의 줄을 고치지 않고 `.env`의 `AGENT_OS_ADMIN_ADDRESS`와 `AGENT_OS_ADMIN_PORT`, `AGENT_OS_WIDGET_ADMIN_ADDRESS`와 `AGENT_OS_WIDGET_ADMIN_PORT` 설정으로 바꾸거나 닫습니다(4절). 아래 경고는 443과 80과 3000에 걸립니다.
  - `serve`나 관리 화면의 3000을 호스트의 모든 주소에 발행하면 프록시와 TLS를 거치지 않는 길이 암호화 없이 인터넷에 열립니다. 로그인이 걸려 있어도 비밀번호가 암호화 없이 오갑니다.
  - https를 443이 아닌 호스트 포트로 발행하면 80의 넘김이 닿지 않는 443을 가리킵니다.
  - 프록시의 `0.0.0.0:`을 지우면 Docker의 기본 설정(userland-proxy를 켬)에서 IPv6로 온 방문자가 모두 안쪽 게이트웨이 주소 하나로 보입니다. 그러면 토큰 끝점의 요청 한도(접속 주소마다 분당 30번)를 IPv6 방문자 전체가 함께 씁니다.
  - PostgreSQL 둘(`postgres`, `widget-admin-postgres`)과 위젯 관리 서버(`widget-admin`)와 위젯 관리 화면(`widget-admin-ui`)은 어느 주소에도 발행하지 않습니다. PostgreSQL을 발행하면 데이터베이스가 비밀번호 하나로 서버 밖에 열립니다. 위젯 관리 서버는 프록시가 `/widget-settings/` 경로만 넘기고, 발행하면 그 밖의 경로가 프록시를 거치지 않고 열립니다.
- `user:`: 우리 이미지 여섯(`serve`, `admin`, `widget`, `portal`, `widget-admin`, `widget-admin-ui`)과 `worker`, `migrate`, `widget-admin-migrate`에는 더하지 않습니다. 이미지가 정한 사용자(uid 10001)로 돌아야 합니다. 프록시에 이미 적힌 `user:`도 바꾸지 않습니다. passwd 항목이 없는 uid로 띄우면 `serve`가 시작할 때 `KeyError: 'getpwuid(): uid not found'`로 끝납니다. PostgreSQL 둘에 적힌 `user: "999:999"`도 바꾸지 않습니다. 데이터베이스의 데이터 폴더가 처음 띄울 때 그 uid의 소유로 만들어지므로, 바꾸면 PostgreSQL이 자기 데이터 폴더를 읽지 못합니다.
- 안쪽 네트워크의 IPv6: 켜지 않습니다. 443과 80이 IPv4에만 열려야 접속 주소별 요청 한도가 맞게 섭니다. 관리 화면용 8443과 위젯 관리 화면용 8444도 같은 식으로 IPv4 주소에만 엽니다.

## 8. 데이터를 담는 볼륨

플러그인 폴더(`/app/plugins`)와 기록 폴더(`/data/traces`)는 compose가 만드는 이름 있는 볼륨(`agent-os_plugins`, `agent-os_traces`)입니다. 판을 바꿔도 운영자가 설치한 플러그인과 기록이 남습니다.

데이터베이스의 데이터는 이름 있는 볼륨 `agent-os_database`에 듭니다. 위젯 설정은 위젯 쪽 데이터베이스가 따로 들고, 그 볼륨은 `agent-os_widget-database`입니다. 두 볼륨 모두 판을 바꾸거나 `docker compose down` 뒤에 다시 띄워도 남습니다. 데이터베이스를 백업하고 복원하는 절차는 아래 "백업과 복원"에 있습니다.

- 플러그인 볼륨은 처음 붙을 때만 이미지 안의 예시 플러그인으로 채워집니다. 판을 올려도 이미 붙은 볼륨은 새 이미지의 예시 플러그인으로 갱신되지 않고, 운영자가 켜고 끈 상태와 설치한 플러그인이 보존됩니다. 새 판의 예시 플러그인이 필요하면 아래 "새 판의 예시 플러그인 받기"를 따릅니다.
- 인터넷이 막힌 서버에서는 운영자가 `npx`로 띄우는 MCP 서버가 서지 않습니다. `npx`가 인터넷의 레지스트리에 묻다 실패하기 때문입니다. 이미지에 미리 설치된 예시 MCP 서버는 인터넷 없이 돕니다.

### 백업과 복원

백업은 두 쪽으로 나뉘고, 쪽마다 그 쪽의 서버가 만들어 그 쪽만의 볼륨에 둡니다.

| 쪽 | 서버 | 백업에 드는 것 | 백업이 쌓이는 볼륨 |
|---|---|---|---|
| Agent OS | `serve` | 데이터베이스, 플러그인 폴더, 기록 폴더 | `agent-os_backups` |
| 위젯 | `widget-admin` | 위젯 쪽 데이터베이스(위젯 설정) | `agent-os_widget-backups` |

백업 하나는 파일 하나(`<이름>.tar`)입니다. 운영자가 채운 설정 파일(`.env`, 인증서, 위젯 테스트 페이지의 개인 키(`portal/keys/portal.pem`), 사이트 파일, 프록시 설정)은 백업에 들지 않습니다. 개인 키를 잃으면 복원해도 로그인 서버의 비밀 값을 풀지 못합니다. 그 파일들은 묶음을 푼 폴더에 있으므로 폴더째 따로 보관하십시오. 데이터베이스의 계정과 비밀번호도 백업에 들지 않으므로, 복원한 서버의 데이터베이스 비밀번호는 그 서버의 `.env`에 적힌 값 그대로입니다. 백업은 비밀로 다룹니다. Agent OS 쪽 백업에는 계정의 비밀번호 해시와 로그인 서명 키가 들어 있습니다.

묶음을 푼 폴더에서 칩니다. 아래 `<이름>`은 `backup create`가 `백업을 만들었다: <이름>`으로 찍은 값입니다. `backup list`로도 봅니다.

**백업 만들기**

```bash
docker compose run --rm --no-deps -T serve agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups
docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups
```

서버가 떠 있어도 돕니다. 다만 도는 중에 데이터가 바뀌면 두 백업이 서로 어긋날 수 있어서, 판을 올리거나 새 서버로 옮기기 전에는 서버와 `worker`를 먼저 멈춥니다(`docker compose stop serve worker widget-admin`). `compose.yaml`에 `worker` 서비스가 없으면(`worker`가 들기 전의 것이면) 이 안내의 멈추는 명령에서 `worker`를 빼고 칩니다. 다른 백업이나 복원이 도는 중이면 명령이 "다른 백업이나 복원이 도는 중이다."를 찍고 1로 끝납니다. 목록은 아래로 봅니다.

```bash
docker compose run --rm --no-deps -T serve agent-os backup list --backups /data/backups
docker compose run --rm --no-deps -T widget-admin widget-admin backup list --backups /data/backups
```

**서버 밖으로 꺼내기**

백업 볼륨은 서버 컨테이너 안에만 있으므로, 새 서버로 옮기거나 판을 올리기 전에는 호스트로 꺼내 둡니다. 서버가 멈춰 있어도 됩니다. 다만 `docker compose cp`는 컨테이너가 있어야 하므로 `docker compose down`으로 컨테이너를 지운 뒤에는 꺼낼 수 없습니다. 서버는 `stop`으로만 멈추고, 꺼낸 뒤에 `down`을 칩니다.

```bash
mkdir -p -m 700 <호스트 폴더>
docker compose cp serve:/data/backups/<이름>.tar <호스트 폴더>
docker compose cp widget-admin:/data/backups/<이름>.tar <호스트 폴더>
chmod 600 <호스트 폴더>/<이름>.tar
```

꺼낸 파일은 읽기 권한이 열린 상태(644)로 나오므로 마지막 줄로 닫습니다. 첫 줄은 폴더를 새로 만들 때 소유자만 들어가게(700) 만들어, 파일이 닫히기 전에도 다른 사용자가 읽지 못하게 합니다. 이미 있는 폴더에는 첫 줄이 권한을 바꾸지 않으므로 그 폴더의 권한을 직접 확인하십시오. 꺼낸 파일은 백업과 같은 비밀입니다. 다른 사용자가 읽지 못하는 곳에 두십시오.

**복원하기**

복원은 지금 데이터를 백업의 데이터로 덮습니다. 지금 데이터를 남기려면 복원하기 전에 위 "백업 만들기"의 명령으로 백업을 하나 더 만들어 꺼내 둡니다. 서버 둘과 `worker`를 멈추고 데이터베이스만 띄운 채 칩니다. 복원이 성공으로 끝나기 전에는 서버와 `worker`를 띄우지 않습니다. `worker`가 떠 있으면 Agent OS 쪽 복원은 `서버나 worker가 떠 있거나 백업이나 복원이 도는 중이다. 서버와 worker를 멈춘 뒤 다시 친다.`를 찍고 아무것도 바꾸지 않은 채 1로 끝납니다.

```bash
docker compose stop serve worker widget-admin
docker compose up -d --wait --wait-timeout 600 postgres widget-admin-postgres
docker compose run --rm --no-deps serve agent-os backup restore <이름> --plugins-root /app/plugins --traces /data/traces --backups /data/backups
docker compose run --rm --no-deps widget-admin widget-admin backup restore <이름> --backups /data/backups
```

복원 명령은 무엇이 사라지는지 보여 주고 `계속하려면 y를 친다 [y/N]: `을 묻습니다. `y`를 치면 `복원했다: <이름>`을 찍고 0으로 끝납니다. 이 질문은 터미널에서만 뜹니다. 위 명령처럼 `-T`를 주지 않고 터미널에서 칩니다. 스크립트에서 치려면 `-T`와 `--yes`를 함께 줍니다. `-T`만 주고 `--yes`가 없으면 묻지 않고 `복원하지 않았다: 터미널이 아니다. 확인 없이 덮으려면 --yes를 준다.`를 찍고 1로 끝납니다.

```bash
docker compose run --rm --no-deps -T serve agent-os backup restore <이름> --yes --plugins-root /app/plugins --traces /data/traces --backups /data/backups
docker compose run --rm --no-deps -T widget-admin widget-admin backup restore <이름> --yes --backups /data/backups
```

복원이 0이 아닌 코드로 끝나면 서버를 띄우지 않고 같은 백업으로 다시 칩니다. 두 쪽이 모두 `복원했다`로 끝난 뒤에 서버를 띄웁니다.

```bash
docker compose up -d --wait --wait-timeout 600
```

복원한 서버에서는 백업을 만든 때 살아 있던 로그인 가운데 접근 쿠키가 기한 안인 것은 다시 통합니다. 백업을 만든 뒤에 화면의 로그인 갱신을 한 브라우저는 갱신 번호가 바뀌어 복원한 데이터베이스에 그 번호가 없으므로, 다시 로그인해야 할 수 있습니다. 백업이 샜을 수 있거나 옛 서명 키로 만든 로그인 쿠키를 끊고 싶으면, 서버를 띄운 뒤 복원한 서버에서 `docker compose exec -T serve agent-os operator rotate-key`를 칩니다. 그 명령은 로그인 쿠키의 서명 키를 새로 바꿉니다. 도는 `serve`가 10초 안에 새 키를 쓰고, 그 뒤에는 옛 키로 서명한 쿠키로 보낸 요청이 `401`로 끝납니다. 쓰던 사용자는 화면의 로그인 갱신으로 이어 가거나 다시 로그인합니다. 이 명령은 쿠키의 서명 키만 바꾸므로, 갱신으로 이어지는 로그인까지 끊는 명령은 아닙니다.

**백업 파일을 다른 배치에 넣기**

새 서버에는 백업 볼륨이 비어 있습니다. 꺼내 둔 파일을 표준 입력으로 흘려 넣습니다. 쪽마다 한 줄이고, 서버를 띄우지 않은 채 칩니다.

```bash
docker compose run --rm --no-deps -T --entrypoint sh serve -c 'set -C; cat > /data/backups/<이름>.tar' < <파일>
docker compose run --rm --no-deps -T --entrypoint sh widget-admin -c 'set -C; cat > /data/backups/<이름>.tar' < <파일>
```

`set -C`는 같은 이름의 파일이 이미 있으면 그 파일을 비우지 않고 넣기를 실패로 끝냅니다. `cannot create …: File exists`가 보이면 같은 이름의 백업이 이미 있다는 뜻이니 그 백업을 그대로 씁니다. 파일이 전송 도중 끊겨 반쯤 남았다면 같은 이름이 막혀 같은 오류가 납니다. 그 파일을 지우고 다시 넣습니다.

```bash
docker compose run --rm --no-deps -T --entrypoint rm serve /data/backups/<이름>.tar
docker compose run --rm --no-deps -T --entrypoint rm widget-admin /data/backups/<이름>.tar
```

넣은 뒤에는 위 "복원하기"의 명령에 그 이름을 줍니다.

**정기 백업(위젯 쪽)**

Agent OS 쪽 정기 백업은 관리 화면의 백업 예약으로 겁니다. 위젯 쪽에는 화면이 없으므로 서버의 cron에 한 줄을 더합니다. root로 `crontab -e`를 쳐서 root의 crontab에 아래 줄을 붙입니다. 아래는 매일 03시에 백업을 만들고 가장 새 14개만 남기는 줄입니다.

```
0 3 * * * cd <묶음 폴더의 절대 경로> && docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups --keep 14 >> <로그 파일의 절대 경로> 2>&1
```

- cron은 셸의 환경 변수도 작업 폴더도 물려주지 않습니다. `cd`로 묶음 폴더에 먼저 들어가야 합니다. `cd` 없이 치면 홈 폴더에서 `compose.yaml`을 찾다가 `no configuration file provided: not found`로 끝납니다.
- `--keep <N>`(1 이상의 정수)은 새 백업을 만든 뒤, 명령으로 만든 성공한 백업 가운데 가장 새 N개만 남기고 오래된 것을 지웁니다(`오래된 백업을 지웠다: <이름>`이 찍힙니다). 밀려난 백업은 볼륨에서 없어지므로 남겨야 할 것은 먼저 서버 밖으로 꺼내 둡니다. 이 값을 주지 않으면 지우지 않아 백업이 볼륨에 계속 쌓입니다.
- 줄이 도는지는 로그 파일에 `백업을 만들었다: <이름>`이 찍히는지로 봅니다. 위 줄을 매분(`* * * * *`)으로 바꿔 한 분 뒤 로그를 보고 되돌려도 됩니다.
- 위젯 쪽 백업도 서버 밖으로 꺼내 두십시오(위 "서버 밖으로 꺼내기"). 볼륨에만 있는 백업은 서버를 잃으면 함께 잃습니다.

### 새 판의 예시 플러그인 받기

새 판의 이미지에는 그 판의 예시 플러그인이 `/usr/share/agent-os/plugins/<종류>` 아래에 들어 있습니다. 종류는 `agents`, `mcp`, `skills`, `models`입니다. 판을 올려도 이미 붙은 플러그인 볼륨은 갱신되지 않으므로, 필요한 예시 플러그인만 골라 받습니다. 어느 예시가 바뀌었는지는 그 판의 릴리스 노트의 "바뀐 예시 플러그인" 절에 있습니다.

목록은 종류마다 봅니다.

```bash
docker compose run --rm --no-deps -T --entrypoint ls serve /usr/share/agent-os/plugins/agents
```

받기는 아래 한 줄입니다. 받은 파일은 플러그인 볼륨의 다른 파일처럼 uid 10001의 소유가 됩니다.

```bash
docker compose run --rm --no-deps -T --entrypoint cp serve -r /usr/share/agent-os/plugins/agents/<이름> /app/plugins/agents/
```

그 이름이 플러그인 폴더에 이미 있으면 `cp -r`이 같은 이름의 파일을 새 판의 것으로 덮고, 운영자가 더한 다른 파일은 그대로 둡니다. 운영자가 고친 `plugin.toml` 같은 파일이 말없이 사라지므로, 먼저 호스트로 꺼내 두십시오. 그다음 새 판의 것으로 바꾸려면 옛 폴더를 지운 뒤 받습니다.

```bash
docker compose cp serve:/app/plugins/agents/<이름> <호스트 폴더>/<이름>.before
docker compose run --rm --no-deps -T --entrypoint rm serve -rf /app/plugins/agents/<이름>
docker compose run --rm --no-deps -T --entrypoint cp serve -r /usr/share/agent-os/plugins/agents/<이름> /app/plugins/agents/
```

릴리스 노트의 "바뀐 예시 플러그인" 절에 `rules.toml: 바뀜`이 오르면, 규칙 파일(`plugins/rules.toml`)의 새 판 것이 바뀌었다는 뜻입니다. 이 파일은 운영자가 고쳐 쓰므로 받지 않고, 새 판의 것을 이미지에서 읽어 지금의 `plugins/rules.toml`과 견줍니다.

```bash
docker compose run --rm --no-deps -T --entrypoint cat serve /usr/share/agent-os/plugins/rules.toml
```

### 이름 있는 볼륨 대신 호스트 폴더를 쓰려면

백업 같은 이유로 두 자리를 호스트의 폴더로 바꾸려면 `compose.yaml`을 고치지 않고 같은 폴더에 `compose.override.yaml`을 둡니다. 이 절은 플러그인 폴더와 기록 폴더만 다룹니다. 데이터베이스의 볼륨(`agent-os_database`, `agent-os_widget-database`)은 호스트 폴더로 바꾸지 마십시오. 이 절차는 처음 띄우기 전용입니다. 이미 띄워 쓰던 배포에서 바꾸면 이름 있는 볼륨에 든 설치한 플러그인과 기록이 서비스에서 보이지 않게 되고, 이 안내는 그 내용을 호스트 폴더로 옮기는 절차를 다루지 않습니다. 쓰던 배포에서는 바꾸지 마십시오. 띄우기 전에 아래 세 가지를 먼저 해야 합니다. 빠뜨리면 상태 확인은 `healthy`인데 플러그인을 끄고 켜는 요청과 실행이 500으로 끝납니다.

1. 이미지의 예시 플러그인을 호스트 폴더로 옮깁니다. 빈 폴더를 붙이면 기본 모델 플러그인이 없다며 `serve`가 시작에서 끝납니다.
2. 두 폴더의 소유를 `10001:10001`로 넘깁니다.
3. 폴더가 없는 채로 띄우지 않습니다. 없는 경로를 주면 Docker가 root 소유로 만들어 컨테이너가 쓰지 못합니다.

```bash
NS=$(grep '^AGENT_OS_NAMESPACE=' .env | cut -d= -f2)
VER=$(grep '^AGENT_OS_VERSION=' .env | cut -d= -f2)
mkdir -p data/plugins data/traces
docker run --rm --user 0 --entrypoint cp -v "$PWD/data/plugins:/dest" "$NS/agent-os-runtime:$VER" -a /app/plugins/. /dest/
sudo chown -R 10001:10001 data/plugins data/traces
```

```yaml
# compose.override.yaml
services:
  serve:
    volumes:
      - ./data/plugins:/app/plugins
      - ./data/traces:/data/traces
  worker:
    volumes:
      - ./data/plugins:/app/plugins:ro
      - ./data/traces:/data/traces
```

`worker`도 같은 두 폴더를 봐야 하므로 함께 적습니다. 빠뜨리면 `worker`는 이름 있는 볼륨을 읽어 설치한 플러그인을 찾지 못하고, 평가 실행의 기록이 서버에 보이지 않습니다. `serve`에 `extra_hosts`나 `environment` 같은 다른 것을 덮어썼다면 `worker`에도 똑같이 덮어씁니다. 평가는 `serve`와 같은 에이전트와 모델을 쓰기 때문입니다. `command`와 `ports`는 옮기지 마십시오. `worker`는 명령이 다르고 포트를 열지 않습니다. `serve`의 `command`에 실행 제한 시간(`--run-timeout`)을 더했다면 `worker`의 `command`도 아래처럼 전체를 적고 같은 값을 줍니다.

```yaml
  worker:
    command: [agent-os, worker, --plugins-root, /app/plugins, --traces, /data/traces, --backups, /data/backups, --run-timeout, "<초>"]
```

## 9. 인터넷이 막힌 서버로 이미지 옮기기

인터넷이 되는 PC에서 이미지를 받아 파일 하나로 저장하고, 그 파일을 서버로 옮겨 불러옵니다. 아래는 묶음을 푼 폴더에서 치는 명령입니다. 인터넷이 되는 PC에도 같은 묶음을 풀어 두십시오.

프록시 이미지와 PostgreSQL 이미지는 digest로 고정되어 있는데(`compose.yaml`의 `nginx@sha256:…`와 `postgres@sha256:…`), 파일로 저장했다가 불러오면 그 digest가 남지 않습니다. 서버의 Docker가 그 이름의 이미지를 찾지 못해 이미지를 받으려다 실패하므로, 두 이미지에는 태그(`agent-os-proxy:local`, `agent-os-postgres:local`)를 붙여 옮기고 서버에서 `compose.override.yaml`로 그 태그를 쓰게 합니다.

인터넷이 되는 PC에서:

이미 설정한 `.env`가 있는 폴더에서는 이 명령이 그 값을 지우지 않도록, `.env`가 없을 때만 복사합니다. 이 PC는 아무것도 띄우지 않으므로 `.env`의 데이터베이스 비밀번호 칸 둘을 채우지 않습니다. 대신 앞의 두 명령을 위해서만 붙이는 값(`AGENT_OS_DATABASE_PASSWORD=unused`와 `WIDGET_ADMIN_DATABASE_PASSWORD=unused`)을 붙입니다. 붙이지 않으면 비밀번호 칸이 비었다며 두 명령이 1로 끝납니다. 이 값은 그 두 명령에만 쓰이고 서버로 옮기지 않습니다. 위젯 쪽 PostgreSQL(`widget-admin-postgres`)은 `postgres`와 같은 digest라 `images.txt`에 한 줄로만 남고, 위젯 관리 서버의 이미지는 판 번호의 태그로 받으므로 `save.txt`에 저절로 듭니다.

```bash
[ -f .env ] || cp .env.example .env
AGENT_OS_DATABASE_PASSWORD=unused WIDGET_ADMIN_DATABASE_PASSWORD=unused docker compose pull
AGENT_OS_DATABASE_PASSWORD=unused WIDGET_ADMIN_DATABASE_PASSWORD=unused docker compose config --images | sort -u > images.txt
docker tag "$(grep '^nginx@' images.txt)" agent-os-proxy:local
docker tag "$(grep '^postgres@' images.txt)" agent-os-postgres:local
grep -v -e '^nginx@' -e '^postgres@' images.txt > save.txt
echo agent-os-proxy:local >> save.txt
echo agent-os-postgres:local >> save.txt
docker save -o agent-os-images.tar $(cat save.txt)
sha256sum agent-os-images.tar > agent-os-images.tar.sha256
for i in $(cat save.txt); do echo "$(docker image inspect --format '{{.Id}}' $i) $i"; done > images.id
```

`agent-os-images.tar`, `agent-os-images.tar.sha256`, `save.txt`, `images.id`와 묶음 폴더를 서버로 옮깁니다. 서버의 묶음 폴더에서:

```bash
sha256sum -c agent-os-images.tar.sha256
docker load -i agent-os-images.tar
for i in $(cat save.txt); do echo "$(docker image inspect --format '{{.Id}}' $i) $i"; done | diff - images.id && echo 이미지가 같다
```

서버에 `compose.override.yaml`이 아직 없으면 아래로 만듭니다. 8절에서 이미 만들었다면 `services:` 아래에 `proxy:`와 `postgres:`와 `widget-admin-postgres:` 항목만 더합니다. 두 PostgreSQL 서비스가 같은 태그 하나를 씁니다.

```yaml
# compose.override.yaml
services:
  proxy:
    image: agent-os-proxy:local
  postgres:
    image: agent-os-postgres:local
  widget-admin-postgres:
    image: agent-os-postgres:local
```

대조하는 해시는 둘입니다. 파일의 해시(`sha256sum`)는 옮기는 도중 파일이 망가지지 않았는지 봅니다. 이미지의 ID(`docker image inspect`가 보이는 `sha256:` 값)는 서버에서 불러온 이미지가 인터넷이 되는 PC에서 받은 이미지와 같은지 봅니다. 레지스트리의 digest는 불러온 이미지에는 남지 않으므로 대조에 쓰지 않습니다.

## 10. Docker Hub에서 받는 횟수 제한

이미지는 Docker Hub에서 받습니다. Docker Hub는 받는 횟수를 제한합니다. Docker 문서(<https://docs.docker.com/docker-hub/usage/pulls/>)의 표에서 읽은 값은, 로그인하지 않으면 6시간에 IPv4 주소나 IPv6 /64마다 100회이고, 무료 개인 계정은 6시간에 200회입니다. 이미지를 내려받는 GET 요청만 세고 HEAD 요청은 세지 않는다고 적혀 있습니다. 같은 IPv4 주소 뒤의 여러 서버는 로그인하지 않은 몫을 함께 씁니다. 이 수치는 Docker가 바꿀 수 있으므로 Docker의 현재 문서를 보십시오. 여러 서버에 받다가 막히면 9절처럼 한 PC에서 받아 옮기거나 `docker login`으로 로그인한 뒤 받으십시오.

## 11. 판을 바꿀 때

판을 바꾸기 전에 먼저 그 판의 릴리스 노트에서 "올릴 때 할 일"을 읽으십시오. 끝자리만 오른 판은 올릴 때 손댈 것이 없고, `.env`의 `AGENT_OS_VERSION` 한 줄만 새 판 번호로 바꾼 뒤 `docker compose up -d`를 치면 됩니다. 가운데 자리가 오른 판은 그 노트가 무엇을 무엇으로 바꾸라고 적습니다. 올리는 차례 전체는 아래 "판 올리기"에, 올린 판을 되돌리는 차례는 "판 되돌리기"에, 서버를 옮기는 차례는 "새 서버로 옮기기"에 있습니다.

- 데이터베이스의 표를 새 판에 맞게 올리는 일은 `docker compose up -d`가 `migrate`로 합니다. 위젯 쪽 표도 `widget-admin-migrate`가 같은 방식으로 올립니다. 운영자가 따로 칠 명령은 없습니다.
- 노트의 "올릴 때 할 일"이 `compose.yaml`을 바꾸라고 적은 판은 새 묶음의 `compose.yaml`로 통째로 바꿉니다. 운영자가 바꾼 것은 7절대로 `compose.override.yaml`에 두었으므로 통째로 바꿔도 잃는 것이 없습니다.
- 노트의 "올릴 때 할 일"이 `proxy/` 아래의 파일(`site.conf`)을 바꾸라고 적은 판은 새 묶음의 파일로 바꾼 뒤 6절의 두 명령(문법을 보고, 다시 읽히기)을 칩니다. `docker compose up -d`는 프록시 컨테이너의 정의가 그대로면 다시 만들지 않으므로, 두 명령을 치기 전까지 프록시는 옛 설정으로 답합니다.
- 표를 바꾼 판에서 그 앞의 판으로 되돌리면, 옛 판의 `migrate`가 `데이터베이스가 이 판보다 새롭습니다.`로 멈추고 `serve`가 뜨지 않습니다. 되돌리는 길은 올리기 전에 받아 둔 백업을 복원하는 것이고, 그 절차는 아래 "판 되돌리기"에 있습니다.

### 판 올리기

먼저 지금 쓰는 판에 이 안내의 백업 명령이 있는지 봅니다. 백업 명령이 없는 판(이 안내보다 앞선 판)에서 올릴 때는 그 판에서 아래 2번의 백업을 칠 수 없습니다. 그 경우에는 올릴 때 보는 릴리스 노트의 "올릴 때 할 일"이 손으로 백업하고 되돌리는 차례를 적으므로, 아래 대신 그 노트를 따르십시오.

백업 명령이 있는 판에서는 올리기 전에 두 쪽의 백업을 받아 서버 밖으로 꺼내 둡니다. 표를 바꾼 판에서는 이 백업이 되돌릴 유일한 길입니다. 묶음을 푼 폴더에서 아래 차례로 칩니다.

1. 새 판의 릴리스 노트에서 "올릴 때 할 일"을 읽습니다. 그 노트가 `compose.yaml`이나 `proxy/` 아래의 파일을 바꾸라고 적었는지 봅니다.
2. 서버와 `worker`를 멈추고 두 쪽을 백업해 서버 밖으로 꺼냅니다. 8절 "백업과 복원"의 명령 그대로입니다. 지금 `compose.yaml`에 `worker` 서비스가 없으면(`worker`가 들기 전의 판이면) 첫 줄에서 `worker`를 빼고 칩니다. 넣으면 `no such service: worker`를 찍고 1로 끝납니다.

   ```bash
   docker compose stop serve worker widget-admin
   docker compose run --rm --no-deps -T serve agent-os backup create --plugins-root /app/plugins --traces /data/traces --backups /data/backups
   docker compose run --rm --no-deps -T widget-admin widget-admin backup create --backups /data/backups
   mkdir -p -m 700 <호스트 폴더>
   docker compose cp serve:/data/backups/<이름>.tar <호스트 폴더>
   docker compose cp widget-admin:/data/backups/<이름>.tar <호스트 폴더>
   chmod 600 <호스트 폴더>/*.tar
   ```
3. 묶음을 푼 폴더의 사본을 남깁니다. 되돌릴 때 이 사본의 `compose.yaml`과 `.env`가 옛 판의 파일이 됩니다. 폴더에는 소유가 root인 키 파일(`tls/privkey.pem`, `portal/keys/portal.pem`)이 있어 운영자 계정의 `cp -a`는 `Permission denied`로 멈춥니다. `sudo`로 소유를 그대로 둔 채 복사합니다. 아래의 `agent-os`는 묶음을 푼 폴더의 이름으로 바꿉니다. 이미 `agent-os.before`가 있으면(전에 올릴 때 남긴 사본) 먼저 지우거나 이름을 바꿔 둡니다. 있는 채로 복사하면 사본이 그 안의 `agent-os/`로 겹쳐 들어가고, `agent-os.before`의 `compose.yaml`과 `.env`는 전 사본의 것으로 남습니다.

   ```bash
   cd ..
   sudo cp -a agent-os agent-os.before
   cd agent-os
   ```
4. 새 판의 묶음을 다른 폴더에 풀고(2절) 노트가 바꾸라고 한 파일을 바꿉니다. 노트가 `compose.yaml`을 바꾸라고 적었다면 새 묶음의 `compose.yaml`로 통째로 바꿉니다. 이어서 `.env`의 `AGENT_OS_VERSION`을 새 판 번호로 고칩니다.
5. 띄우고 판을 확인합니다. `migrate`가 데이터베이스의 표를 새 판에 맞게 올린 뒤 서버와 `worker`가 뜹니다.

   ```bash
   docker compose up -d --wait --wait-timeout 600
   docker compose ps serve --format '{{.Image}}'
   ```

   마지막 줄이 새 판 번호의 이미지(`…:<새 판>`)를 찍으면 올라간 것입니다. 4번에서 `proxy/` 아래의 파일을 바꿨다면 띄운 뒤 6절의 두 명령(문법을 보고, 다시 읽히기)도 칩니다. 그렇지 않으면 프록시가 옛 설정으로 답합니다.

PostgreSQL 이미지만 같은 큰 판 안에서 바뀐 올림(`compose.yaml`의 `postgres@sha256:…`가 바뀐 판)에도 따로 할 일은 없습니다. 위 차례를 그대로 따릅니다.

### 판 되돌리기

올린 판에 문제가 있으면 올리기 전에 받아 둔 백업과 사본으로 되돌립니다. 올린 뒤에 쌓인 실행과 계정과 위젯 설정의 변경은 사라집니다. 지금 데이터를 남기려면 가장 먼저 위 "판 올리기"의 2번처럼 백업해 꺼내 둡니다. 되돌린 판은 그 백업을 읽지 못하므로 보관용입니다.

1. 서버와 `worker`를 멈춥니다.

   ```bash
   docker compose stop serve worker widget-admin
   ```
2. 사본에서 `compose.yaml`과 `.env`를 되돌려, 판 번호가 옛 판이 되게 합니다. 올리면서 바꾼 다른 파일(`compose.override.yaml`, `proxy/`의 파일 등)도 사본의 것으로 되돌립니다. 옛 `compose.yaml`에 `worker`가 없는데 `compose.override.yaml`에 `worker:`가 남으면 compose가 시작하지 않습니다. `.env`는 사본으로 통째로 바뀌므로, 올린 뒤에 `.env`를 고친 것이 있으면 되돌린 뒤 다시 고칩니다.

   ```bash
   cp ../agent-os.before/compose.yaml compose.yaml
   cp ../agent-os.before/.env .env
   grep '^AGENT_OS_VERSION=' .env
   ```
3. 올리기 전의 백업을 복원합니다. `<이름>`은 "판 올리기" 2번에서 만든 백업의 이름입니다. 되돌리기 앞에서 지금 데이터를 남기려고 새로 만든 백업의 이름이 아닙니다. 판 번호를 먼저 되돌렸으므로 옛 판의 이미지에 든 복원 명령이 돕니다. 백업 파일이 서버의 백업 볼륨에 남아 있으면(`--keep`으로 정기 백업을 지우는 서버에서는 밀려나 없을 수 있습니다) `<이름>`만 줍니다. 볼륨에 없으면 8절의 "백업 파일을 다른 배치에 넣기"로 먼저 넣습니다.

   ```bash
   docker compose up -d --wait --wait-timeout 600 postgres widget-admin-postgres
   docker compose run --rm --no-deps serve agent-os backup restore <이름> --plugins-root /app/plugins --traces /data/traces --backups /data/backups
   docker compose run --rm --no-deps widget-admin widget-admin backup restore <이름> --backups /data/backups
   ```
4. 띄우고 판을 확인합니다.

   ```bash
   docker compose up -d --wait --wait-timeout 600
   docker compose ps serve --format '{{.Image}}'
   ```

   올리면서 `proxy/` 아래의 파일을 바꿨다면 2번에서 되돌린 뒤 띄운 다음 6절의 두 명령도 칩니다.

되돌리려는 옛 판에 복원 명령이 없으면(이 안내보다 앞선 판) 올릴 때 본 릴리스 노트의 "올릴 때 할 일"이 적은 손으로 되돌리는 차례를 따릅니다.

### 새 서버로 옮기기

옛 서버의 데이터를 새 서버로 옮깁니다. 새 서버에 까는 판은 옛 서버와 같거나 더 새 판입니다. 운영자가 채운 `.env`, 인증서, 위젯 테스트 페이지의 개인 키(`portal/keys/portal.pem`), 사이트 파일, 프록시 설정은 백업에 들지 않으므로 묶음을 푼 폴더째 옮깁니다.

1. 옛 서버에서 서버와 `worker`를 멈추고 두 쪽을 백업해 꺼냅니다(위 "판 올리기"의 2번).
2. 백업 파일 둘과 묶음을 푼 폴더를 새 서버로 옮깁니다. 키 파일(`tls/privkey.pem`, `portal/keys/portal.pem`)의 소유와 권한이 그대로 남아야 합니다. 옮기는 도구가 소유를 보존하게 하십시오. 로그인 서버의 비밀 값은 옛 서버의 `portal/keys/portal.pem`으로만 풀리므로, 새 서버에서 키를 새로 만들면 비밀 값을 모두 다시 넣어야 합니다.

   ```bash
   # 옛 서버: 묶음 폴더의 윗 폴더에서
   sudo sh -c 'umask 077; tar -cpf agent-os-folder.tar <묶음 폴더 이름>'
   sudo chown "$USER" agent-os-folder.tar
   # 새 서버: 파일을 옮겨 둔 폴더에서
   sudo tar -xpf agent-os-folder.tar
   ```

   `sudo`로 만들고 풀어야 키 파일의 소유(root)와 권한이 남습니다. 다만 `tar`는 그룹을 번호가 아니라 이름으로 되살리므로, 새 서버에서 같은 이름의 그룹 번호가 옛 서버와 다르면 키 파일의 그룹이 어긋납니다. 푼 뒤에 3-2와 3-3의 `chown root:101 tls/privkey.pem`과 `chown root:10001 portal/keys/portal.pem`을 한 번 더 칩니다. 그 파일에는 `.env`의 비밀번호가 들어 있습니다. `tar`는 기본 설정(umask 022)에서 읽기 권한이 열린 644로 파일을 만들므로, 첫 줄은 `umask 077`을 주어 만들어지는 순간부터 소유자만 읽는 600이 되게 합니다. `sudo`로 만든 파일은 root 소유라 운영자 계정이 `scp` 같은 도구로 옮기지 못하므로, 둘째 줄이 소유만 운영자 계정으로 돌립니다(권한은 600 그대로입니다).
3. 새 서버의 묶음 폴더에서 데이터베이스만 띄웁니다. 새 서버에는 볼륨이 하나도 없습니다.

   ```bash
   docker compose up -d --wait --wait-timeout 600 postgres widget-admin-postgres
   ```
4. 옮겨 온 백업 둘을 쪽마다의 백업 볼륨에 넣습니다. 8절 "백업 파일을 다른 배치에 넣기"의 두 줄입니다.
5. 두 쪽을 복원합니다. 8절 "복원하기"의 명령입니다.
6. 서버를 띄우고 확인합니다.

   ```bash
   docker compose up -d --wait --wait-timeout 600
   ```

   관리 화면에 로그인해 실행 목록과 위젯 설정이 옛 서버와 같은지 봅니다. 새 서버의 도메인이 옛 서버와 다르면 3절에서 공개 출처와 인증서, 사이트 파일을 새 도메인에 맞게 고친 뒤 4절로 확인합니다.

## 12. 데이터베이스 비밀번호 바꾸기

데이터베이스의 비밀번호는 처음 띄울 때 데이터베이스 안의 계정에 정해집니다. 그 뒤에 `.env`의 `AGENT_OS_DATABASE_PASSWORD`만 바꾸면 `up -d`가 1로 끝나고, `docker compose logs migrate`에 데이터베이스가 계정이나 비밀번호를 받아들이지 않았다는 글이 찍히며, `serve`는 뜨지 않습니다. 그래서 `.env`와 데이터베이스 안의 계정을 둘 다 바꿉니다.

먼저 `.env`의 `AGENT_OS_DATABASE_PASSWORD`를 새 값(`openssl rand -hex 32`로 만든 값)으로 고칩니다. 그다음 묶음을 푼 폴더에서 아래 네 줄을 고치지 말고 그대로 붙여 넣습니다.

```bash
unset AGENT_OS_DATABASE_PASSWORD COMPOSE_ENV_FILES
docker compose up -d --wait postgres &&
docker compose exec -T postgres sh -c 'printf "%s\n%s\n" "$POSTGRES_PASSWORD" "$POSTGRES_PASSWORD" | psql -U agent_os -d agent_os -v ON_ERROR_STOP=1 -c "\password agent_os"' &&
docker compose up -d --wait --wait-timeout 600
```

- 첫 줄은 셸에 남은 같은 이름의 변수를 지웁니다. compose는 셸의 값을 `.env`의 값보다 먼저 씁니다. 앞서 그 이름을 셸에 내보냈다면(`export`) 옛 값으로 PostgreSQL을 다시 만듭니다. `COMPOSE_ENV_FILES`가 다른 파일을 가리키면 compose가 `.env`를 읽지 않으므로 그것도 지웁니다.
- 둘째 줄은 PostgreSQL 컨테이너만 새 `.env`로 다시 만듭니다. 데이터는 볼륨에 남습니다.
- 셋째 줄은 PostgreSQL 컨테이너 안에서 계정의 비밀번호를 새 값으로 바꿉니다. 새 값은 그 컨테이너의 환경 변수에서 오고, 운영자가 치는 명령줄에는 실리지 않습니다. `psql`의 `\password`는 값을 되돌릴 수 없게 바꾼 꼴(해시)로 보내므로, 바꾸다 실패해도 데이터베이스의 기록에 새 비밀번호가 그대로 남지 않습니다. 이 줄은 묻는 글 두 줄(`Enter new password for user "agent_os":`, `Enter it again:`)을 찍지만 입력을 기다리지 않습니다.
- 넷째 줄은 `migrate`와 `serve`와 `worker`를 새 비밀번호로 다시 띄웁니다.
- 뒤의 세 줄은 `&&`로 이어져, 한 줄이 실패하면 다음 줄을 치지 않습니다.

`worker`도 다시 뜨므로 그때 도는 평가의 실행이 있으면 그 시도는 실패로 남고, 평가는 다음 항목부터 이어 돕니다. 이 절차가 도는 동안에는 몇 초 동안 요청이 실패할 수 있습니다. 둘째 줄이 PostgreSQL을 다시 만드는 동안 `serve`의 접속이 모두 끊기고, 셋째 줄이 비밀번호를 바꾼 때부터 넷째 줄이 `serve`를 다시 띄울 때까지는 옛 `serve`가 새로 붙지 못합니다. 이 절차를 `serve`와 `migrate`의 대역 컨테이너로 여러 번 쟀을 때 `serve`의 새 접속 줄 사이의 가장 긴 틈은 2.7초에서 6.8초 사이였습니다. 실제 `serve`는 더 걸릴 수 있습니다.

셋째 줄이나 넷째 줄이 실패하면 그 줄이 찍은 까닭을 고친 뒤, 같은 새 `.env`로 네 줄을 처음부터 다시 칩니다. 셋째 줄은 지금의 비밀번호를 묻지 않고 같은 새 값을 다시 넣으므로, 비밀번호가 이미 바뀐 뒤에 다시 쳐도 됩니다.

비밀번호를 문장에 직접 넣는 `ALTER ROLE agent_os PASSWORD '…'`로 바꿔 치지 마십시오. 데이터베이스가 그 문장을 거절하면 문장이 평문 비밀번호째 데이터베이스의 기록에 남습니다.

### 위젯 쪽 데이터베이스 비밀번호 바꾸기

위젯 쪽 데이터베이스도 같은 까닭으로 `.env`와 데이터베이스 안의 계정을 둘 다 바꿉니다. 먼저 `.env`의 `WIDGET_ADMIN_DATABASE_PASSWORD`를 새 값(`openssl rand -hex 32`로 만든 값. Agent OS 쪽과 다른 값)으로 고치고, 아래 네 줄을 고치지 말고 그대로 붙여 넣습니다. 위의 네 줄에서 이름만 바꾼 것입니다(`AGENT_OS_DATABASE_PASSWORD`는 `WIDGET_ADMIN_DATABASE_PASSWORD`로, 서비스 `postgres`는 `widget-admin-postgres`로, 계정과 데이터베이스 `agent_os`는 `widget_admin`으로).

```bash
unset WIDGET_ADMIN_DATABASE_PASSWORD COMPOSE_ENV_FILES
docker compose up -d --wait widget-admin-postgres &&
docker compose exec -T widget-admin-postgres sh -c 'printf "%s\n%s\n" "$POSTGRES_PASSWORD" "$POSTGRES_PASSWORD" | psql -U widget_admin -d widget_admin -v ON_ERROR_STOP=1 -c "\password widget_admin"' &&
docker compose up -d --wait --wait-timeout 600
```

각 줄의 뜻과 실패했을 때 처음부터 다시 치는 법은 위와 같습니다. 이 절차가 도는 동안 위젯 설정을 읽는 경로(`/widget-settings/`)가 몇 초 동안 실패합니다. 태그에 `site`를 적은 위젯이 그 사이에 뜨면 "위젯 설정을 받아 오지 못했습니다."와 "다시 시도" 단추를 보이므로, 절차가 끝난 뒤 그 단추를 누르면 다시 받습니다. `site`를 적지 않은 위젯은 이 경로를 읽지 않으므로 영향이 없습니다. 마지막 줄의 `up -d`는 `.env`를 통째로 받는 `serve`와 `worker`도 다시 만들므로(`.env`의 어느 줄이 바뀌어도 그렇습니다), 그동안 Agent OS 쪽 요청도 몇 초 끊깁니다. 그때 도는 평가의 실행이 있으면 위와 같이 그 시도는 실패로 남습니다.

## 13. 문제 해결

이 절은 `serve`가 뜨지 않아 관리 화면을 볼 수 없을 때와, 위젯 관리 서버(`widget-admin`, `widget-admin-migrate`)가 뜨지 않아 위젯이 설정을 받아 오지 못할 때를 다룹니다. 관리 화면이 `serve`에서 받아 보이는 앱이라, `serve`가 죽으면 화면 안의 도구는 쓸 수 없고 서버에서 명령으로 봐야 합니다. 위젯 관리 서버가 죽으면 위젯 설정을 읽는 경로(`/widget-settings/`)가 실패합니다. 태그에 `site`를 적은 위젯은 "위젯 설정을 받아 오지 못했습니다."와 "다시 시도" 단추를 보이고 입력창을 막습니다. 서버를 되살린 뒤 그 단추를 누르면 다시 받습니다. 등록되지 않은 사이트 이름은 서버가 살아 있어도 "위젯 설정이 올바르지 않습니다."로 나타나므로 서버 고장과 구분하십시오. `migrate`가 멈췄을 때 까닭을 읽는 법은 4절에, 처음 띄우기가 끊긴 배치를 되살리는 법은 4절의 "띄우기가 끊겼을 때"에, 데이터베이스 비밀번호를 바꾸는 법은 12절에 있어서 여기에 옮기지 않고 가리키기만 합니다.

### 먼저 칠 명령

서버에서 묶음을 푼 폴더로 가서 아래 두 명령을 칩니다.

```bash
docker compose ps --all
docker compose logs serve
```

`docker compose ps --all`은 끝난 컨테이너까지 서비스마다 상태를 보입니다. `docker compose logs` 뒤에는 서비스 이름(4절 표의 이름과 `proxy`)을 붙여, 그 서비스가 남긴 글을 봅니다. 상태는 이렇게 읽습니다.

- `healthy`가 붙은 `Up`은 뜬 것입니다. 프록시와 `worker`는 상태 확인이 없어 `Up`만 보이고, 그것도 뜬 것입니다.
- `migrate`와 `widget-admin-migrate`의 `Exited (0)`은 표를 올리고 일을 마친 것입니다. 고장이 아니므로 고치려 들지 않습니다.
- 그 밖의 `Exited`와 `Restarting`과 `Created`는 봐야 할 상태입니다. `Restarting`은 컨테이너가 시작하다 끝나서 Docker가 다시 띄우는 중이라는 뜻입니다. `Created`는 만들어지기만 하고 뜨지 않은 것입니다. `migrate`가 멈추면 `serve`와 `worker`가 `Created`로 남고, `widget-admin-migrate`가 멈추면 `widget-admin`이 그렇게 남습니다. 띄우기가 끊긴 때에도 그렇게 남습니다(4절).

### `serve`와 `migrate`와 위젯 관리 서버가 멈출 때 찍는 글

`serve`와 `migrate`는 시작하다 멈출 때와 다시 시도할 때 아래 글을 찍습니다. `docker compose logs serve`나 `docker compose logs migrate`에서 찾아 같은 글의 행을 읽으십시오. 위젯 관리 서버(`widget-admin`)와 `widget-admin-migrate`도 같은 표의 글을 찍습니다. 위젯 쪽 글은 `docker compose logs widget-admin`과 `docker compose logs widget-admin-migrate`에서 찾고, 그때 `<자리>`는 `widget-admin-postgres:5432/widget_admin`입니다. 두 데이터베이스의 글은 첫 줄의 `<자리>`와 글을 찍은 컨테이너로 갈립니다. 글자가 다른 셋(변수가 없거나 비었다, 읽지 못했다, 표가 뒤처졌다)은 표에 위젯 쪽 행이 따로 있고, 나머지 글은 두 쪽이 같아 한 행을 함께 씁니다. 위젯 쪽 글이면 할 일 칸의 `postgres`를 `widget-admin-postgres`로, `migrate`를 `widget-admin-migrate`로, `serve`를 `widget-admin`으로, `AGENT_OS_DATABASE_PASSWORD`를 `WIDGET_ADMIN_DATABASE_PASSWORD`로 읽으십시오. 표에서 `<자리>`는 데이터베이스의 `호스트:포트/데이터베이스`(이 묶음에서는 `postgres:5432/agent_os`)이고, `<까닭>`은 `오류 번호 28P01` 같은 오류 번호나 `ConnectionRefusedError`, `gaierror`, `TimeoutError` 같은 오류의 이름이며, `<판>`은 데이터베이스 표의 판 번호입니다(표가 없으면 `없음`). `<값>`은 `.env`에 적은 그대로의 값이고 `<분>`은 `.env`에 적은 분 단위의 수입니다. 표의 글에는 계정도 비밀번호도 데이터베이스 드라이버가 낸 글도 들지 않습니다. 다만 맨 아래 `표를 올리다 실패했습니다`의 줄 뒤에 붙는 자세한 기록은 이 표 밖이고, 그 기록에는 마이그레이션이 다루던 값이 실릴 수 있습니다.

| 기록에 찍히는 글 | 찍는 쪽 | 종료 코드 | 뜻과 할 일 |
|---|---|---|---|
| `AGENT_OS_DATABASE_URL 이 비어 있습니다. serve 와 migrate 는 PostgreSQL 데이터베이스가 있어야 돕니다.` `단독 배포에서는 compose 가 .env 의 AGENT_OS_DATABASE_PASSWORD 로 이 값을 짓습니다. 개발 PC 의 값은 README 에 있습니다.` | `serve`, `migrate` | 1 | 데이터베이스의 주소가 서버에 전해지지 않았습니다. 묶음의 `compose.yaml`로 띄우면 compose가 짓는 값이라 보통 나오지 않습니다. `compose.yaml`을 고쳤는지 보십시오(7절). |
| `WIDGET_ADMIN_DATABASE_URL 이 비어 있습니다. widget-admin 의 serve 와 migrate 는 PostgreSQL 데이터베이스가 있어야 돕니다.` `단독 배포에서는 compose 가 .env 의 WIDGET_ADMIN_DATABASE_PASSWORD 로 이 값을 짓습니다. 개발 PC 의 값은 README 에 있습니다.` | `widget-admin serve`, `widget-admin migrate` | 1 | 위젯 쪽 데이터베이스의 주소가 위젯 관리 서버에 전해지지 않았습니다. 묶음의 `compose.yaml`로 띄우면 compose가 짓는 값이라 보통 나오지 않습니다. `compose.yaml`을 고쳤는지 보십시오(7절). |
| `AGENT_OS_DATABASE_URL 을 읽지 못했습니다. postgresql://계정:비밀번호@호스트:포트/데이터베이스 꼴이어야 합니다.` `값에는 비밀번호가 들어 있어 여기 찍지 않습니다. 비밀번호에 @ 가 들면 주소를 읽지 못하므로, 비밀번호는 영문자와 숫자만 씁니다.` | `serve`, `migrate` | 1 | 주소의 꼴이 틀렸습니다. 흔한 까닭은 `.env`의 `AGENT_OS_DATABASE_PASSWORD`에 `@`나 영문자와 숫자가 아닌 글자가 든 것입니다(3-1). 이미 데이터베이스가 만들어진 배치에서 비밀번호를 바꿀 때는 12절을 따릅니다. |
| `WIDGET_ADMIN_DATABASE_URL 을 읽지 못했습니다. postgresql://계정:비밀번호@호스트:포트/데이터베이스 꼴이어야 합니다.` `값에는 비밀번호가 들어 있어 여기 찍지 않습니다. 비밀번호에 @ 가 들면 주소를 읽지 못하므로, 비밀번호는 영문자와 숫자만 씁니다.` | `widget-admin serve`, `widget-admin migrate` | 1 | 위젯 쪽 주소의 꼴이 틀렸습니다. 흔한 까닭은 `.env`의 `WIDGET_ADMIN_DATABASE_PASSWORD`에 `@`나 영문자와 숫자가 아닌 글자가 든 것입니다(3-1). 이미 데이터베이스가 만들어진 배치에서 비밀번호를 바꿀 때는 12절을 따릅니다. |
| `WIDGET_ADMIN_AGENT_OS_URL 이 비어 있거나 읽지 못했습니다. widget-admin 의 serve 는 로그인을 확인할 Agent OS 서버의 주소가 있어야 뜹니다.` `http:// 나 https:// 로 시작하는 서버의 주소 하나여야 하고, 경로, 사용자 정보, 쿼리, 조각은 들 수 없습니다. 값은 여기 찍지 않습니다.` `단독 배포에서는 compose 가 이 값을 줍니다.` | `widget-admin serve` | 1 | 위젯 관리 서버가 운영자의 로그인을 확인하러 부를 Agent OS 서버의 주소가 전해지지 않았거나 꼴이 틀렸습니다. 묶음의 `compose.yaml`은 `widget-admin` 서비스에 `http://serve:8000`을 주므로 보통 나오지 않습니다. `compose.yaml`을 고쳤는지 보십시오(7절). |
| `WIDGET_ADMIN_PORTAL_URL 을 읽지 못했습니다. 위젯 테스트 페이지의 서버의 주소는 선택 값이지만 적었으면 읽을 수 있어야 뜹니다.` `http:// 나 https:// 로 시작하는 서버의 주소 하나여야 하고, 경로, 사용자 정보, 쿼리, 조각은 들 수 없습니다. 값은 여기 찍지 않습니다.` `단독 배포에서는 compose 가 이 값을 줍니다.` | `widget-admin serve` | 1 | 위젯 관리 서버가 사이트가 열리는지 물으러 부를 위젯 테스트 페이지 서버의 주소가 적혔는데 꼴이 틀렸습니다. 이 값은 없어도 뜨지만(없으면 위젯 관리 화면이 열림을 확인하지 못했다고 알립니다) 적었다면 읽을 수 있어야 합니다. 묶음의 `compose.yaml`은 `widget-admin` 서비스에 `http://portal:3000`을 주므로 보통 나오지 않습니다. `compose.yaml`을 고쳤는지 보십시오(7절). |
| `AGENT_OS_LOGIN_TOKEN_MINUTES 의 값은 1분 이상 15분 이하의 정수여야 합니다. 받은 값: '<값>'` `AGENT_OS_LOGIN_IDLE_MINUTES 의 값은 5분 이상 1440분 이하의 정수여야 합니다. 받은 값: '<값>'` `AGENT_OS_LOGIN_TOTAL_MINUTES 의 값은 <쉬는 시간>분 이상 43200분 이하의 정수여야 합니다. 받은 값: '<값>'` | `serve` | 2 | 로그인이 유지되는 시간을 정하는 `.env`의 값이 범위를 벗어났거나 정수가 아닙니다. 세 값은 모두 비워 두거나 아예 적지 않아도 되고, 그러면 기본값(짧은 로그인 증표 5분, 쉬는 시간 30분, 총 시간 480분)을 씁니다. 글에 찍힌 변수의 값을 범위 안의 정수로 고치고 `docker compose up -d`를 다시 칩니다. 글의 `<쉬는 시간>`은 총 시간의 아래 한도이고 쉬는 시간의 값(적지 않았다면 30분)입니다. 총 시간을 비워 두어 기본값 480분을 쓸 때도 그 아래 한도를 지나야 하므로, 쉬는 시간을 480분보다 길게 정했다면 총 시간도 그 이상으로 적습니다(그때 받은 값은 `''`로 찍힙니다). |
| `AGENT_OS_LOGIN_TOKEN_MINUTES 의 값(<분>분)은 AGENT_OS_LOGIN_IDLE_MINUTES 의 값(<분>분)보다 작아야 합니다. 짧은 로그인 증표의 수명이 쉬는 시간 이상이면 쉬지 않고 쓰는 사람도 로그인이 끝납니다.` | `serve` | 2 | 짧은 로그인 증표의 수명(`AGENT_OS_LOGIN_TOKEN_MINUTES`)이 쉬는 시간(`AGENT_OS_LOGIN_IDLE_MINUTES`) 이상으로 정해졌습니다. 증표의 수명을 쉬는 시간보다 짧게 고치거나 쉬는 시간을 늘립니다. 쉬는 시간을 늘렸다면 총 시간도 새 쉬는 시간 이상으로 맞춥니다(아니면 앞의 줄의 총 시간 글로 멈춥니다). |
| `데이터베이스(<자리>)에 아직 닿지 못해 최대 30초 동안 다시 시도합니다.` | `serve`, `migrate` | 없음 | 멈춘 것이 아닙니다. 데이터베이스가 아직 준비되지 않아 첫 시도가 실패했고, 30초까지 1초 간격으로 다시 시도합니다. 그 안에 닿으면 이 한 줄만 남고 그대로 뜹니다. |
| `데이터베이스(<자리>)에 닿지 못했습니다. 30초 동안 다시 시도했습니다(<까닭>).` | `serve`, `migrate` | `serve` 3, `migrate` 1 | 30초를 기다려도 닿지 못했습니다. `docker compose ps --all`로 `postgres`가 `healthy`인지 보고 `docker compose logs postgres`를 봅니다. `gaierror`는 주소의 이름을 찾지 못한 것이고, `ConnectionRefusedError`는 그 주소에서 듣는 데이터베이스가 없는 것입니다. |
| `데이터베이스(<자리>)가 계정이나 비밀번호를 받아들이지 않았습니다(<까닭>).` `.env 의 비밀번호만 바꿨다면 데이터베이스 안의 비밀번호도 바꿔야 합니다. 배포 안내의 "데이터베이스 비밀번호 바꾸기"를 보십시오.` | `serve`, `migrate` | `serve` 3, `migrate` 1 | `.env`의 비밀번호가 데이터베이스 안의 비밀번호와 다릅니다. 12절을 따릅니다. |
| `데이터베이스(<자리>)가 이 접속을 허락하지 않았습니다(<까닭>).` `처음 띄우기가 끝나기 전에 서버가 꺼졌다면 데이터베이스가 반쯤 만들어진 채 남았을 수 있습니다. 배포 안내의 "띄우기가 끊겼을 때"를 보십시오.` | `serve`, `migrate` | `serve` 3, `migrate` 1 | 처음 띄우는 도중에 전원이 끊긴 배치일 수 있습니다. 4절의 "띄우기가 끊겼을 때"를 따릅니다. 한 번이라도 뜬 배치에서는 그 절의 볼륨 지우기를 쓰지 마십시오. |
| `데이터베이스(<자리>)가 없습니다(<까닭>). 주소의 데이터베이스 이름을 확인하십시오.` `처음 띄우기가 끝나기 전에 서버가 꺼졌다면 데이터베이스가 반쯤 만들어진 채 남았을 수 있습니다. 배포 안내의 "띄우기가 끊겼을 때"를 보십시오.` | `serve`, `migrate` | `serve` 3, `migrate` 1 | 위와 같이 4절의 "띄우기가 끊겼을 때"를 따릅니다. 이 묶음에서는 데이터베이스 이름을 compose가 정하므로 `compose.yaml`을 고치지 않았는지도 봅니다. |
| `데이터베이스(<자리>)에 접속하지 못했습니다(<까닭>).` | `serve`, `migrate` | `serve` 3, `migrate` 1 | 위의 어느 갈래에도 들지 않는 접속 실패입니다. `<까닭>`을 적어 두고 `docker compose logs postgres`와 함께 봅니다. |
| `데이터베이스의 표가 이 판보다 뒤처져 있습니다. agent-os migrate 를 먼저 돌리십시오.` `표의 판은 <판>이고 이 판의 마지막 판은 <판>입니다.` | `serve` | 3 | `migrate`가 표를 올리지 않은 채 `serve`만 떴습니다. `docker compose up -d`를 다시 치면 `migrate`가 먼저 돌고 `serve`가 뜹니다. |
| `데이터베이스의 표가 이 판보다 뒤처져 있습니다. widget-admin migrate 를 먼저 돌리십시오.` `표의 판은 <판>이고 이 판의 마지막 판은 <판>입니다.` | `widget-admin serve` | 3 | `widget-admin-migrate`가 위젯 쪽 표를 올리지 않은 채 `widget-admin`만 떴습니다. `docker compose up -d`를 다시 치면 `widget-admin-migrate`가 먼저 돌고 `widget-admin`이 뜹니다. |
| `데이터베이스가 이 판보다 새롭습니다. 되돌리려면 올리기 전의 백업을 복원하십시오.` `표의 판은 <판>이고 이 판이 아는 마지막 판은 <판>입니다.` | `serve`, `migrate` | `serve` 3, `migrate` 1 | 표를 바꾼 판에서 앞의 판으로 되돌렸습니다. 11절을 읽고, 올리기 전에 받아 둔 백업을 복원하거나 새 판으로 돌아가십시오. |
| `데이터베이스(<자리>)를 확인하다 뜻밖의 오류로 멈췄습니다(<까닭>).` `이 판의 결함일 수 있습니다. 예외의 글과 역추적은 비밀번호가 섞일 수 있어 찍지 않습니다.` | `serve`, `migrate` | `serve` 3, `migrate` 1 | 위 어느 갈래도 아닌 뜻밖의 오류입니다. 이 판의 결함일 수 있으니 `<까닭>`과 떠 있는 판의 번호(아래 "지금 떠 있는 판")를 함께 알리십시오. |
| `데이터베이스(<자리>)의 연결을 닫다 오류가 났습니다(<까닭>).` | `serve` | 바뀌지 않음 | 서버를 끄는 도중에 연결을 닫다 난 오류입니다. 종료 코드는 이 글 때문에 바뀌지 않습니다. 되풀이되면 `<까닭>`을 적어 둡니다. |
| `표를 <판>에서 <판>으로 올렸습니다.` | `migrate` | 0 | 표를 새 판으로 올리고 끝났습니다. 정상입니다. |
| `표가 이미 마지막 판(<판>)입니다.` | `migrate` | 0 | 올릴 것이 없어 그대로 끝났습니다. 정상입니다. |
| `표를 올리다 실패했습니다(<까닭>). 표의 판은 올리기 전 그대로 <판>입니다.` | `migrate` | 1 | 표를 올리다 실패했습니다. 표는 올리기 전 그대로입니다. 이 줄 뒤에 오류의 자세한 기록이 길게 붙는데, 이 판의 결함이므로 첫 줄과 그 기록을 떠 있는 판의 번호(아래 "지금 떠 있는 판")와 함께 알리십시오. 그 기록은 남에게 보내기 전에 한 번 훑어보십시오. |

`serve`가 3으로 멈출 때는 글 앞뒤에 웹 서버가 붙이는 줄이 따라옵니다. 아래는 비밀번호가 틀린 때 실제 컨테이너에서 찍힌 기록입니다.

```text
INFO:     Started server process [7]
INFO:     Waiting for application startup.
ERROR:    데이터베이스(postgres:5432/agent_os)가 계정이나 비밀번호를 받아들이지 않았습니다(오류 번호 28P01).
  .env 의 비밀번호만 바꿨다면 데이터베이스 안의 비밀번호도 바꿔야 합니다. 배포 안내의 "데이터베이스 비밀번호 바꾸기"를 보십시오.
ERROR:    Application startup failed. Exiting.
```

첫 `ERROR:`는 웹 서버가 까닭 앞에 붙인 머리이고, 끝의 `ERROR:    Application startup failed. Exiting.`은 웹 서버가 붙이는 줄이라 까닭이 아닙니다. 까닭은 그 사이의 글입니다. 다시 시도하는 알림 한 줄도 그 사이에 찍힐 수 있습니다. `serve`는 멈춰도 Docker가 다시 띄우므로(`restart: unless-stopped`), 같은 기록이 되풀이될 수 있습니다. `migrate`는 다시 띄우지 않고 종료 1로 끝나며, `up`이 그것을 알립니다(4절).

`worker`도 데이터베이스에 접속하지 못하거나 표가 맞지 않으면 위 표의 글을 찍습니다. 이때 종료 코드는 1이고 Docker가 다시 띄웁니다. 복원이 도는 동안 `worker`를 띄우면 `이미 worker가 떠 있거나 복원이 도는 중이다.`를 찍고 끝나기를 되풀이하다가, 복원이 끝나면 뜹니다.

### 위젯과 관리 화면

위젯이 종료 1로 끝났으면 대개 사이트 파일(`site/sites.toml`)이 없거나 깨졌거나 읽히지 않는 것입니다. 까닭은 `docker compose logs widget`에 글로 찍힙니다. 3-4를 보고 고친 뒤 5절대로 다시 띄웁니다.

기록에 `응답 머리 목록에서 frame-ancestors 를 정하는 자리`로 시작하는 진단이 있고 그 아래에 `사이트 파일의 문제가 아니다`가 적혀 있으면 사이트 파일의 문제가 아닙니다. 그 판의 위젯 이미지에 결함이 있다는 뜻이라 위젯을 다시 띄워도 풀리지 않습니다. 앞 판으로 되돌리고 알리십시오.

관리 화면은 컨테이너 기록에 `Ready` 줄을 찍은 뒤에도 `serve`로 가는 연결을 확인하다 실패할 수 있습니다. 그래서 `Ready` 줄이 보여도 떴다고 보지 말고 `docker compose ps --all`의 상태로 보십시오(4절에서 상태를 보는 것과 같되, 끝난 컨테이너까지 보입니다). 상태의 `Exited (숫자)`에서 숫자가 종료 코드이고, 0이 아니면 오류로 끝난 것입니다. 까닭은 `docker compose logs admin`의 `Ready` 줄 뒤에 있습니다.

### 지금 떠 있는 판

```bash
docker compose ps
docker compose exec serve agent-os --version
```

`docker compose ps`의 이미지 칸에 떠 있는 컨테이너의 이미지 태그가 보입니다. 두 번째 명령은 떠 있는 `serve` 컨테이너 안에서 판 번호를 찍습니다. `.env`의 `AGENT_OS_VERSION`은 다음에 띄울 판입니다. `.env`를 고친 뒤 `docker compose up -d`로 다시 띄우지 않았으면 떠 있는 판과 다를 수 있습니다.

### 남에게 보내면 안 되는 출력

도움을 청하려고 출력을 남에게 보낼 때 아래 두 명령의 출력은 보내지 마십시오.

- `docker compose config`: `.env`의 값을 펼쳐 평문으로 찍습니다. 데이터베이스 비밀번호가 그대로 보이고, 쓰는 Compose 판에 따라 API 키도 보일 수 있습니다.
- 컨테이너에 대한 `docker inspect`: 컨테이너의 환경 변수를 찍습니다. `serve`와 `worker`는 `.env`를 통째로 받으므로 그 값들이 그대로 보입니다. `widget-admin`과 `widget-admin-migrate`의 환경에도 비밀번호가 든 `WIDGET_ADMIN_DATABASE_URL`이 있습니다.

이미지 이름과 태그만 필요하면 `docker compose config --images`는 그 한 줄씩만 찍습니다. 위 표의 글에는 비밀번호가 없습니다. 그래도 기록 전체를 남에게 보내기 전에는 한 번 훑어보십시오.

### `serve`는 떴는데 에이전트가 답하지 않을 때

`serve`가 `healthy`인데 에이전트가 답하지 않으면 관리 화면(4절의 "관리 화면에 닿기")의 플러그인 화면을 엽니다. 켜 둔 원격 MCP 서버와 모델마다 행에 접속 확인이 보이고, 화면을 열어 둔 동안 30초마다 다시 확인합니다. stdio로 띄우는 MCP 서버는 확인할 때 프로세스를 띄우므로 행의 `접속 확인` 버튼을 눌러야 확인합니다.

- `붙음`: 그 서버가 답했고 키를 받아들였으며 그 이름의 모델을 안다는 데까지입니다. 그 키로 모델을 부를 수 있는지(사용 한도, 권한, 모델을 부르는 쪽의 장애)는 가르지 못합니다. `붙음`인데 답이 없으면 실행 화면에서 그 실행의 기록을 봅니다.
- `붙지 못함`: 행 옆의 글이 까닭입니다. 읽는 예는 셋입니다.
  - `서버에 닿지 못했다`가 든 모델 행은 모델 서버가 꺼졌거나 주소가 틀린 것입니다.
  - `키를 받아들이지 않았다(HTTP 401)`가 든 모델 행은 `.env`의 `ANTHROPIC_API_KEY`처럼 그 모델이 읽는 키가 틀렸거나 만료된 것입니다.
  - 원격 MCP 서버 행의 글이 `(HTTP 401 Unauthorized)`로 끝나면 그 서버가 보낸 토큰을 받아들이지 않은 것입니다.

두 가지는 `붙지 못함`으로 보이는데 실제로는 실행되는 경우입니다. 처음 띄울 때 내려받는 stdio 서버는 20초를 넘기면 `붙지 못함`으로 보일 수 있고, 내려받은 뒤에 다시 누르면 `붙음`이 됩니다. 환경 변수(`ANTHROPIC_API_URL`)로 주소를 바꿔 다른 중계 서버에 붙인 `anthropic` 모델은, 그 서버가 모델 하나를 묻는 요청을 모르면 실행은 되는데 `붙지 못함`으로 보일 수 있습니다.

### 원격 MCP 서버의 주소

원격 MCP 서버의 주소(`url`)에 토큰을 넣지 마십시오. 로그 수준을 INFO 이하로 낮추면 HTTP 라이브러리가 요청마다 주소 전체를 기록하므로, 주소의 `?` 뒤에 넣은 토큰이 기록 파일에 남습니다. 토큰은 주소가 아니라 헤더(MCP 플러그인의 `[server.headers]`, 헤더 이름과 토큰을 담은 환경 변수의 이름)에 둡니다.
