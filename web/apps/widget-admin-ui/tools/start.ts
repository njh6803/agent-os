/**
 * 위젯 관리 화면의 시작 래퍼. 앱의 `dev`·`build`·`start` 스크립트가 이것을 거친다(ADR 0019, ADR 0011 의 2026-09-28 이력,
 * portal-admin 티켓 03).
 *
 * - `dev`·`start` 는 관리 화면의 래퍼와 같은 모양이다. 바인딩 호스트가 루프백이 아니면 next 를 부르기 전에 구성 오류로 끝나고
 *   SSH 포트 포워딩을 안내한다. 호스트를 주지 않으면 `127.0.0.1` 이다. `next dev`·`next start` 는 인자 없이 `0.0.0.0` 과 `[::]`
 *   에 서서, 로그인 쿠키를 든 중계가 LAN 에 평문으로 열린다. 컨테이너 이미지 안에서는 예외 하나로 `0.0.0.0` 도 받는다(표지
 *   파일과 환경 변수가 함께 있을 때만, `loopback.ts` 의 `ContainerNetwork`).
 * - 서는 `dev`·`start` 는 그 전에 시작 값을 읽는다. 위젯 관리 서버의 주소(`WIDGET_ADMIN_UI_SERVER_URL`)는 없으면 뜨지 않고, 화면이
 *   링크로 쓰는 둘(`lib/start-values.ts`)은 없어도 뜨지만 틀린 값이면 뜨지 않는다. 셋 모두 이미지에 굳히지 않고 컨테이너가 뜰
 *   때 받는다.
 * - `build` 는 시작 값을 읽지 않는다. 중계 규칙의 목적지를 자리표시 출처로 굳히고(`next.config.ts`), 래퍼가 빌드가 끝날 때 경로
 *   목록의 원본을 남긴다(`manifest.ts` 의 `keepOriginalOnExit`, 까닭은 그 파일의 머리 주석). `start` 는 시작 값을 읽은 뒤 그 원본에서
 *   목적지를 받은 상류로 바꾼 사본을 Next 가 읽는 자리에 쓴다. 바꿀 자리가 기대와 다르면 사본을 쓰지 않고 까닭을 찍은 채 종료
 *   코드 1로 끝난다. 그래서 한 번 지은 이미지를 상류만 바꿔 가며 다시 띄운다.
 *
 * 받는 인자는 `--hostname`(`-H`)과 `--port`(`-p`) 둘뿐이고 `build` 는 둘 다 받지 않는다. next 에 넘기는 인자는 받은 것을 옮기지
 * 않고 판정한 값으로 다시 짓는다. 그 밖의 인자는 구성 오류다. next 의 `--inspect [[host:]port]` 는 서버의 디버거를 LAN 에 열 수
 * 있다. 다른 인자가 필요하면 `next` 를 직접 띄운다. 그것은 래퍼가 막지 못한다(ADR 0019).
 *
 * 판정을 지나면 next CLI 를 자식 프로세스가 아니라 이 프로세스에서 부른다. 래퍼와 next CLI 가 한 프로세스라 신호와 종료 코드가
 * next 의 것 그대로이고, 신호를 넘기는 코드가 없다. `next dev` 가 서버를 자식으로 띄우고 거두는 것은 next 의 몫이다.
 *
 * 사용: node tools/start.ts <dev|build|start> [--hostname <호스트>] [--port <포트>]
 */

import { createRequire } from "node:module";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { startValuesFrom } from "../lib/start-values.ts";
import {
  bindingProblem,
  type ContainerNetwork,
  currentNetwork,
  DEFAULT_HOST,
  UPSTREAM_ENV,
  upstreamOf,
} from "./loopback.ts";
import { keepOriginalOnExit, writeServedManifest } from "./manifest.ts";

const APP = dirname(import.meta.dirname);
const SERVING: readonly string[] = ["dev", "start"];
const USAGE =
  "위젯 관리 화면의 시작 래퍼는 dev·build·start 하나를 받고, dev 와 start 만 --hostname(-H), --port(-p)를 받는다.";

/**
 * 경로 목록으로 할 일. `keep` 은 빌드가 끝날 때 원본을 남기는 것, `fill` 은 서비스 시작이 원본에서 중계 규칙의 목적지를 받은
 * 상류로 바꾼 사본을 쓰는 것이다(`manifest.ts`). 개발 서버는 산출물이 없어 목록을 다루지 않는다.
 */
export type ManifestStep = "keep" | "fill" | null;

/**
 * next CLI 에 넘길 인자와 그 전에 할 일, 또는 띄우지 않을 까닭. `serving` 은 서는 명령이라 시작 값을 읽는다는 것이다. `manifest`
 * 는 경로 목록으로 할 일이다.
 */
export type NextCommand =
  | {
      readonly args: readonly string[];
      readonly serving: boolean;
      readonly manifest: ManifestStep;
    }
  | { readonly problem: string };

