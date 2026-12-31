# 03: 켜기 명령 하나로 두 묶음이 이어져 뜬다

**What to build:** 운영자가 `bash manage.sh up`을 치면 문서 검색 서버와 Agent OS가 차례로 뜨고, 둘이 서로 닿는 통로가 생긴다. `manage.sh`는 통합 배포를 다루는 셸 스크립트이고 명세는 관리 명령이라고 부른다. 통로는 Docker 네트워크 하나이고 이름은 `agent-os-doc-search`다. 거기에 붙는 것은 Agent OS의 `serve`(질문에 답하는 서버)와 `worker`(에이전트 평가를 돌리는 컨테이너), 문서 검색 서버의 `server` 셋뿐이다. 운영자가 폴더에서 `docker compose up -d`를 직접 쳐도 통로가 끊기지 않는다.

이 티켓은 뒤의 하위 명령이 쓸 바탕도 세운다. 진짜 Docker 없이 스크립트를 시험하는 자리와, 셸 스크립트의 흔한 실수를 잡는 검사다. 채워 주는 명령은 04부터 서므로, 이 티켓에서는 두 폴더의 `.env`, 인증서, 키, 설정 파일을 두 단독 배포 안내의 3절대로 손으로 채운다. 안내대로만 채우면 문서 검색 서버가 443과 8443을 잡아 Agent OS와 부딪치므로, 그 서버의 포트와 여는 주소와 받는 서버 이름은 명세 "처음 채우기 돕기"의 표가 적은 통합 배포의 값으로 적는다.

근거는 명세 `.scratch/deploy-package/spec.md`의 "두 묶음을 잇는 파일", "잇는 파일을 싣는 길", "관리 명령의 이름과 하위 명령", "관리 명령이 늘 지키는 것", "켜기, 끄기, 상태 보기"의 켜기, Testing Decisions "관리 명령과 가짜 docker", "셸 문법 검사"다.

**Blocked by:** 02 (통합 배포가 담을 문서 검색 서버의 판을 고정한다), 기능 answer-eval의 티켓 04 (배포 묶음에 worker가 든다). 구성 파일에 없는 서비스를 잇는 파일에 적으면 Compose가 거부하므로 `worker`가 먼저 있어야 한다

**Status:** done

헌법의 `docs/constitution/tech.md`를 고치므로 이 티켓이 뒤의 하위 명령 티켓을 모두 막는다(`CLAUDE.md` 작업 규약 2). 01과 02는 그 파일에 기대지 않아 앞에 온다.

### 맨 먼저 볼 것

- [x] 윈도 개발 PC의 Git Bash에서 가짜 `docker`(부른 인자를 적고 정해 둔 답을 돌려주는 시험용 실행 파일)가 진짜 대신 불리는지 본다. bash를 찾는 법은 `tests/tools/test_release_workflow.py`의 선례를 따른다. 되지 않으면 짓지 않고 사용자에게 다시 묻는다. 사용자가 고른 시험 자리가 바뀌는 일이다
- [x] 같은 PC에서 `shellcheck-py`가 깔려 도는지 본다
- [ ] 그래서 이 티켓은 윈도 개발 PC의 세션에서 한다. 진짜 Docker로 보는 일은 같은 PC의 WSL에서 한다
  - 적힌 대로 하지 않았다. 구현 세션은 리눅스 클라우드였고, 위의 두 확인은 사용자가 허락해 붙인 윈도 개발 PC의 임시 폴더에서 했다. 진짜 Docker 확인은 그 PC의 WSL이 아니라 클라우드의 리눅스 Docker(Engine 29.10.2)에서 했다(일지 2026-12-31-0143의 "윈도 확인").

### 잇는 파일

- [x] `deploy/reference/join/`에 두 구성 파일 위에 얹는 작은 Compose 파일 둘을 둔다. Agent OS 쪽은 `serve`와 `worker`를, 문서 검색 서버 쪽은 `server`를 자기 묶음의 네트워크와 `agent-os-doc-search` 둘 다에 붙이고, `server`에 `rag-engine`이라는 이름을 준다
- [x] 두 묶음의 폴더 안의 파일은 고치지 않는다

### 관리 명령의 뼈대와 켜기

