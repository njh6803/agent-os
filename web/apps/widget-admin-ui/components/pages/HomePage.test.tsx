// 첫 화면(portal-admin 티켓 03). 같은 출처의 중계로 "지금 누구인지"를 묻고 계정 이름 한 줄이나 로그인하지 않았다는 한 줄을
// 그린다. 틀과 "로그인이 필요하다" 화면은 티켓 04 가 짓는다. 가짜는 HTTP 하나뿐이고 그 안(생성 클라이언트, SWR)은 진짜다.

import { screen } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { expect, test } from "vitest";
import { envelope, network, operatorPath } from "../../testing/network";
import { renderPage } from "../../testing/render";
import { HomePage } from "./HomePage";

test("로그인한 브라우저로 열면 계정 이름 한 줄이 보인다", async () => {
  network.use(http.get(operatorPath("/me"), () => HttpResponse.json({ name: "e2e-operator" })));

  renderPage(<HomePage />);

  expect((await screen.findByText("e2e-operator")).textContent).toBe("e2e-operator");
  expect(screen.queryByText("로그인하지 않았다")).toBeNull();
});

test("로그인하지 않았으면 그렇다는 한 줄이 보인다", async () => {
  network.use(
    http.get(operatorPath("/me"), () =>
      HttpResponse.json(envelope("unauthorized", "로그인하지 않았다"), { status: 401 }),
    ),
  );

  renderPage(<HomePage />);

  expect((await screen.findByText("로그인하지 않았다")).textContent).toBe("로그인하지 않았다");
});

test("답이 오기 전에는 확인하는 중이라는 한 줄이 보이고 로그인했다고도 안 했다고도 하지 않는다", async () => {
  network.use(
    http.get(operatorPath("/me"), async () => {
      await delay("infinite");
      return HttpResponse.json({ name: "never" });
    }),
  );

  renderPage(<HomePage />);

  expect((await screen.findByText("로그인을 확인하는 중")).textContent).toBe(
    "로그인을 확인하는 중",
  );
  expect(screen.queryByText("로그인하지 않았다")).toBeNull();
});

test("위젯 관리 서버가 로그인을 확인하지 못했다고 답하면 그렇다는 한 줄이 보인다. 로그인하지 않았다고 하지 않는다", async () => {
  network.use(
    http.get(operatorPath("/me"), () =>
      HttpResponse.json(envelope("service_unavailable", "Agent OS 가 답하지 않았다"), {
        status: 503,
      }),
    ),
  );

  renderPage(<HomePage />);

  expect((await screen.findByText("로그인을 확인하지 못했다")).textContent).toBe(
    "로그인을 확인하지 못했다",
  );
  expect(screen.queryByText("로그인하지 않았다")).toBeNull();
});

test("서버에 닿지 못하면 확인하지 못했다고 하고 로그인하지 않았다고 하지 않는다", async () => {
  network.use(http.get(operatorPath("/me"), () => HttpResponse.error()));

  renderPage(<HomePage />);

  expect((await screen.findByText("로그인을 확인하지 못했다")).textContent).toBe(
    "로그인을 확인하지 못했다",
  );
  expect(screen.queryByText("로그인하지 않았다")).toBeNull();
});

test("창이 다시 보여도 다시 묻지 않는다. 다시 확인하는 때는 티켓 04 가 정한다", async () => {
  let asked = 0;
  network.use(
    http.get(operatorPath("/me"), () => {
      asked += 1;
      return HttpResponse.json({ name: "e2e-operator" });
    }),
  );

  renderPage(<HomePage />);
  await screen.findByText("e2e-operator");
  window.dispatchEvent(new Event("focus"));
  document.dispatchEvent(new Event("visibilitychange"));
  await new Promise((resolve) => setTimeout(resolve, 50));

  expect(asked).toBe(1);
});
