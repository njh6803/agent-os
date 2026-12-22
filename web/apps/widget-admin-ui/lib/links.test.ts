// 화면이 링크로 만들 주소 둘. 받은 값이 있으면 그대로 쓰고, 없으면 지금 화면과 같은 이름(호스트)으로 짓는다. 로그인 쿠키가 그
// 이름에만 실리기 때문이다(portal-admin 명세 "위젯 관리 화면의 틀과 주소").

import { describe, expect, test } from "vitest";
import { adminLink, portalLink } from "./links.ts";

describe("관리 화면의 주소", () => {
  test("받은 주소가 있으면 그대로 쓴다", () => {
    expect(
      adminLink("https://admin.example.com:9443/", {
        protocol: "https:",
        hostname: "widget.example.com",
      }),
    ).toBe("https://admin.example.com:9443/");
  });

  test("없으면 지금 화면과 같은 이름에 관리 화면용 기본 포트 8443 을 붙인다", () => {
    expect(adminLink(null, { protocol: "https:", hostname: "widget.example.com" })).toBe(
      "https://widget.example.com:8443/",
    );
  });

  test("지금 화면이 http 면 http 로 짓는다", () => {
    expect(adminLink(null, { protocol: "http:", hostname: "localhost" })).toBe(
      "http://localhost:8443/",
    );
  });

  test("IPv6 호스트는 대괄호로 싼다", () => {
    expect(adminLink(null, { protocol: "https:", hostname: "[::1]" })).toBe("https://[::1]:8443/");
  });
});

describe("위젯 테스트 페이지의 주소", () => {
  test("받은 주소가 있으면 그대로 쓴다", () => {
    expect(
      portalLink("https://visit.example.com/portal/", {
        protocol: "https:",
        hostname: "widget.example.com",
      }),
    ).toBe("https://visit.example.com/portal/");
  });

  test("없으면 지금 화면과 같은 이름의 방문자용 주소 아래 /portal/ 로 짓는다", () => {
    expect(portalLink(null, { protocol: "https:", hostname: "widget.example.com" })).toBe(
      "https://widget.example.com/portal/",
    );
  });

  test("지금 화면이 http 면 http 로 짓는다", () => {
    expect(portalLink(null, { protocol: "http:", hostname: "localhost" })).toBe(
      "http://localhost/portal/",
    );
  });
});