- [x] `deploy/reference/manage.sh`를 `bash manage.sh <하위 명령>`으로 부른다. 하위 명령 없이 부르거나 `help`를 주면 쓰임새를 찍고, 모르는 하위 명령은 2로 끝난다. 쓰임새에는 지금 되는 것만 적는다
- [x] 어느 폴더에서 불러도 자기 자리를 기준으로 두 폴더를 찾는다
- [x] Docker에 닿지 않거나 Docker Engine이 28.3.3보다, Compose가 2.20.2보다 낮으면 무엇이 문제인지 알리고 아무것도 하지 않은 채 1로 끝난다
- [x] 켜기는 명세의 넷을 차례로 한다. `.env`가 없으면 `setup`을 먼저 치라고 알리고 1로 끝난다. 네트워크가 없으면 IPv6를 끈 채로 만든다. 두 폴더의 `.env`에 `COMPOSE_FILE` 줄(그 폴더에서 어느 구성 파일들을 함께 읽을지)을 맞춘다. 문서 검색 서버를 띄우고 이어서 Agent OS를 띄워, 건강해질 때까지 1800초와 600초를 한도로 기다린다
- [x] 한쪽이 실패해도 다른 쪽을 마저 띄우고, 끝에 쪽마다 됐는지를 한 표로 보인 뒤 1로 끝난다
- [x] `COMPOSE_FILE`의 값을 계산하는 규칙은 04와 07이 다시 부를 수 있게 한 곳에 둔다. `compose.override.yaml`이 있으면 값에 함께 적는다
- [x] `.env`를 고칠 때 맡은 줄만 바꾸고, 새 파일에 다 쓴 뒤 이름을 바꿔 끼운다. 비밀 값을 다른 프로그램의 인자로 넘기지 않는다. 가짜 docker는 서버에서 부르는 다른 프로그램의 인자를 보지 못하므로 이 규칙은 리뷰가 본다
- [x] 친 명령을 그대로 되찍는 셸의 추적 기능을 켜지 않는다. 실패를 알리는 글에는 무엇이 실패했는지와 다음에 칠 명령이나 볼 안내의 절을 함께 적는다. 뒤의 하위 명령도 이 둘을 따른다

### 시험

- [x] 시험은 `tests/tools/`에 두고 커밋할 때마다 돈다. 임시 폴더에 두 묶음의 폴더를 차리고(Agent OS 쪽은 `deploy/standalone/`의 진짜 파일) 스크립트를 불러, 쓰인 파일과 가짜 docker의 기록과 화면의 글과 종료 코드를 본다
- [x] 명세 "관리 명령과 가짜 docker"의 목록에서 켜기에 닿는 줄을 모두 시험으로 옮긴다. 부르는 차례, `compose.override.yaml`이 있고 없음, 한쪽의 실패, 네트워크를 Compose보다 먼저 만드는 것, 낮은 판이다
- [x] 가짜 docker가 돌려주는 출력은 진짜 Docker의 출력을 한 번 받아 옮긴 것이고, 어느 판에서 받았는지 적는다. 진짜 출력을 옮긴 것은 넷이고 나머지는 지은 글이다. 스크립트가 그 글을 읽지 않고 종료 코드만 본다(시험 파일 머리말)
- [x] 리눅스의 진짜 Docker로 한 번 끝까지 본다. 손으로 채운 두 묶음을 켜기로 띄워, `serve`와 `worker`가 `rag-engine`에 닿고 네트워크에 붙은 컨테이너가 셋뿐인 것을 보고 프로브로 남긴다. 그 뒤 Agent OS 폴더에서 `docker compose up -d --force-recreate serve`를 직접 쳐도 통로가 남는 것을 본다. Agent OS의 이미지는 `worker`가 든 판이거나 저장소에서 지은 것이다. 손으로 채운 차례를 그 프로브에 적는다. 04부터 10까지의 진짜 Docker 확인이, 아직 명령이 서지 않은 칸을 같은 차례로 채운다

### 셸 문법 검사

- [x] `shellcheck-py`를 개발 의존성으로 더하고 `deploy/` 아래의 셸 스크립트를 커밋 전과 CI에서 본다. 일부러 따옴표를 뺀 스크립트를 이 검사가 잡는 것을 시험으로 본다
- [x] `docs/constitution/tech.md`에 ShellCheck를 개발 도구로 적고 헌법의 판(`docs/constitution/README.md`)을 올린다. 결정은 ADR 0072의 이력 2026-12-28 "명세가 잇는 모양을 쟀고 처음 채우기 돕기가 묻는 것과 시험 도구 둘을 정했다"에 있다
- [x] `CLAUDE.md`의 게이트 수(지금 스물)와 어느 것이 어디서 도는지의 문단, `docs/constitution/operations.md`의 가드레일을 고친다. 커밋 전 검사의 목록을 단언하는 시험은 `pre-commit-config`와 `run_checks`로 찾는다

### 검증

- [x] `CLAUDE.md`의 검증 명령이 모두 초록이다

### 11이 남긴 메모

- 잇는 파일의 이름은 `deploy/reference/join/agent-os.yaml`과 `deploy/reference/join/rag-engine.yaml`이다. 묶음을 짓는 명령(`tools/release.py reference-bundle`)이 이 두 이름과 `deploy/reference/manage.sh`를 담을 파일로 찾는다. 다른 이름을 쓰려면 그 파일의 `REFERENCE_FILES`와 명세 "묶음의 배치"를 함께 고친다
