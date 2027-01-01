import { describe, expect, test } from "vitest";
import { redact } from "./redact.ts";

// 로그는 공개 저장소의 아티팩트로 올라간다. 값을 아는 비밀은 그대로 지우고, 값을 모르는 것(설정 명령이 만든 비밀번호와 토큰)은
// 모양으로 지운다.
describe("redact", () => {
  test("값을 아는 비밀은 어디에 나와도 가린다", () => {
    const password = "Aa1!0123456789ab";
    expect(redact(`login ${password} then ${password}`, [password])).toBe(
      "login <가림> then <가림>",
    );
  });

  test("빈 값은 아무것도 바꾸지 않는다", () => {
    expect(redact("abc", [""])).toBe("abc");
  });

  test("Bearer 뒤의 토큰을 가린다", () => {
    expect(redact("authorization: Bearer rag_abc.def-ghi", [])).toBe(
      "authorization: Bearer <가림>",
    );
  });

  test("16진수 64자(처음 채우기가 만드는 비밀번호와 키)를 가린다", () => {
    const secret = "0123456789abcdef".repeat(4);
    expect(redact(`postgresql://rag:${secret}@postgres/rag`, [])).toBe(
      "postgresql://rag:<가림>@postgres/rag",
    );
  });

  test("문서 검색 서버의 토큰 모양(rag_ 와 URL 안전 글자 43자)을 가린다", () => {
    const token = `rag_${"Ab1_-".repeat(9).slice(0, 43)}`;
    expect(redact(`token ${token} issued`, [])).toBe("token <가림> issued");
  });

  test("개인 키는 줄마다 서비스 이름이 붙어도 블록째 가린다", () => {
    const log = [
      "serve-1  | -----BEGIN PRIVATE KEY-----",
      "serve-1  | MIIEvQIBADANBgkq/hkiG9w0BAQEFAASC+KcwggSjAgEA",
      "serve-1  | -----END PRIVATE KEY-----",
      "serve-1  | 다음 줄",
    ].join("\n");
    expect(redact(log, [])).toBe("serve-1  | <가림>\nserve-1  | 다음 줄");
  });

  test("실행을 가리는 UUID 와 파일 경로와 짧은 글은 남긴다", () => {
    const line =
      "run_id=123e4567-e89b-12d3-a456-426614174000 /usr/local/lib/python3.12/site-packages/agent_os/adapters/filesystem.py 200";
    expect(redact(line, [])).toBe(line);
  });
});
