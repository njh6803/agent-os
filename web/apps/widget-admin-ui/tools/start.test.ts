// 시작 래퍼가 받는 인자와 단계의 차례. 판정의 표는 loopback.test.ts 가 재고, 여기서는 래퍼가 그 판정을 거쳐 next 에 넘길 인자를
// 다시 짓는지와, 시작 값을 읽는 단계가 next 를 부르기 전에 서는지를 본다. 프로세스를 띄우지 않는다(띄우는 것은
// start.spawn.test.ts).

import { describe, expect, test } from "vitest";
import { CASES, expectSignals, nameOf } from "../testing/container-network.ts";
import type { ContainerNetwork } from "./loopback.ts";
import { launch, type LaunchSteps, nextCommand } from "./start.ts";

// 예외가 꺼진 입력. 표지 파일도 환경 변수도 없다.
const OUTSIDE: ContainerNetwork = { imageMarker: false, env: undefined };

function refusal(argv: readonly string[]): string {
  const command = nextCommand(argv, "3200", OUTSIDE);
  if ("problem" in command) {
    return command.problem;
  }
  throw new Error(`${argv.join(" ")} 가 거부되지 않았다`);
}

describe("래퍼가 받는 인자", () => {
  test("루프백 호스트는 그대로 next 의 --hostname 으로 넘어간다", () => {
    expect(nextCommand(["start", "--hostname", "::1"], "3200", OUTSIDE)).toEqual({
      args: ["start", "--hostname", "::1"],
      serving: true,
      manifest: "fill",
    });
  });

  test("호스트를 주지 않으면 127.0.0.1 에 선다. next 의 기본값은 0.0.0.0 이다", () => {
    expect(nextCommand(["dev"], "3200", OUTSIDE)).toEqual({
      args: ["dev", "--hostname", "127.0.0.1"],
      serving: true,
      manifest: null,
    });
  });

  test("포트는 받은 그대로 넘어간다", () => {
    expect(nextCommand(["start", "-p", "3300", "-H", "::1"], "3200", OUTSIDE)).toEqual({
      args: ["start", "--hostname", "::1", "--port", "3300"],
      serving: true,
      manifest: "fill",
    });
  });

  test("루프백이 아닌 호스트는 next 에 넘기지 않고 구성 오류다", () => {
    expect(refusal(["dev", "--hostname", "0.0.0.0"])).toContain("ssh -L");
    expect(refusal(["dev", "--hostname=0.0.0.0"])).toContain("0.0.0.0");
  });

  test("SSH 포트 포워딩 안내는 준 포트, 없으면 next 가 쓸 포트를 싣는다", () => {
    expect(refusal(["dev", "--hostname", "0.0.0.0", "--port", "3300"])).toContain(
      "ssh -L 3300:127.0.0.1:3300",
    );
    expect(refusal(["dev", "--hostname", "0.0.0.0"])).toContain("ssh -L 3200:127.0.0.1:3200");
  });

  test("바인딩을 바꿀 수 있는 다른 인자는 넘기지 않고 구성 오류다", () => {
    // next 의 --inspect 는 [[host:]port] 를 받아 디버거를 LAN 에 열 수 있다.
    const problem = refusal(["dev", "--inspect", "0.0.0.0:9229"]);

    expect(problem).toContain("--inspect");
    expect(problem).toContain("--hostname");
  });

  test("dev, build, start 가 아닌 명령은 구성 오류다", () => {
    expect(refusal([])).toContain("dev");
    expect(refusal(["lint"])).toContain("lint");
    expect(refusal(["dev", "start"])).toContain("start");
  });
});

describe("build 명령", () => {
  test("서지 않는 build 는 인자를 그대로 두고 빌드가 끝나면 목록 원본을 남긴다", () => {
    expect(nextCommand(["build"], "3200", OUTSIDE)).toEqual({
      args: ["build"],
      serving: false,
      manifest: "keep",
    });
  });

  test("build 는 호스트와 포트를 받지 않는다", () => {
    expect(refusal(["build", "--hostname", "127.0.0.1"])).toContain("build");
    expect(refusal(["build", "--port", "3300"])).toContain("build");
  });
});

