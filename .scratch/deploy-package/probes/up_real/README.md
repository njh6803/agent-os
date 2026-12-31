# up_real: 켜기가 진짜 Docker 에서 두 묶음을 잇는지

`probe.py`가 임시 폴더에 통합 배포 묶음의 배치를 만들고, 두 폴더를 두 단독 배포 안내의 3절대로 손의 차례로 채운 뒤 `bash manage.sh up`을 친다. 채우는 차례는 `probe.py`의 독스트링에 있다. 뒤 티켓(04~10)의 진짜 Docker 확인이 그 차례를 다시 쓴다.

## 결과 (2026-12-31)

Docker Engine 29.10.2, Compose 5.8.1, agent-os 는 저장소에서 지은 이미지 여섯(기점 `ad14b4d`의 작업 트리), 문서 검색 서버는 `0.1.0-rc.7`(`deploy/reference/rag-engine.lock`). 클라우드 컨테이너(리눅스, root)에서 `--ca-bundle`로 돌렸다. 측정 15회차, 측정 아님 0회차다.

| 본 것 | 결과 |
|---|---|
| `bash manage.sh up` | 종료 0, 117초(모델 받기 포함), 두 쪽 모두 "떴습니다" |
| `COMPOSE_FILE` 줄 | `agent-os`는 `compose.yaml:../join/agent-os.yaml`, `rag-engine`은 `compose.override.yaml`이 있어 `compose.yaml:compose.override.yaml:../join/rag-engine.yaml` |
| 잇는 네트워크 | `EnableIPv6`가 `false`, 붙은 컨테이너는 `agent-os-serve-1`, `agent-os-worker-1`, `rag-engine-server-1` 셋 |
| `serve`와 `worker`에서 `rag-engine:8000` | `/health` 200, 토큰 없는 `/mcp` 401(421 이 아니므로 받는 서버 이름에 `rag-engine`이 든다) |
| 대조: 붙지 않은 `agent-os-postgres-1` | `rag-engine`을 찾지 못하고(`getent` 종료 2) `postgres`는 찾는다 |
| Agent OS 폴더에서 `docker compose up -d --force-recreate serve` | `serve`의 컨테이너가 바뀌었고 위의 닿는 확인, 셋, 대조가 그대로다 |
| `bash manage.sh up`을 다시 | 종료 0, 세 컨테이너의 ID 가 그대로다 |

## 클라우드에서 달랐던 것

- 빌드 컨테이너가 프록시의 인증서를 믿지 않아 Dockerfile 의 임시 사본에 인증서를 넣었다. 제품의 Dockerfile 은 그대로다.
- 임베딩 서버가 모델을 받게 `rag-engine/compose.override.yaml`에 인증서를 붙였다. 그래서 `rag-engine`의 `COMPOSE_FILE` 줄에 그 파일이 든다. 운영자의 서버에는 없는 파일이다.

## 못 본 것

`probe.py` 독스트링의 "못 보는 것"과 같다. 검색 토큰, 문서를 넣고 답을 받는 것, Compose 2.20.2(`join_shape`가 본다), root 가 아닌 계정, 운영자의 인증서.
