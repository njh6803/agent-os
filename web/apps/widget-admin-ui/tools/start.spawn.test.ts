// 시작 래퍼를 실제 프로세스로 띄운다. 판정은 loopback.test.ts 가, 인자와 단계의 차례는 start.test.ts 가 잰다. 여기서는 거부가
// next 를 띄우기 전에 끝나는지, 곧 포트를 열지 않고 next 의 첫 줄도 찍지 않는지를 본다. 운영체제별 명령(taskkill, netstat)에
// 기대지 않는다. 윈도우와 CI 의 ubuntu 에서 같이 돈다.

import { spawnSync } from "node:child_process";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ADMIN_ADDRESS_ENV, PORTAL_ADDRESS_ENV } from "../lib/start-values.ts";
import { CASES, expectSignals, nameOf } from "../testing/container-network.ts";
import { UPSTREAM_ENV } from "./loopback.ts";

const START = join(import.meta.dirname, "start.ts");

/** 지금 비어 있는 루프백 포트. 잡았다 놓는다. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => {
        if (address === null || typeof address === "string") {
          reject(new Error("포트를 받지 못했다"));
        } else {
          resolve(address.port);
        }
      });
    });
  });
}

/** 그 포트에서 듣는 것이 있는가. 연결을 시도만 한다. */
function listening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => {
      resolve(false);
    });
  });
}

/** 이 프로세스의 환경에서 시작 값 셋을 비우고 `extra` 를 얹는다. 시험 PC 의 환경이 결과를 바꾸지 않게 한다. */
function cleanEnv(extra: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const name of [UPSTREAM_ENV, ADMIN_ADDRESS_ENV, PORTAL_ADDRESS_ENV]) {
    Reflect.deleteProperty(env, name);
  }
  return { ...env, ...extra };
}

test("루프백이 아닌 호스트로 띄우면 포트를 열지 않고 실패 종료 코드로 끝난다", async () => {
  const port = await freePort();

  // next 가 떴다면 이 프로세스는 스스로 끝나지 않는다. 시간 제한에 걸리면 status 가 null 이다.
  const run = spawnSync(
    process.execPath,
    [START, "dev", "--hostname", "0.0.0.0", "--port", String(port)],
    {
      encoding: "utf-8",
      timeout: 30_000,
      env: cleanEnv({ [UPSTREAM_ENV]: "http://127.0.0.1:8200" }),
    },
  );

  expect(run.status).toBe(1);
  expect(run.stderr).toContain("0.0.0.0");
  expect(run.stderr).toContain(`ssh -L ${String(port)}:127.0.0.1:${String(port)}`);
  // next 의 첫 줄(판과 주소)이 없다. next 를 부르기 전에 끝났다.
  expect(run.stdout).toBe("");
  expect(await listening(port)).toBe(false);
});

// 사례 표(tests/fixtures/container_network/cases.json)의 거부 사례 가운데 표지 파일이 없는 것. 환경에서 온 값이 진입점까지
// 닿는지를 본다. 표지 파일은 `/etc` 에 있어 시험이 만들지 못하므로 있는 쪽은 loopback.test.ts 의 순수 함수가 본다. 받는 사례는
// next 가 떠서 스스로 끝나지 않으므로 띄우지 않는다.
for (const item of CASES.binding.filter(
  ({ marker, env, verdict }) => !marker && env !== undefined && verdict !== "ok",
)) {
  test(`환경에서 온 값이 진입점에서 거부된다: ${nameOf(item)}`, () => {
    const run = spawnSync(process.execPath, [START, "dev", "--hostname", item.host], {
      encoding: "utf-8",
      timeout: 30_000,
      env: cleanEnv({ [UPSTREAM_ENV]: "http://127.0.0.1:8200", [CASES.envName]: item.env ?? "" }),
    });

    expect(run.status).toBe(1);
    expectSignals(run.stderr, CASES.bindingSignals, item);
    expect(run.stdout).toBe("");
  });
}

test("포트를 주지 않으면 SSH 포트 포워딩 안내는 next 가 쓸 PORT 를 싣는다", () => {
  const run = spawnSync(process.execPath, [START, "dev", "--hostname", "0.0.0.0"], {
    encoding: "utf-8",
    timeout: 30_000,
    env: cleanEnv({ PORT: "3456" }),
  });

  expect(run.status).toBe(1);
  expect(run.stderr).toContain("ssh -L 3456:127.0.0.1:3456");
});

// 위젯 관리 서버의 주소는 없으면 뜨지 않는다. 이미지에 굳히지 않고 컨테이너가 뜰 때 받으므로(티켓 03), 없는 채 떠서 중계가
// 아무 데로나 가는 일이 없어야 한다.
for (const command of ["dev", "start"]) {
  test(`위젯 관리 서버의 주소가 없으면 ${command} 는 포트를 열지 않고 환경 변수의 이름을 말하며 끝난다`, async () => {
    const port = await freePort();

    const run = spawnSync(process.execPath, [START, command, "--port", String(port)], {
      encoding: "utf-8",
      timeout: 30_000,
      env: cleanEnv(),
    });

    expect(run.status).toBe(1);
    expect(run.stderr).toContain(UPSTREAM_ENV);
    expect(run.stdout).toBe("");
    expect(await listening(port)).toBe(false);
  });
}

test("화면이 링크로 쓰는 시작 값이 틀리면 포트를 열지 않고 그 환경 변수의 이름을 말하며 끝난다", async () => {
  const port = await freePort();

  const run = spawnSync(process.execPath, [START, "dev", "--port", String(port)], {
    encoding: "utf-8",
    timeout: 30_000,
    env: cleanEnv({
      [UPSTREAM_ENV]: "http://127.0.0.1:8200",
      [ADMIN_ADDRESS_ENV]: "admin.example.com",
    }),
  });

  expect(run.status).toBe(1);
  expect(run.stderr).toContain(ADMIN_ADDRESS_ENV);
  expect(run.stdout).toBe("");
  expect(await listening(port)).toBe(false);
});
