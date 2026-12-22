// 화면이 링크로 만들 주소를 브라우저에서 받는 훅. 서버가 넘긴 시작 값이 있으면 그대로, 없으면 지금 화면과 같은 이름으로 짓는다.
// 지금 화면의 이름은 서버가 모르는 브라우저의 값이라, 그 값을 알기 전(서버에서 그릴 때)에는 주소를 짓지 않는다.

import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { expect, test } from "vitest";
import { StartValuesProvider, useLinks } from "./index";

function Probe() {
  const links = useLinks();
  return (
    <>
      <p data-testid="admin">{links?.adminLink ?? "없음"}</p>
      <p data-testid="portal">{links?.portalLink ?? "없음"}</p>
    </>
  );
}

test("받은 시작 값이 있으면 그 주소를 그대로 쓴다", () => {
  render(
    <StartValuesProvider
      values={{
        adminAddress: "https://admin.example.com:9443/",
        portalAddress: "https://visit.example.com/portal/",
      }}
    >
      <Probe />
    </StartValuesProvider>,
  );

  expect(screen.getByTestId("admin").textContent).toBe("https://admin.example.com:9443/");
  expect(screen.getByTestId("portal").textContent).toBe("https://visit.example.com/portal/");
});

test("받은 시작 값이 없으면 지금 화면과 같은 이름으로 짓는다", () => {
  render(
    <StartValuesProvider values={{ adminAddress: null, portalAddress: null }}>
      <Probe />
    </StartValuesProvider>,
  );

  // jsdom 의 주소는 http://localhost:3000 이다.
  expect(screen.getByTestId("admin").textContent).toBe("http://localhost:8443/");
  expect(screen.getByTestId("portal").textContent).toBe("http://localhost/portal/");
});

test("서버에서 그릴 때는 지금 화면의 이름을 모르니 주소를 짓지 않는다", () => {
  const html = renderToString(
    <StartValuesProvider values={{ adminAddress: null, portalAddress: null }}>
      <Probe />
    </StartValuesProvider>,
  );

  expect(html).not.toContain("8443");
  expect(html).not.toContain("/portal/");
});
