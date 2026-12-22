이 판부터 위젯 관리 서버(`widget-admin`)가 운영자의 로그인을 확인하려고 Agent OS 서버(`serve`)를 부르고, 그 서버의 주소를 환경 변수 `WIDGET_ADMIN_AGENT_OS_URL`로 받아야 뜹니다. 새 묶음의 `compose.yaml`이 `widget-admin` 서비스에 이 값을 `http://serve:8000`으로 줍니다. 옛 `compose.yaml`을 그대로 두고 판 번호만 올리면 `widget-admin`이 "WIDGET_ADMIN_AGENT_OS_URL 이 비어 있거나 읽지 못했습니다."를 찍고 종료 코드 1로 멈춥니다. 위젯이 읽는 `/widget-settings/` 주소도 그동안 답하지 못합니다.

1. 묶음을 푼 폴더의 `compose.yaml`을 새 묶음의 것으로 바꿉니다. `compose.yaml`은 고치지 않는 파일이고 운영자가 바꾼 것은 `compose.override.yaml`에 두었으므로 통째로 바꿔도 잃는 것이 없습니다.
2. `compose.override.yaml`에서 `widget-admin` 서비스의 `environment:`를 통째로 다시 정의했다면 `WIDGET_ADMIN_AGENT_OS_URL: http://serve:8000` 한 줄을 더합니다. 덧씌움 파일이 그 서비스의 환경 변수를 건드리지 않았다면 할 일이 없습니다.
3. `.env`의 `AGENT_OS_VERSION`을 새 판 번호로 바꾸고 `docker compose up -d --wait --wait-timeout 600`을 칩니다.

위젯 관리 서버에 새로 열리는 포트는 없습니다. 이 값은 컨테이너 안에서 `serve` 서비스를 부르는 주소이므로 밖에 노출되지 않고, 비밀 값도 아닙니다.
