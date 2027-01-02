// 두 묶음의 컨테이너 로그를 비밀 값을 가린 채 `test-results/compose-<폴더><꼬리>.log` 에 남긴다. 끄기 사례가 컨테이너를 없애기
// 앞(꼬리 `-before-down`)과, 준비의 거두기(stack.ts, 꼬리 없음)가 부른다.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Folder, SIDES } from "./folder.ts";
import { redact } from "./redact.ts";

export const LOGS = join(import.meta.dirname, "..", "test-results");

export async function saveLogs(
  bundle: string,
  secrets: readonly string[],
  suffix = "",
): Promise<void> {
  mkdirSync(LOGS, { recursive: true });
  for (const side of SIDES) {
    // 로그를 못 남겨도 부른 쪽의 일(내리기)은 이어 가야 다음 실행이 막히지 않는다.
    try {
      const logs = await new Folder(bundle, side).call(
        ["logs", "--no-color", "--timestamps"],
        120_000,
      );
      // 끄기 사례 뒤에는 컨테이너가 없어 글이 없다. 빈 파일을 남기지 않는다.
      if (logs.code === 0 && logs.stdout.trim() === "") {
        continue;
      }
      writeFileSync(
        join(LOGS, `compose-${side}${suffix}.log`),
        redact(`${logs.stdout}\n${logs.stderr}`, secrets),
      );
    } catch (error) {
      console.error(`${side} 의 로그를 남기지 못했다: ${String(error)}`);
    }
  }
}
