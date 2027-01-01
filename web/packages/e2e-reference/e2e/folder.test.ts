import { afterEach, describe, expect, test, vi } from "vitest";
import { operatorEnv } from "./folder.ts";

// 가짜 모델 서버의 요청 기록은 인증 없이 읽혀, 실제 키가 거기까지 가면 안 된다(folder.ts 의 머리 주석).
describe("operatorEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("셸의 모델 서버 키는 넘기지 않고 다른 변수는 넘긴다", () => {
    vi.stubEnv("MODEL_SERVER_API_KEY", "real-key");
    vi.stubEnv("AGENT_OS_REFERENCE_KEPT", "kept");
    const env = operatorEnv();
    expect(env).not.toHaveProperty("MODEL_SERVER_API_KEY");
    expect(env).toHaveProperty("AGENT_OS_REFERENCE_KEPT", "kept");
  });
});
