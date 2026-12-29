// 들르는 페이지의 스크립트(portal-login 명세 "로그인 흐름"). 위젯이 연 새 창에서 "시작"을 부르고, 갈 수 있으면 로그인 서버로
// 옮기고 아니면 까닭을 보인다. 페이지 스크립트처럼 번들 없이 브라우저가 읽는 고전 스크립트라 import 가 없다. 그래서 서버의
// 경로(`LOGIN_START_PATH` 의 끝 `/start`, `REFRESH`)와 스크립트가 글자로 견주는 갈래 이름(`signed-out`, `going`, `failed`)을
// 여기 적는다.
// 나머지 갈래의 글은 페이지가 `data-start` 값으로 들고 있어 이름을 몰라도 고른다. `/start` 나 `signed-out` 이 서버와 어긋나면
// 위젯 테스트 페이지 e2e(`e2e/login.e2e.ts`)가, `REFRESH` 가 어긋나면 `server/assets.test.ts` 가 빨개진다.
//
// - 운영자 로그인의 짧은 토큰이 끝난 채 열 수 있어, 들어오지 않았다는 답을 받으면 "갱신"을 한 번 부르고 "시작"을 다시 부른다.
// - 까닭의 글은 서버가 낸 페이지에 있다. 스크립트는 `data-start` 의 값으로 하나를 골라 보인다.

(function (): void {
  function show(kind: string): void {
    document.querySelectorAll<HTMLElement>("[data-start]").forEach((block) => {
      block.hidden = block.dataset["start"] !== kind;
    });
  }

  function post(url: string): Promise<Response> {
    return fetch(url, { method: "POST", credentials: "same-origin" });
  }

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
  }

  function textOf(body: unknown, field: "location" | "status"): string | undefined {
    const value = isRecord(body) ? body[field] : undefined;
    return typeof value === "string" ? value : undefined;
  }

  /** 페이지가 글을 들고 있는 갈래면 그 이름, 아니면 `failed`. */
  function known(status: string | undefined): string {
    const found = Array.from(document.querySelectorAll<HTMLElement>("[data-start]")).some(
      (block) => block.dataset["start"] === status,
    );
    return status !== undefined && status !== "going" && found ? status : "failed";
  }

  /** "시작"을 한 번 부른 답. 갈 수 있으면 갈 곳이 `target` 에, 아니면 까닭의 이름이 `status` 에 든다. */
  async function ask(): Promise<{ target: string | undefined; status: string | undefined }> {
    const response = await post(`${location.pathname}/start`);
    const body: unknown = await response.json();
    return {
      target: response.ok ? textOf(body, "location") : undefined,
      status: textOf(body, "status"),
    };
  }

  /** "시작"을 부르고 답대로 옮기거나 까닭을 보인다. 갱신은 한 번만 부른다. */
  async function proceed(): Promise<void> {
    let answer = await ask();
    if (answer.status === "signed-out") {
      await post("/portal/refresh");
      answer = await ask();
    }
    if (answer.target !== undefined) {
      location.assign(answer.target);
      return;
    }
    show(known(answer.status));
  }

  async function start(): Promise<void> {
    show("going");
    try {
      await proceed();
    } catch {
      show("failed");
    }
  }

  document.querySelectorAll("[data-start-retry]").forEach((button) => {
    button.addEventListener("click", () => {
      void start();
    });
  });
  void start();
})();
