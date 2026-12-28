이 판부터 배포 묶음의 `compose.yaml`에 에이전트 평가를 돌리는 `worker` 서비스가 하나 더 있습니다. 평가를 돌리려면 `compose.yaml`을 새 묶음의 것으로 바꿔야 합니다. 바꾸지 않아도 나머지 기능은 전과 같이 돕니다.

1. 올리기 전에 백업할 때(배포 안내 "판 올리기" 2번) 서버를 멈추는 첫 줄에서 `worker`를 뺍니다. 지금 `compose.yaml`에는 `worker`가 없어서 넣으면 `no such service: worker`를 찍고 종료 코드 1로 끝납니다.

   ```
   docker compose stop serve widget-admin
   ```
2. 지금 묶음 폴더의 `compose.yaml`을 새 묶음의 것으로 통째로 바꾸고 `.env`의 `AGENT_OS_VERSION`을 새 판 번호로 바꿉니다.
3. `compose.override.yaml`에서 `serve`의 플러그인 폴더와 기록 폴더를 호스트 폴더로 바꿨거나 `environment`, `extra_hosts` 같은 것을 더했다면 `worker`에도 똑같이 적습니다. `command`와 `ports`는 옮기지 않습니다(배포 안내 8절). `serve`의 `command`에 실행 제한 시간(`--run-timeout`)을 더했다면 `worker`의 `command`도 전체를 적고 같은 값을 줍니다. 폴더를 빠뜨리면 `worker`는 이름 있는 볼륨을 읽어 설치한 플러그인을 찾지 못하고, 평가 실행의 기록이 서버에 보이지 않습니다.
4. `docker compose up -d --wait --wait-timeout 600`을 칩니다. `docker compose ps`에 `worker`가 `Up`으로 보이면 떴습니다.

평가를 시작할 때 고를 수 있게 새로 든 모델 플러그인 넷(`claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`, `claude-opus-5-5`)은 이미 쓰는 플러그인 볼륨에는 저절로 들어가지 않습니다. 쓰려면 배포 안내의 "새 판의 예시 플러그인 받기"를 따릅니다.