// 사례 표(tests/fixtures/container_network/cases.json)의 듣는 주소. 판정 함수만이 아니라 래퍼가 그 판정을 거쳐 next 에
// 넘기는지를 본다. 표를 읽는 쪽이 loopback.test.ts 와 둘인 것은 래퍼가 판정을 부르는 자리가 따로이기 때문이다.
describe("래퍼가 읽는 컨테이너 네트워크 예외의 사례 표", () => {
  for (const item of CASES.binding) {
    test(nameOf(item), () => {
      const command = nextCommand(["start", "--hostname", item.host], "3200", {
        imageMarker: item.marker,
        env: item.env,
      });

      if (item.verdict === "ok") {
        expect(command).toEqual({
          args: ["start", "--hostname", item.host],
          serving: true,
          manifest: "fill",
        });
      } else if ("problem" in command) {
        expectSignals(command.problem, CASES.bindingSignals, item);
      } else {
        throw new Error("거부되지 않았다");
      }
    });
  }
});

// 단계의 차례. 어느 단계든 실패하면 그 뒤 단계와 next 를 부르지 않는다.
describe("단계의 차례", () => {
  /** 부른 단계를 차례로 적는 가짜 단계. `failing` 단계는 던진다. */
  function recorder(failing?: keyof LaunchSteps): { steps: LaunchSteps; calls: string[] } {
    const calls: string[] = [];
    const step = <Result>(name: keyof LaunchSteps, result: Result) => {
      return (...args: unknown[]): Result => {
        calls.push(args.length === 0 ? name : `${name}(${args.map(String).join(",")})`);
        if (failing === name) {
          throw new Error(`${name} 실패`);
        }
        return result;
      };
    };
    return {
      calls,
      steps: {
        upstream: step("upstream", "http://127.0.0.1:8200"),
        startValues: step("startValues", undefined),
        manifest: step("manifest", undefined),
        keep: step("keep", undefined),
        run: step("run", undefined),
      },
    };
  }

  test("start: 시작 값을 읽고, 상류로 목록 사본을 쓰고, next 를 부른다", async () => {
    const { steps, calls } = recorder();

    await launch({ args: ["start"], serving: true, manifest: "fill" }, steps);

    expect(calls).toEqual([
      "upstream",
      "startValues",
      "manifest(http://127.0.0.1:8200)",
      "run(start)",
    ]);
  });

  test("dev: 시작 값을 읽고 목록은 다루지 않는다", async () => {
    const { steps, calls } = recorder();

    await launch({ args: ["dev"], serving: true, manifest: null }, steps);

    expect(calls).toEqual(["upstream", "startValues", "run(dev)"]);
  });

  test("build: 시작 값을 읽지 않고 원본 처리기를 등록한 뒤 next 를 부른다", async () => {
    const { steps, calls } = recorder();

    await launch({ args: ["build"], serving: false, manifest: "keep" }, steps);

    expect(calls).toEqual(["keep", "run(build)"]);
  });

  for (const failing of ["upstream", "startValues", "manifest", "keep"] as const) {
    test(`${failing} 단계가 실패하면 next 를 부르지 않는다`, async () => {
      const { steps, calls } = recorder(failing);

      await expect(
        launch(
          failing === "keep"
            ? { args: ["build"], serving: false, manifest: "keep" }
            : { args: ["start"], serving: true, manifest: "fill" },
          steps,
        ),
      ).rejects.toThrow(`${failing} 실패`);

      expect(calls.some((call) => call.startsWith("run"))).toBe(false);
    });
  }

  test("상류를 읽지 못하면 목록 사본을 쓰지 않는다", async () => {
    const { steps, calls } = recorder("upstream");

    await expect(
      launch({ args: ["start"], serving: true, manifest: "fill" }, steps),
    ).rejects.toThrow();

    expect(calls.some((call) => call.startsWith("manifest"))).toBe(false);
  });
});