/**
 * 래퍼가 받은 인자를 판정한다. `defaultPort` 는 포트를 주지 않았을 때 next 가 쓸 포트이고 SSH 안내에만 싣는다. `network` 는
 * 루프백 규칙의 예외를 켜는 두 입력이다(`loopback.ts` 의 `ContainerNetwork`). `build` 는 서지 않아 보지 않는다.
 */
export function nextCommand(
  argv: readonly string[],
  defaultPort: string,
  network: ContainerNetwork,
): NextCommand {
  const parsed = parse(argv);
  if ("problem" in parsed) {
    return parsed;
  }
  const { positionals, values } = parsed;
  const [command] = positionals;
  if (positionals.length !== 1 || command === undefined) {
    return { problem: `${USAGE} 받은 명령: ${positionals.join(" ") || "없음"}` };
  }
  if (command === "build") {
    if (values.hostname !== undefined || values.port !== undefined) {
      return { problem: `${USAGE} build 는 서지 않아 호스트와 포트를 받지 않는다` };
    }
    return { args: ["build"], serving: false, manifest: "keep" };
  }
  if (!SERVING.includes(command)) {
    return { problem: `${USAGE} 받은 명령: ${command}` };
  }
  const host = values.hostname ?? DEFAULT_HOST;
  const problem = bindingProblem(host, values.port ?? defaultPort, network);
  if (problem !== null) {
    return { problem };
  }
  const port = values.port === undefined ? [] : ["--port", values.port];
  return {
    args: [command, "--hostname", host, ...port],
    serving: true,
    manifest: command === "start" ? "fill" : null,
  };
}

function parse(argv: readonly string[]) {
  try {
    return parseArgs({
      args: [...argv],
      options: {
        hostname: { type: "string", short: "H" },
        port: { type: "string", short: "p" },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (error: unknown) {
    return { problem: `${USAGE}\n  ${error instanceof Error ? error.message : String(error)}` };
  }
}

/** 판정을 지난 인자로 next CLI 를 이 프로세스에서 부른다. next 의 진입점은 적재될 때 `process.argv` 를 읽는다. */
function runNext(args: readonly string[]): void {
  const load = createRequire(import.meta.url);
  const bin = load.resolve("next/dist/bin/next");
  process.chdir(APP);
  process.argv = [process.execPath, bin, ...args];
  load(bin);
}

/** 시작 값 읽기, 사본 쓰기, 원본 처리기 등록, next 부르기. 시험은 바꿔 끼워 차례를 본다. */
export interface LaunchSteps {
  /** 위젯 관리 서버의 출처. 없거나 판정에 걸리면 던진다. */
  readonly upstream: () => string;
  /** 화면이 링크로 쓰는 시작 값 둘. 틀린 값이면 던진다. */
  readonly startValues: () => void;
  /** 서비스 시작이 원본에서 중계 규칙의 목적지를 받은 상류로 바꾼 사본을 쓴다. 바꿀 자리가 기대와 다르면 던진다. */
  readonly manifest: (origin: string) => void;
  /** 빌드가 끝나는 때 원본을 남기게 처리기를 등록한다. */
  readonly keep: () => void;
  readonly run: (args: readonly string[]) => void;
}

const REAL_STEPS: LaunchSteps = {
  upstream: () => {
    const found = upstreamOf(process.env[UPSTREAM_ENV], currentNetwork());
    if ("problem" in found) {
      throw new Error(found.problem);
    }
    return found.origin;
  },
  startValues: () => {
    const found = startValuesFrom(process.env);
    if ("problem" in found) {
      throw new Error(found.problem);
    }
  },
  manifest: (origin) => {
    writeServedManifest(APP, origin);
  },
  keep: () => {
    keepOriginalOnExit(APP);
  },
  run: runNext,
};

/**
 * 판정을 지난 명령을 따른다. 서는 명령이면 시작 값을 먼저 읽고, 서비스 시작이면 읽은 상류로 경로 목록의 사본을 쓴다. 빌드면
 * 원본 처리기를 등록한다. 그 뒤에 next 를 부른다. 어느 단계든 실패하면 그 뒤 단계와 next 를 부르지 않는다. 시작 값을 먼저 읽는
 * 까닭은 틀린 값이면 사본을 쓰기 전에 같은 진단으로 끝내려는 것이다.
 */
export function launch(
  command: Exclude<NextCommand, { readonly problem: string }>,
  steps: LaunchSteps = REAL_STEPS,
): Promise<void> {
  try {
    if (command.serving) {
      const origin = steps.upstream();
      steps.startValues();
      if (command.manifest === "fill") {
        steps.manifest(origin);
      }
    }
    if (command.manifest === "keep") {
      steps.keep();
    }
    steps.run(command.args);
    return Promise.resolve();
  } catch (error: unknown) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

if (import.meta.main) {
  const command = nextCommand(
    process.argv.slice(2),
    process.env["PORT"] ?? "3000",
    currentNetwork(),
  );
  if ("problem" in command) {
    console.error(command.problem);
    process.exitCode = 1;
  } else {
    launch(command).catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
  }
}
