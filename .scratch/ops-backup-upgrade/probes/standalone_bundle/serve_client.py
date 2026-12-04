"""serve 컨테이너 안에서 도는 작은 관리 API 손님. 표준 라이브러리만 쓴다.

낸 판(rc.6)의 이미지에서도 돈다. 두 프로브의 probe.sh 가 이렇게 부른다.

    docker compose exec -T -e OBU_NAME -e OBU_PASSWORD serve python - <동작> < serve_client.py

동작은 여섯이다.

- `login`: 로그인만 하고 `login <상태 번호>` 를 찍는다.
- `cookie`: 로그인하고 `cookie <Cookie 머리의 값>` 을 찍는다. 부르는 쪽이 파일로만 받는다.
- `plugins`: GET /plugins 의 에이전트 이름을 `agent <이름>` 줄로 찍는다.
- `run <에이전트> <요청>`: POST /runs 의 흐름에서 `run_id <식별자>` 와
  `end <끝 종류> <출력>` 을 찍는다.
- `traces`: GET /traces 의 실행 식별자를 `trace <식별자>` 줄로 찍는다.
- `accounts`: GET /accounts 의 계정 이름을 `account <이름>` 줄로 찍는다.

환경 변수 `OBU_COOKIE` 가 있으면 로그인하지 않고 그 값을 Cookie 머리로 싣는다.
옛 로그인 상태가 복원한 서버에서도 통하는지 보는 길이다. 응답이 200 이 아니면 `status <번호>` 만
찍는다.

서버는 컨테이너 안의 http://127.0.0.1:8000 이다(compose 의 healthcheck 와 같은 주소). `__Host-`
쿠키는 Secure 라 http 주소의 쿠키 단지가 다시 보내지 않으므로 Set-Cookie 의 `이름=값` 조각을 모아
Cookie 머리로 직접 싣는다(e2e 의 login.ts 와 같은 길). 비밀번호는 환경 변수로만 받고 찍지 않는다.
로그인이 204 가 아니면 `login <상태 번호>` 를 찍고 3 으로 끝난다.
"""

import json
import os
import sys
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:8000"


def call(
    method: str, path: str, body: object | None, cookie: str | None
) -> tuple[int, list[tuple[str, str]], bytes]:
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        request.add_header("Content-Type", "application/json")
    if cookie is not None:
        request.add_header("Cookie", cookie)
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            return response.status, list(response.headers.items()), response.read()
    except urllib.error.HTTPError as error:
        return error.code, list(error.headers.items()), error.read()


def login() -> str:
    given = os.environ.get("OBU_COOKIE")
    if given:
        return given
    status, headers, _ = call(
        "POST",
        "/auth/login",
        {"name": os.environ["OBU_NAME"], "password": os.environ["OBU_PASSWORD"]},
        None,
    )
    print(f"login {status}")
    if status != 204:
        sys.exit(3)
    pairs = [value.split(";")[0] for name, value in headers if name.lower() == "set-cookie"]
    return "; ".join(pair for pair in pairs if pair)


def listed(path: str, key: str) -> list[dict[str, object]] | None:
    status, _, raw = call("GET", path, None, COOKIE)
    print(f"status {status}")
    if status != 200:
        return None
    payload = json.loads(raw)
    return payload[key] if key else payload


def main() -> None:
    action = sys.argv[1]
    if action in ("login",):
        return
    if action == "cookie":
        print(f"cookie {COOKIE}")
        return
    if action == "plugins":
        for item in listed("/plugins", "") or []:
            if item.get("kind") == "agent":
                print(f"agent {item.get('name')}")
        return
    if action == "run":
        body = {"agent": sys.argv[2], "request": sys.argv[3]}
        status, _, raw = call("POST", "/runs", body, COOKIE)
        print(f"status {status}")
        for line in raw.decode("utf-8").splitlines():
            line = line.removeprefix("data:").strip()
            if not line.startswith("{"):
                continue
            event = json.loads(line)
            if event.get("type") == "run_started":
                print(f"run_id {event.get('run_id')}")
            if event.get("type") in ("run_finished", "run_failed"):
                print(f"end {event.get('type')} {event.get('output', '')}")
        return
    if action == "traces":
        for item in listed("/traces", "runs") or []:
            print(f"trace {item.get('run_id')}")
        return
    if action == "accounts":
        for item in listed("/accounts", "accounts") or []:
            print(f"account {item.get('name')}")
        return
    print(f"모르는 동작 {action}")
    sys.exit(2)


COOKIE = login()
main()
