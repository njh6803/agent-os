import { expect, test } from "vitest";
import { createdBackupName, sha256Of } from "./backups.ts";

test("백업 만들기 명령의 표준 출력에서 백업 이름을 뽑는다", () => {
  expect(createdBackupName("백업을 만들었다: 20261210T031500Z-command\n")).toBe(
    "20261210T031500Z-command",
  );
});

test("compose 가 앞뒤에 다른 줄을 찍어도 백업 이름 줄만 읽는다", () => {
  const printed = "Container agent-os-postgres-1 Running\n백업을 만들었다: abc-123\n\n";
  expect(createdBackupName(printed)).toBe("abc-123");
});

test("백업 이름 줄이 없으면 출력을 실어 던진다", () => {
  expect(() => createdBackupName("백업을 만들지 못했다: 잠금\n")).toThrow(/백업을 만들지 못했다/u);
});

test.each([
  ["../etc/passwd", "상위 폴더로 나가는 경로"],
  ["a/b", "폴더 구분자가 든 이름"],
  ["a..b", "점 둘이 든 이름"],
  ["-rf", "첫 글자가 대시인 이름"],
])("백업 이름이 파일 이름 하나가 아니면(%s, %s) 명령에 싣기 전에 던진다", (name) => {
  expect(() => createdBackupName(`백업을 만들었다: ${name}\n`)).toThrow(
    "백업 이름이 파일 이름 하나가 아니다",
  );
});

test("sha256 은 소문자 16진 64자이고 같은 바이트는 같은 값이다", () => {
  const bytes = Buffer.from("백업");
  expect(sha256Of(bytes)).toMatch(/^[0-9a-f]{64}$/u);
  expect(sha256Of(bytes)).toBe(sha256Of(Buffer.from(bytes)));
  expect(sha256Of(bytes)).not.toBe(sha256Of(Buffer.from("백업 ")));
});
