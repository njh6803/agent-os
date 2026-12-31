# deploy-package join_shape 프로브

## 무엇을 왜 재나

ADR 0072는 통합 배포의 두 묶음을 Compose 프로젝트 둘로 따로 돌리고, 바깥에서 만든 Docker 네트워크 하나에 agent-os의 `serve`와 문서 검색 서버의 `server`만 더 붙이기로 했다(결정 "잇는 방법"). 그 ADR은 이 모양을 구성 파일을 읽고 잡았을 뿐 돌려 보지 않았고, 보증하는 최소 판(Compose 2.20.2)에서 서는지를 프로브로 재라고 넘겼다(Consequences "확인하지 못한 것"). 서지 않으면 사용자에게 다시 물어야 하는 결정이라 명세 자리에서 쟀다.

회차와 표지, 못 보는 것, 다시 돌리는 명령은 `probe.py`의 독스트링에 있다. 셈은 `tools/probe_kit.py`의 `Rounds`다.

## 결과

2026-12-28, Docker Engine 29.10.2에서 Compose 2.20.2(단독 실행 파일)와 5.8.1(플러그인)로 돌렸다. 열 회차가 모두 측정이고 모두 기대대로다. 종료 코드 0이다. 같은 날 보증하는 최소 판인 Docker Engine 28.3.3에서도 같은 명령을 돌렸고 결과가 같다(열 회차 모두 측정, 모두 기대대로, 종료 코드 0. 프로브가 첫 줄에 `Docker Engine 28.3.3`을 찍었다). 28.3.3은 공식 정적 실행 파일(`https://download.docker.com/linux/static/stable/x86_64/docker-28.3.3.tgz`, sha256 `40c16bcf324f354b382d07e845e6a79e3493fc0c09b252dff9e1a46125589bff`)의 `dockerd`를 빈 데이터 폴더로 띄운 것이다. 그때도 `docker` 명령(클라이언트)은 29.10.2 그대로였다. 이 저장소의 구성 파일은 `--agent-os-rev edd2de47255df3bfcafb7160d589ecf6ac5ab1c2`로 그 커밋에서 꺼냈다. 아래는 프로브가 단언한 것이다.

- 잇는 모양이 두 판 모두에서 섰다. `serve`가 `rag-engine:8000`으로 저쪽 `server`에 닿고, 두 서버는 자기 `postgres`에 그대로 닿는다. 이쪽 `postgres`는 `rag-engine`을 찾지 못하고 저쪽 `postgres`는 `serve`를 찾지 못한다(`bad address`). 같은 컨테이너에서 자기 쪽 서버는 찾으므로, 찾지 못한 것은 네트워크가 갈려서다.
- 잇는 네트워크에 붙는 컨테이너는 `serve`와 `server` 둘뿐이다.
- 한쪽 프로젝트를 `down` 해도 바깥에서 만든 네트워크와 저쪽 컨테이너가 남고, 다시 `up` 하면 다시 닿는다.
- 잇는 파일을 `-f`로 고르든 `COMPOSE_FILE` 환경 변수로 고르든 결과가 같다.
- 잇는 파일이 `serve`의 네트워크에 `default`를 함께 적지 않으면 `serve`가 자기 `postgres`를 찾지 못한다. 그래서 잇는 파일은 두 네트워크를 다 적는다.
- `compose.override.yaml`은 아무 파일도 고르지 않을 때만 저절로 실린다. `-f`나 `COMPOSE_FILE`로 다른 파일을 고르면 실리지 않고, 목록에 함께 적으면 실린다.
- 진짜 두 구성 파일(agent-os `edd2de47`, 문서 검색 서버 dev `fde2deb`)은 이 모양의 전제를 지킨다. 서비스 `serve`와 `server`가 있고, 어느 서비스에도 `networks:` 줄이 없으며, 최상위 네트워크는 `default` 하나다.

2026-12-30에 고정한 판의 구성 파일로 다시 돌렸다. 문서 검색 서버 `0.1.0-rc.7`의 묶음에서 푼 `compose.yaml`(sha256 `0503520fc52bf6bb00049166d3b3fb09892dc5fdd12dec8743753c9b2fdc8e8d`), agent-os `9e51da4c3af935edad29c07cf887e2a0ef8f296c`, Docker Engine 29.10.2, Compose 2.20.2와 5.8.1이다. 열 회차가 모두 측정이고 모두 기대대로이며 종료 코드 0이다. 그 구성 파일에는 `qdrant` 서비스가 더 있고, 어느 서비스에도 `networks:` 줄이 없으며 최상위 네트워크는 `default` 하나다.

## 결론과 그 한계

잇는 모양은 Compose 2.20.2에서 두 묶음의 파일을 고치지 않고 선다. 다만 프로브가 띄운 것은 busybox이고 진짜 두 묶음이 아니다. 진짜 구성 파일로는 전제 셋을 글로 읽었을 뿐이다. 진짜 묶음에서 서는 것은 통합 배포 시험(명세 Testing Decisions)이 본다. `.env` 파일의 `COMPOSE_FILE`은 이 프로브가 재지 않았고 손으로 한 번 봤다(`../README.md`의 "손으로 본 것"). Docker Engine은 데몬의 판 둘(28.3.3, 29.10.2)에서 돌렸고, `docker` 명령(클라이언트)이 28.3.3인 조합은 돌리지 않았다.
