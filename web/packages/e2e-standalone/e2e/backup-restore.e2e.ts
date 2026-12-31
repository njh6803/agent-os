// 단독 배포 e2e 의 백업·복원 왕복(ops-backup-upgrade 티켓 14). 준비(stack.ts)가 띄운 배치에서 두 쪽을 서버 명령으로 백업해
// 서버 밖으로 꺼내고, 볼륨이 하나도 없는 새 배치(다른 프로젝트 이름)에 데이터베이스만 띄워 꺼낸 파일을 넣고, 두 쪽을 복원한 뒤
// 띄워 백업한 때와 같은지 본다. 명령은 배포 안내에 실을 꼴 그대로다(명세 "서버 명령", "배포 안내의 명령").
//
// 새 배치는 프록시를 띄우지 않는다. 발행 포트(80, 443, 3000, 8443, 8444)를 원본 배치가 쥐고 있고, 복원이 옮긴 것을 보는 데는 serve 와
// 위젯 관리 서버의 응답이면 된다. 두 서버는 포트를 발행하지 않으므로 컨테이너 안에서 읽는다(backups.ts 의 탐침).
//
// 파일 이름이 `backup-restore` 라 이 파일의 사례는 deployment.e2e.ts 보다 먼저 돈다. 원본 배치에는 실행 하나와 위젯 설정
// 하나와 백업 파일 둘이 남을 뿐이고, 뒤의 사례(토큰 끝점의 429 포함)가 보는 것을 바꾸지 않는다.

import { randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { createdBackupName, SERVE_PROBE, sha256Of, WIDGET_PROBE } from "./backups.ts";
import { Compose, succeed, type Outcome } from "./docker.ts";
import { ADMIN_ORIGIN, deployment, FIXTURE_AGENT, UP_WAIT_SECONDS } from "./env.ts";
import { saveLogsAtFailure } from "./failure-logs.ts";
import { loginCookie } from "./login.ts";

const MINUTE_MS = 60_000;
// 새 배치에 데이터베이스 둘을 올리고, worker 를 올리고, 서버 둘을 올리는(`up --wait` 셋) 상한의 합에 명령들과
// 내리기의 여유를 더한다. 평소에는 몇 분이면 끝나고 이 값은 최악의 경우다.
const ROUNDTRIP_TIMEOUT_MS = (3 * UP_WAIT_SECONDS + 300) * 1000;
const BACKUPS = "/data/backups";
const WIDGET_SITE = "roundtrip";

// worker 는 `.worker.lock` 을 쥔 동안 떠 있는 것이다. 다른 프로세스가 걸지 못하면 쥔 것이다. 걸리면 바로 놓아 worker 의
// 잠금 시도를 막지 않는다.
const WORKER_LOCK_PROBE = [
  "import fcntl",
  `f = open("${BACKUPS}/.worker.lock", "a+b")`,
  "try:",
  "    fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)",
  "except BlockingIOError:",
  '    print("held")',
  "else:",
  '    print("free")',
].join("\n");

// 배포 안내가 적는 폴더 인자 그대로다. 하나라도 빠지면 argparse 가 종료 코드 2 로 끝낸다.
const SERVE_FOLDERS = [
  "--plugins-root",
  "/app/plugins",
  "--traces",
  "/data/traces",
  "--backups",
  BACKUPS,
];

interface Side {
  /** compose 서비스 이름. 이미지의 `docker compose cp <서비스>:` 에도 쓴다. */
  readonly service: string;
  readonly createCommand: readonly string[];
  readonly restoreCommand: (name: string) => readonly string[];
}

const SERVE: Side = {
  service: "serve",
  createCommand: ["agent-os", "backup", "create", ...SERVE_FOLDERS],
  restoreCommand: (name) => ["agent-os", "backup", "restore", name, "--yes", ...SERVE_FOLDERS],
};
const WIDGET_ADMIN: Side = {
  service: "widget-admin",
  createCommand: ["widget-admin", "backup", "create", "--backups", BACKUPS],
  restoreCommand: (name) => [
    "widget-admin",
    "backup",
    "restore",
    name,
    "--yes",
    "--backups",
    BACKUPS,
  ],
};

function original(): Compose {
  const { project, dir, files } = deployment();
  return new Compose(project, dir, files);
}

/** 볼륨이 하나도 없는 새 배치. 프로젝트 이름만 다르고 배포 폴더(`.env` 와 사이트 파일)는 같다. */
function fresh(): Compose {
  const { project, dir, files } = deployment();
  return new Compose(`${project}-restore`, dir, files);
}

test.afterEach(async ({}, testInfo) => {
  await saveLogsAtFailure(testInfo, original());
});

/** `docker compose run --rm --no-deps -T` 로 일회용 컨테이너 하나를 돌린다. 터미널이 없어 `-T` 를 준다. */
function runOnce(
  target: Compose,
  rest: readonly string[],
  input?: string | Uint8Array,
): Promise<Outcome> {
  return target.call(["run", "--rm", "--no-deps", "-T", ...rest], 5 * MINUTE_MS, [], input);
}

async function runOk(
  target: Compose,
  rest: readonly string[],
  input?: string | Uint8Array,
): Promise<string> {
  const outcome = await runOnce(target, rest, input);
  expect(outcome.code, `${rest.join(" ")}\n${outcome.stderr}`).toBe(0);
  return outcome.stdout;
}

/** 백업 볼륨 안의 파일에 `--entrypoint` 로 명령 하나를 친다. 새 배치처럼 서비스 컨테이너가 없어도 된다. */
function inVolume(
  target: Compose,
  service: string,
  entrypoint: string,
  args: readonly string[],
): Promise<string> {
  return runOk(target, ["--entrypoint", entrypoint, service, ...args]);
}

async function volumeSha256(target: Compose, service: string, name: string): Promise<string> {
  const printed = await inVolume(target, service, "sha256sum", [`${BACKUPS}/${name}.tar`]);
  return printed.trim().split(/\s+/u)[0] ?? "";
}

interface Snapshot {
  /** 실행 목록 응답의 원문(열쇠를 정렬한 JSON). */
  readonly listing: string;
  readonly runIds: readonly string[];
  /** 실행마다 트레이스 상세 응답의 원문. */
  readonly details: string;
  /** 위젯 설정 응답의 원문. 사이트마다 하나다. */
  readonly widgets: readonly string[];
}

/** serve 컨테이너 안에서 로그인해 경로들을 읽는다. 비밀번호는 표준 입력으로만 간다. */
async function probeServe(target: Compose, paths: readonly string[]): Promise<string> {
  const { accountName, accountPassword } = deployment();
  return (
    await target.inService(
      "serve",
      ["python", "-c", SERVE_PROBE, "http://127.0.0.1:8000"],
      MINUTE_MS,
      `${accountName}\n${accountPassword}\n${paths.join("\n")}\n`,
    )
  ).trim();
}

function runIdsOf(raw: string): string[] {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || !("/traces" in parsed)) {
    throw new Error(`실행 목록이 없다: ${raw}`);
  }
  const page: unknown = parsed["/traces"];
  if (typeof page !== "object" || page === null || !("runs" in page) || !Array.isArray(page.runs)) {
    throw new Error(`실행 목록의 모양이 다르다: ${raw}`);
  }
  const runs: readonly unknown[] = page.runs;
  return runs.map((run) => {
    if (
      typeof run === "object" &&
      run !== null &&
      "run_id" in run &&
      typeof run.run_id === "string"
    ) {
      return run.run_id;
    }
    throw new Error(`실행 줄에 run_id 가 없다: ${JSON.stringify(run)}`);
  });
}

