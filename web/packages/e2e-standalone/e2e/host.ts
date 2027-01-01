// 배포 e2e 가 띄우기 전에 이 기계에서 준비하는 것. 단독 배포 e2e(stack.ts)와 통합 배포 e2e(`@agent-os/e2e-reference`)가 함께
// 쓴다.

import { accepts } from "@agent-os/e2e-stack";
import { succeed } from "./docker.ts";

/** 발행할 호스트 포트를 이미 누가 듣고 있으면 던진다. 배포의 묶음은 이 포트들을 그대로 발행한다. */
export async function requireFreePorts(ports: readonly number[]): Promise<void> {
  const busy: number[] = [];
  for (const port of ports) {
    if (await accepts(port)) {
      busy.push(port);
    }
  }
  if (busy.length > 0) {
    throw new Error(
      `호스트의 포트 ${busy.join(", ")} 를 다른 프로세스가 듣고 있다. 배포는 ${ports.join(", ")} 에 발행한다. 비운 뒤 다시 친다`,
    );
  }
}

/** `localhost` 와 127.0.0.1 의 자체 서명 인증서를 `cert` 와 `key` 에 짓는다. */
export async function selfSignedCertificate(cert: string, key: string, cwd: string): Promise<void> {
  await succeed(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-keyout",
      key,
      "-out",
      cert,
      "-days",
      "2",
      "-subj",
      "/CN=localhost",
      "-addext",
      "subjectAltName=DNS:localhost,IP:127.0.0.1",
    ],
    { cwd, timeoutMs: 60_000 },
  );
}
