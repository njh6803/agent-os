// 통합 배포 e2e 가 띄운 두 묶음을 운영자처럼 다루고 들여다보는 길. 관리 명령, Docker, 컨테이너 안의 요청을 부른다.
// 비밀 값은 명령의 인자와 실패 글에 싣지 않는다(원칙 V). 컨테이너에 넘길 토큰은 표준 입력으로만 간다.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Outcome, run, succeed } from "@agent-os/e2e-standalone/docker";
import { envValue } from "./checks.ts";
import { Folder, operatorEnv, type Side, SIDES } from "./folder.ts";

const MINUTE_MS = 60_000;

/** 묶음에서 나온 관리 명령을 운영자처럼 묶음 폴더에서 친다. 표준 입력은 터미널이 아니라 묻지 않는다. */
export function manageOutcome(
  bundle: string,
  args: readonly string[],
  timeoutMs = 10 * MINUTE_MS,
): Promise<Outcome> {
  return run("bash", ["manage.sh", ...args], { cwd: bundle, env: operatorEnv(), timeoutMs });
}

/** `manageOutcome` 에 종료 0 을 요구하고 표준 출력을 준다. `extra` 는 셸이 내보낸 환경 변수다. */
export function manage(
  bundle: string,
  args: readonly string[],
  timeoutMs = 10 * MINUTE_MS,
  extra: Readonly<Record<string, string>> = {},
): Promise<string> {
  return succeed("bash", ["manage.sh", ...args], {
    cwd: bundle,
    env: { ...operatorEnv(), ...extra },
    timeoutMs,
  });
}

/** 프로젝트의 도는 컨테이너 ID. */
export function runningContainerIds(side: Side): Promise<readonly string[]> {
  return containerIds(side, []);
}

/** 프로젝트의 컨테이너 ID. 멈춘 것까지다. */
export function allContainerIds(side: Side): Promise<readonly string[]> {
  return containerIds(side, ["--all"]);
}

async function containerIds(side: Side, options: readonly string[]): Promise<readonly string[]> {
  const printed = await succeed(
    "docker",
    ["ps", ...options, "--quiet", "--filter", `label=com.docker.compose.project=${side}`],
    { timeoutMs: MINUTE_MS },
  );
  return lines(printed);
}

/** 두 프로젝트의 볼륨 이름. 글자순이다. */
export async function volumeNames(): Promise<readonly string[]> {
  const found: string[] = [];
  for (const side of SIDES) {
    const printed = await succeed(
      "docker",
      ["volume", "ls", "--quiet", "--filter", `label=com.docker.compose.project=${side}`],
      { timeoutMs: MINUTE_MS },
    );
    found.push(...lines(printed));
  }
  return found.toSorted();
}