async function snapshot(target: Compose): Promise<Snapshot> {
  const listing = await probeServe(target, ["/traces"]);
  const runIds = runIdsOf(listing);
  const details = await probeServe(
    target,
    runIds.map((id) => `/traces/${id}`),
  );
  const widgets: string[] = [];
  for (const site of ["preview", WIDGET_SITE]) {
    widgets.push(
      (
        await target.inService("widget-admin", ["python", "-c", WIDGET_PROBE, site], MINUTE_MS)
      ).trim(),
    );
  }
  return { listing, runIds, details, widgets };
}

/** 위젯 쪽 데이터베이스에 이 사례의 사이트를 넣는다. 이미 있으면 그대로 둔다. */
async function insertWidgetSite(heading: string): Promise<void> {
  await original().inService("widget-admin-postgres", [
    "psql",
    "-U",
    "widget_admin",
    "-d",
    "widget_admin",
    "-v",
    "ON_ERROR_STOP=1",
    "-tAc",
    `INSERT INTO sites (name, agent, heading, theme) VALUES ('${WIDGET_SITE}', '${FIXTURE_AGENT}', '${heading}', 'jacho') ON CONFLICT (name) DO NOTHING`,
  ]);
}

/** 꺼낸 백업을 새 배치의 백업 볼륨에 배포 안내의 넣기 명령으로 넣고, 그 명령이 약속한 것을 본다. */
async function putAndCheck(
  target: Compose,
  side: Side,
  name: string,
  bytes: Uint8Array,
): Promise<void> {
  const label = `${side.service} 의 ${name}`;
  const hostSha = sha256Of(bytes);
  const put = (): Promise<Outcome> =>
    runOnce(
      target,
      ["--entrypoint", "sh", side.service, "-c", `set -C; cat > ${BACKUPS}/${name}.tar`],
      bytes,
    );

  const first = await put();
  expect(first.code, `${label} 넣기\n${first.stderr}`).toBe(0);
  // 서버 없이 `run` 이 볼륨을 처음 만들며 넣은 파일은 uid 10001 의 소유여야 두 서버가 읽는다.
  const owner = await inVolume(target, side.service, "stat", [
    "-c",
    "%u:%g",
    `${BACKUPS}/${name}.tar`,
  ]);
  expect(owner.trim(), `${label} 의 소유`).toBe("10001:10001");
  expect(await volumeSha256(target, side.service, name), `${label} 의 sha256`).toBe(hostSha);

  // 같은 이름을 한 번 더 넣으면 `set -C` 가 막아 0 이 아닌 코드로 끝나고, 먼저 넣은 파일은 그대로다.
  const again = await put();
  // 막힌 까닭까지 본다. 명세가 같은 이미지에서 잰 대로 `File exists` 와 종료 코드 2 여야 다른 실패와 갈린다.
  expect(again.code, `${label} 를 한 번 더 넣으면 막혀야 한다\n${again.stderr}`).toBe(2);
  expect(again.stderr, `${label} 를 한 번 더 넣을 때 막힌 까닭`).toContain("File exists");
  expect(await volumeSha256(target, side.service, name), `${label} 의 sha256 이 그대로`).toBe(
    hostSha,
  );

  // 지우는 명령으로 지우면 같은 이름으로 다시 들어가고 sha256 이 꺼낸 파일과 같다.
  await inVolume(target, side.service, "rm", [`${BACKUPS}/${name}.tar`]);
  const second = await put();
  expect(second.code, `${label} 를 지운 뒤 다시 넣기\n${second.stderr}`).toBe(0);
  expect(await volumeSha256(target, side.service, name), `${label} 를 다시 넣은 뒤 sha256`).toBe(
    hostSha,
  );
}

