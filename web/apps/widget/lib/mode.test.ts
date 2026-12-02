// 사람이 고른 밝기를 남기고 읽는 길(lib/mode.ts)과 그 차례(lib/resolve.ts의 mode).

import { expect, test } from "vitest";
import { MODE_STORAGE_KEY, readChosenMode, writeChosenMode, type ModeStorage } from "./mode.ts";

function memory(
  initial: Record<string, string> = {},
): ModeStorage & { items: Map<string, string> } {
  const items = new Map(Object.entries(initial));
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

function broken(): ModeStorage {
  return {
    getItem: () => {
      throw new DOMException("막혔다", "SecurityError");
    },
    setItem: () => {
      throw new DOMException("막혔다", "QuotaExceededError");
    },
  };
}

test("열쇠는 사이트마다 나누지 않는 하나이다", () => {
  expect(MODE_STORAGE_KEY).toBe("agent-os-widget:mode");
});

test("남은 값이 light 나 dark 이면 그 값을 고른 값으로 읽는다", () => {
  expect(readChosenMode(memory({ [MODE_STORAGE_KEY]: "dark" }))).toBe("dark");
  expect(readChosenMode(memory({ [MODE_STORAGE_KEY]: "light" }))).toBe("light");
});

test("값이 없거나 두 값 밖이면 고른 값이 없는 것으로 읽는다", () => {
  expect(readChosenMode(memory())).toBeNull();
  expect(readChosenMode(memory({ [MODE_STORAGE_KEY]: "sepia" }))).toBeNull();
  expect(readChosenMode(memory({ [MODE_STORAGE_KEY]: "" }))).toBeNull();
});

test("저장소가 없거나 읽다가 던지면 고른 값이 없는 것으로 읽고 던지지 않는다", () => {
  expect(readChosenMode(null)).toBeNull();
  expect(readChosenMode(broken())).toBeNull();
});

test("고른 값을 열쇠 하나에 light 나 dark 로 쓴다", () => {
  const storage = memory();

  writeChosenMode(storage, "dark");
  expect(storage.items).toEqual(new Map([[MODE_STORAGE_KEY, "dark"]]));
  writeChosenMode(storage, "light");
  expect(storage.items).toEqual(new Map([[MODE_STORAGE_KEY, "light"]]));
});

test("저장소가 없거나 쓰다가 던져도 던지지 않는다", () => {
  expect(() => {
    writeChosenMode(null, "dark");
  }).not.toThrow();
  expect(() => {
    writeChosenMode(broken(), "dark");
  }).not.toThrow();
});
