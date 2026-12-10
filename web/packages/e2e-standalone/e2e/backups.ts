// 백업·복원 왕복 사례(backup-restore.e2e.ts)가 쓰는 순수한 도우미. docker 를 부르지 않는다.

import { createHash } from "node:crypto";

// `agent-os backup create` 와 `widget-admin backup create` 가 성공하면 표준 출력에 찍는 줄이다.
const CREATED = /^백업을 만들었다: (\S+)$/mu;
// 백업 이름은 파일 이름 하나다. 경로 조각이 든 이름은 `<이름>.tar` 를 다른 자리로 보내므로 명령에 싣기 전에 거른다.
const NAME = /^[0-9A-Za-z][0-9A-Za-z._-]*$/u;

/** 만들기 명령의 표준 출력에서 백업 이름을 뽑는다. 줄이 없으면 출력을, 이름이 파일 이름 하나가 아니면 그 이름을 실어 던진다. */
export function createdBackupName(stdout: string): string {
  const name = CREATED.exec(stdout)?.[1];
  if (name === undefined) {
    throw new Error(`백업 이름 줄이 없다:\n${stdout}`);
  }
  if (!NAME.test(name) || name.includes("..")) {
    throw new Error(`백업 이름이 파일 이름 하나가 아니다: ${name}`);
  }
  return name;
}

export function sha256Of(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * serve 컨테이너 안에서 도는 탐침. 표준 입력의 첫 줄이 계정 이름, 둘째 줄이 비밀번호, 나머지 줄이 읽을 경로다. 로그인해서 받은
 * 쿠키를 `Cookie` 머리로 실어 경로마다 GET 하고, 경로를 열쇠로 한 JSON 하나를 찍는다. 비밀번호가 인자로 가지 않도록 표준
 * 입력으로 받는다. 이 컨테이너 안의 요청은 프록시를 지나지 않아 `Origin` 도 `Sec-Fetch-Site` 도 달지 않는다(요청 출처 검사를
 * 지난다). `__Host-` 쿠키는 `Secure` 라 http 주소에서 쿠키 저장소가 보내 주지 않으므로 `Set-Cookie` 줄을 직접 이어 싣는다.
 */
export const SERVE_PROBE = `
import json, sys, urllib.request
base = sys.argv[1]
name = sys.stdin.readline().rstrip("\\n")
password = sys.stdin.readline().rstrip("\\n")
paths = [line.strip() for line in sys.stdin if line.strip()]
login = urllib.request.Request(
    base + "/auth/login",
    data=json.dumps({"name": name, "password": password}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
with urllib.request.urlopen(login, timeout=20) as response:
    cookie = "; ".join(v.split(";")[0] for v in response.headers.get_all("Set-Cookie") or [])
found = {}
for path in paths:
    request = urllib.request.Request(base + path, headers={"Cookie": cookie})
    with urllib.request.urlopen(request, timeout=20) as response:
        found[path] = json.loads(response.read().decode())
print(json.dumps(found, sort_keys=True))
`.trim();

/** 위젯 관리 서버 컨테이너 안에서 위젯 설정 하나를 읽어 찍는 한 줄. 사이트 이름은 인자다. */
export const WIDGET_PROBE =
  "import sys, urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8100/widget-settings/' + sys.argv[1], timeout=20).read().decode())";
