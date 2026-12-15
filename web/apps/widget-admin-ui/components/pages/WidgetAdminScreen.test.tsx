// 화면의 바깥 틀. 서버가 요청마다 시작 값(관리 화면의 주소, 위젯 테스트 페이지의 주소)을 환경에서 읽어 브라우저 쪽 그림에
// 넘긴다. 빌드 때 읽으면 이미지에 굳는다(portal-admin 티켓 03). 서버 컴포넌트를 함수로 불러 돌려받은 요소의 값을 본다.

import { isValidElement } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { StartValuesProvider } from "../../hooks/links";
import { WidgetAdminScreen } from "./WidgetAdminScreen";

const connection = vi.hoisted(() => vi.fn(() => Promise.resolve()));

// 요청 범위 밖에서는 `connection()` 이 던진다. 불렸는지만 본다.
vi.mock("next/server", () => ({ connection }));

afterEach(() => {
  vi.unstubAllEnvs();
  connection.mockClear();
});

/** 서버 컴포넌트가 돌려준 요소에서 시작 값 공급자의 값을 꺼낸다. */
async function suppliedValues(): Promise<unknown> {
  const element = await WidgetAdminScreen({ children: null });
  if (!isValidElement<{ values: unknown }>(element) || element.type !== StartValuesProvider) {
    throw new Error("시작 값 공급자가 아니다");
  }
  return element.props.values;
}

test("환경의 시작 값 둘을 브라우저 쪽으로 넘긴다", async () => {
  vi.stubEnv("WIDGET_ADMIN_UI_ADMIN_URL", "https://admin.example.com:8443");
  vi.stubEnv("WIDGET_ADMIN_UI_PORTAL_URL", "https://admin.example.com/portal/");

  expect(await suppliedValues()).toEqual({
    adminAddress: "https://admin.example.com:8443/",
    portalAddress: "https://admin.example.com/portal/",
  });
});

test("시작 값이 없으면 둘 다 없음으로 넘긴다", async () => {
  vi.stubEnv("WIDGET_ADMIN_UI_ADMIN_URL", undefined);
  vi.stubEnv("WIDGET_ADMIN_UI_PORTAL_URL", undefined);

  expect(await suppliedValues()).toEqual({ adminAddress: null, portalAddress: null });
});

test("요청마다 읽는다. 빌드 때 굳지 않게 요청 범위로 들어간 뒤에 환경을 읽는다", async () => {
  vi.stubEnv("WIDGET_ADMIN_UI_ADMIN_URL", undefined);
  vi.stubEnv("WIDGET_ADMIN_UI_PORTAL_URL", undefined);

  await suppliedValues();

  expect(connection).toHaveBeenCalledTimes(1);
});

test("틀린 시작 값은 환경 변수의 이름을 말하며 던진다", async () => {
  vi.stubEnv("WIDGET_ADMIN_UI_ADMIN_URL", "admin.example.com");

  await expect(suppliedValues()).rejects.toThrow("WIDGET_ADMIN_UI_ADMIN_URL");
});
