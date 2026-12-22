// 구성 오류 글과 시작 로그 한 줄.

import { expect, test } from "vitest";
import { configErrorText, listenLine } from "./diagnostics.ts";

test("구성 오류는 첫 줄 뒤에 어긋난 자리마다 한 줄씩 낸다", () => {
  expect(configErrorText(["portal.kid: 없다", "사이트 파일: 파일이 없다"])).toBe(
    "구성 오류:\nportal.kid: 없다\n사이트 파일: 파일이 없다",
  );
});

test("시작 로그는 주소를 한 줄로 낸다. 사이트는 요청마다 받아 오므로 수를 싣지 않는다", () => {
  expect(listenLine("127.0.0.1", 8080)).toBe(
    "위젯 테스트 페이지가 http://127.0.0.1:8080/portal/ 에 섰다.",
  );
});

test("호스트가 IPv6 루프백이면 주소의 호스트 자리를 대괄호로 감싼다", () => {
  expect(listenLine("::1", 8080)).toBe("위젯 테스트 페이지가 http://[::1]:8080/portal/ 에 섰다.");
});
