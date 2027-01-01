// 배포 e2e 가 Agent OS 의 첫 계정을 만드는 길. 배포 안내가 운영자에게 시키는 서버 명령 그대로이고, 비밀번호는 표준 입력으로만
// 넣는다. 단독 배포 e2e 와 통합 배포 e2e(`@agent-os/e2e-reference`)가 함께 쓴다.

import { randomBytes } from "node:crypto";

const ACCOUNT_TIMEOUT_MS = 120_000;

/** 배포의 서비스 하나에서 명령을 치는 것. `Compose` 가 이 모양이다. */
export interface ServiceRunner {
  readonly inService: (
    service: string,
    command: readonly string[],
    timeoutMs?: number,
    input?: string,
  ) => Promise<string>;
}

/** 규칙(대문자, 숫자, 특수문자 하나씩, 8자 이상)을 채우는 머리에 무작위 꼬리를 붙인 비밀번호. */
export function newAccountPassword(): string {
  return `Aa1!${randomBytes(12).toString("hex")}`;
}

export async function createSystemAdmin(
  target: ServiceRunner,
  name: string,
  password: string,
): Promise<void> {
  await target.inService(
    "serve",
    ["agent-os", "operator", "system-admin", name],
    ACCOUNT_TIMEOUT_MS,
    `${password}\n`,
  );
}
