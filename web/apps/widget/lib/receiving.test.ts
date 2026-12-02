// 값 파일과 위젯 설정 받기를 하나로 합친 상태(lib/receiving.ts). 실제로 받고 다시 시도하는 길은 위젯 전체의 시험
// (components/pages/WidgetSiteSettings.test.tsx)이 본다.

import { expect, test } from "vitest";
import { LOADING, MISSING, UNAVAILABLE, received } from "./received.ts";
import { combineReceipts } from "./receiving.ts";
import type { RuntimeValues } from "./runtime.ts";
import { readWidgetSettings, type WidgetSettings } from "./widgetSettings.ts";

const VALUES: RuntimeValues = { allowedOrigins: ["https://shop.example"], requestChars: 20_000 };

const reading = readWidgetSettings({ schema_version: 1, agent: "order-helper" });
if (reading.kind !== "ok") {
  throw new Error("위젯 설정을 옮기지 못했다");
}
const SETTINGS: WidgetSettings = reading.settings;

test("둘 다 받았으면 다 받음이고 두 값을 함께 준다", () => {
  expect(combineReceipts(received(VALUES), received(SETTINGS))).toEqual({
    status: "ready",
    values: VALUES,
    settings: SETTINGS,
  });
});

test("site 가 없어 위젯 설정을 받지 않으면 값 파일 하나만 보고 다 받음이다", () => {
  expect(combineReceipts(received(VALUES), null)).toEqual({
    status: "ready",
    values: VALUES,
    settings: null,
  });
});

test("site 가 없을 때 값 파일의 상태가 그대로 넷의 뜻이다", () => {
  expect(combineReceipts(LOADING, null).status).toBe("receiving");
  expect(combineReceipts(MISSING, null).status).toBe("invalid");
  expect(combineReceipts(UNAVAILABLE, null).status).toBe("failed");
});

test("하나라도 끝나지 않았으면 받는 중이다", () => {
  expect(combineReceipts(LOADING, received(SETTINGS)).status).toBe("receiving");
  expect(combineReceipts(received(VALUES), LOADING).status).toBe("receiving");
  expect(combineReceipts(LOADING, LOADING).status).toBe("receiving");
});

test("끝나지 않은 것이 있으면 다른 하나가 404 나 실패여도 받는 중이다", () => {
  expect(combineReceipts(LOADING, MISSING).status).toBe("receiving");
  expect(combineReceipts(UNAVAILABLE, LOADING).status).toBe("receiving");
});

test("값 파일만 404 면 올바르지 않음이다", () => {
  expect(combineReceipts(MISSING, received(SETTINGS)).status).toBe("invalid");
});

test("위젯 설정만 404 면 올바르지 않음이다", () => {
  expect(combineReceipts(received(VALUES), MISSING).status).toBe("invalid");
});

test("하나는 404 이고 다른 하나는 실패여도 올바르지 않음이다", () => {
  expect(combineReceipts(MISSING, UNAVAILABLE).status).toBe("invalid");
  expect(combineReceipts(UNAVAILABLE, MISSING).status).toBe("invalid");
});

test("404 가 없고 하나만 실패했으면 받아 오지 못함이다", () => {
  expect(combineReceipts(UNAVAILABLE, received(SETTINGS)).status).toBe("failed");
  expect(combineReceipts(received(VALUES), UNAVAILABLE).status).toBe("failed");
  expect(combineReceipts(UNAVAILABLE, UNAVAILABLE).status).toBe("failed");
});