function lines(printed: string): readonly string[] {
  return printed
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

const LIST_FILES = `
import pathlib, sys
root = pathlib.Path(sys.argv[1])
for path in sorted(root.rglob("*")):
    hidden = any(part.startswith(".") for part in path.relative_to(root).parts)
    if path.is_file() and path.stat().st_size > 0 and not hidden:
        print(path.relative_to(root))
`;

/** 백업이 쌓이는 세 곳. */
export const BACKUP_PLACES = [
  { name: "Agent OS", side: "agent-os", service: "serve", dir: "/data/backups" },
  { name: "위젯 관리 서버", side: "agent-os", service: "widget-admin", dir: "/data/backups" },
  { name: "문서 검색 서버", side: "rag-engine", service: "server", dir: "/backups" },
] as const;

/** 세 곳의 백업 폴더에 든 파일. 빈 파일과 숨은 파일(잠금), 숨은 폴더 안의 파일은 빼고 센다. */
export async function backupFiles(bundle: string): Promise<ReadonlyMap<string, readonly string[]>> {
  const found = new Map<string, readonly string[]>();
  for (const place of BACKUP_PLACES) {
    const printed = await new Folder(bundle, place.side).inService(place.service, [
      "python",
      "-c",
      LIST_FILES,
      place.dir,
    ]);
    found.set(place.name, lines(printed));
  }
  return found;
}

// 두 `.env` 에 든 비밀 값의 이름. 서명 키(위젯 테스트 페이지의 개인 키)는 `.env` 가 아니라 파일에 있어, 진단 사례가 개인 키
// 블록의 머리 글로 본다.
const SECRET_NAMES = {
  "agent-os": [
    "AGENT_OS_DATABASE_PASSWORD",
    "WIDGET_ADMIN_DATABASE_PASSWORD",
    "DOC_SEARCH_AUTHORIZATION",
    "MODEL_SERVER_API_KEY",
  ],
  "rag-engine": ["POSTGRES_PASSWORD", "QDRANT_API_KEY"],
} as const satisfies Record<Side, readonly string[]>;

// 값이 이보다 짧으면 "폴더에 없다"가 아무것도 말하지 않는다.
const MIN_SECRET_LENGTH = 16;

export interface Secret {
  readonly name: string;
  readonly value: string;
}

/**
 * 시험이 처음 채우기로 만든 두 `.env` 의 비밀 값. 버릴 배치의 것이고, 값은 이 프로세스 안에서 견주는 데만 쓴다. 검색 토큰은
 * `Bearer ` 를 뗀 토큰이다.
 */
export function deploymentSecrets(bundle: string): readonly Secret[] {
  return SIDES.flatMap((side) => {
    const text = readFileSync(join(bundle, side, ".env"), "utf-8");
    return SECRET_NAMES[side].map((name) => {
      const value = envValue(text, name).replace(/^Bearer /u, "");
      if (value.length < MIN_SECRET_LENGTH) {
        throw new Error(`${side}/.env 의 ${name} 이 비었거나 짧다`);
      }
      return { name: `${side} 의 ${name}`, value };
    });
  });
}

/** `deploymentSecrets` 가운데 그 폴더의 그 이름의 값. */
export function secretValue(bundle: string, side: Side, name: string): string {
  const found = deploymentSecrets(bundle).find((secret) => secret.name === `${side} 의 ${name}`);
  if (found === undefined) {
    throw new Error(`비밀 값의 이름이 목록에 없다: ${side} 의 ${name}`);
  }
  return found.value;
}

// 표준 입력의 첫 줄(토큰)을 `Authorization` 에 실어 문서 검색 서버를 한 번 부르고, 상태 코드와 본문을 찍는다.
const CALL_SEARCH = `
import sys, urllib.error, urllib.request
method, url = sys.argv[1], sys.argv[2]
token = sys.stdin.readline().strip()
request = urllib.request.Request(url, method=method, headers={"Authorization": "Bearer " + token})
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
try:
    with opener.open(request, timeout=20) as response:
        print(response.status)
        print(response.read().decode())
except urllib.error.HTTPError as error:
    print(error.code)
    print(error.read().decode())
`;

/** `serve` 컨테이너에서 잇는 네트워크 안의 문서 검색 서버를 부른다. */
export async function callSearch(
  bundle: string,
  token: string,
  method: "GET" | "DELETE",
  path: string,
): Promise<{ readonly status: number; readonly body: string }> {
  const printed = await new Folder(bundle, "agent-os").inService(
    "serve",
    ["python", "-c", CALL_SEARCH, method, `http://rag-engine:8000${path}`],
    MINUTE_MS,
    `${token}\n`,
  );
  const at = printed.indexOf("\n");
  return { status: Number(printed.slice(0, at)), body: printed.slice(at + 1) };
}

const MIN_LOG_LINE = 40;

/** 두 프로젝트의 컨테이너 로그에서 긴 줄. 서로 다른 것만 준다. */
export async function logLines(bundle: string): Promise<readonly string[]> {
  const found = new Set<string>();
  for (const side of SIDES) {
    const logs = await new Folder(bundle, side).call(
      ["logs", "--no-color", "--no-log-prefix"],
      2 * MINUTE_MS,
    );
    if (logs.code !== 0) {
      throw new Error(`${side} 의 로그를 읽지 못했다: 종료 ${String(logs.code)}`);
    }
    for (const line of lines(`${logs.stdout}\n${logs.stderr}`)) {
      if (line.length >= MIN_LOG_LINE) {
        found.add(line);
      }
    }
  }
  return [...found];
}