test("두 쪽을 서버 명령으로 백업해 꺼내고, 볼륨 없는 새 배치에 넣어 복원하면 같은 계정과 실행과 위젯 설정이 돌아온다", async ({
  request,
}, testInfo) => {
  test.setTimeout(ROUNDTRIP_TIMEOUT_MS);
  const { accountName, accountPassword } = deployment();
  const source = original();
  const target = fresh();
  const hostDir = mkdtempSync(join(tmpdir(), "agent-os-e2e-backups-"));
  let bodyFailed = false;

  try {
    // 1. 원본 배치에 실행 하나와 위젯 설정 하나를 만든다. 계정은 준비가 서버 명령으로 만들었다.
    const requestText = `roundtrip-${randomBytes(6).toString("hex")}`;
    const heading = `백업 복원 왕복 ${randomBytes(4).toString("hex")}`;
    await insertWidgetSite(heading);
    const cookie = await loginCookie(request, ADMIN_ORIGIN, accountName, accountPassword);
    const started = await request.post(`${ADMIN_ORIGIN}/api/runs`, {
      headers: { Cookie: cookie },
      data: { agent: FIXTURE_AGENT, request: requestText },
    });
    expect(started.status()).toBe(200);
    expect(await started.text()).toContain('"type":"run_finished"');

    const before = await snapshot(source);
    expect(before.runIds.length, "백업하기 전 실행이 하나도 없다").toBeGreaterThan(0);
    expect(before.details).toContain(requestText);
    expect(before.widgets[1]).toContain(heading);

    // 2. 두 쪽을 배포 안내의 명령 꼴로 백업하고 서버 밖으로 꺼낸다.
    const names = new Map<string, string>();
    for (const side of [SERVE, WIDGET_ADMIN]) {
      const printed = await runOk(source, [side.service, ...side.createCommand]);
      const name = createdBackupName(printed);
      names.set(side.service, name);
      const copied = await source.call(
        ["cp", `${side.service}:${BACKUPS}/${name}.tar`, hostDir],
        2 * MINUTE_MS,
      );
      expect(copied.code, `${side.service} 의 백업을 꺼내지 못했다\n${copied.stderr}`).toBe(0);
      // 백업에는 비밀번호 해시와 로그인 서명 키가 든다. 안내는 읽기를 여는 chmod 를 적지 않는다.
      chmodSync(join(hostDir, `${name}.tar`), 0o600);
    }

    // 3. 볼륨이 하나도 없는 새 배치에 데이터베이스만 띄운다.
    const volumes = await succeed(
      "docker",
      ["volume", "ls", "--quiet", "--filter", `label=com.docker.compose.project=${target.project}`],
      { timeoutMs: MINUTE_MS },
    );
    expect(volumes.trim(), "새 배치에 볼륨이 이미 있다").toBe("");
    await target.ensure(
      [
        "up",
        "--detach",
        "--wait",
        "--wait-timeout",
        String(UP_WAIT_SECONDS),
        "postgres",
        "widget-admin-postgres",
      ],
      (UP_WAIT_SECONDS + 60) * 1000,
    );

    // 4. 꺼낸 파일을 배포 안내의 넣기 명령으로 넣는다.
    for (const side of [SERVE, WIDGET_ADMIN]) {
      const name = names.get(side.service) ?? "";
      const bytes = readFileSync(join(hostDir, `${name}.tar`));
      await putAndCheck(target, side, name, bytes);
    }

    // 5. worker 가 떠 있으면 Agent OS 쪽 복원은 시작하지 않는다. worker 만 띄워(표를 올리는 migrate 가 먼저 끝난다)
    //    잠금을 쥔 것을 본 뒤 복원을 쳐 보고, 배포 안내의 멈추는 명령 그대로 멈춘다.
    await target.ensure(
      ["up", "--detach", "--wait", "--wait-timeout", String(UP_WAIT_SECONDS), "worker"],
      (UP_WAIT_SECONDS + 60) * 1000,
    );
    await expect
      .poll(
        async () =>
          (await target.inService("worker", ["python", "-c", WORKER_LOCK_PROBE], MINUTE_MS)).trim(),
        { timeout: MINUTE_MS },
      )
      .toBe("held");
    const refused = await runOnce(target, [
      SERVE.service,
      ...SERVE.restoreCommand(names.get(SERVE.service) ?? ""),
    ]);
    expect(refused.code, `worker 가 떠 있는데 복원이 끝났다\n${refused.stdout}`).toBe(1);
    expect(refused.stderr).toContain("서버나 worker가 떠 있거나");
    await target.ensure(["stop", "serve", "worker", "widget-admin"], 2 * MINUTE_MS);

    // 6. 두 쪽을 같은 폴더 인자와 `-T --yes` 로 복원한다.
    for (const side of [SERVE, WIDGET_ADMIN]) {
      const name = names.get(side.service) ?? "";
      const printed = await runOk(target, [side.service, ...side.restoreCommand(name)]);
      expect(printed, `${side.service} 의 복원 출력`).toContain("복원했다");
    }

    // 7. 서버를 띄운다. 복원이 표의 판을 그대로 데려왔으므로 migrate 는 올릴 것이 없이 끝난다.
    await target.ensure(
      [
        "up",
        "--detach",
        "--wait",
        "--wait-timeout",
        String(UP_WAIT_SECONDS),
        "serve",
        "widget-admin",
      ],
      (UP_WAIT_SECONDS + 60) * 1000,
    );

    // 8. 같은 계정으로 로그인되고, 실행 목록과 그 트레이스와 위젯 설정이 백업한 때와 같다.
    const after = await snapshot(target);
    expect(after.runIds).toEqual(before.runIds);
    expect(after.listing).toBe(before.listing);
    expect(after.details).toBe(before.details);
    expect(after.widgets).toEqual(before.widgets);
  } catch (error: unknown) {
    // 새 배치의 로그는 내리기 전에 남긴다. 내리면 컨테이너와 함께 사라지고, 원본 배치의 로그는 afterEach 가 받는다.
    try {
      const logs = await target.call(["logs", "--no-color", "--timestamps"], MINUTE_MS);
      writeFileSync(
        testInfo.outputPath("compose-restore-at-failure.log"),
        `${logs.stdout}\n${logs.stderr}`,
      );
    } catch (logError) {
      console.error(`새 배치의 로그를 남기지 못했다: ${String(logError)}`);
    }
    bodyFailed = true;
    throw error;
  } finally {
    const down = await target.call(
      ["down", "--volumes", "--remove-orphans", "--timeout", "10"],
      2 * MINUTE_MS,
    );
    rmSync(hostDir, { recursive: true, force: true, maxRetries: 5 });
    if (down.code !== 0) {
      const notice = `새 배치를 내리지 못했다. 남은 컨테이너와 볼륨을 직접 지운다:\n${down.stderr}`;
      // 본문이 이미 실패했으면 그 오류를 덮지 않고 알리기만 한다. 본문이 성공했으면 빨갛게 만든다.
      if (bodyFailed) {
        console.error(notice);
      } else {
        throw new Error(notice);
      }
    }
  }
});
