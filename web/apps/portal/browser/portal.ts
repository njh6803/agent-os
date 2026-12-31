// 위젯 테스트 페이지의 페이지 스크립트(pilot-portal 명세 "페이지", widget-login-state 12, portal-admin 13). 서버가 시작 때 타입만
// 벗겨 `/portal/portal.js` 로 내는 고전 스크립트라 import 와 export 가 없고 함수 하나로 감싼다(번들러가 없다). 그래서 서버 쪽
// `server/paths.ts` 를 읽지 못하고 끝점의 모양을 아래에 다시 적는다. 둘이 어긋나면 위젯 테스트 페이지 e2e
// (`e2e/acknowledge.e2e.ts`, `e2e/door.e2e.ts`)가 빨개진다(확인·토큰·들어온 사람·갱신 끝점을 실제로 부르는 사례다). 그 경로를
// 바꿀 때는 `server/paths.ts` 도 같이 고친다.
//
// 이 페이지는 운영자로 들어온 사람에게만 열린다. 서버는 늘 같은 HTML 을 내고(사이트의 목록도 싣지 않는다), 이 스크립트가 "들어온
// 사람"(`GET /portal/me`)을 물어 그 답으로 화면을 가른다. 들어왔으면 위쪽 띠와 사이트 화면을, 아니면 들어오는 문을 보인다. 문에는
// 세 모양이 있다. 들어오기 전(가), 로그인 시간이 끝남(나. 들어와 있다가 로그인이 끊긴 때), 확인하지 못함(다. Agent OS 가 답하지
// 않은 때).
//
// 로그인 시간이 끝나는 일은 이 스크립트가 처리한다. 서버는 스스로 갱신하지 않는다. 끝점이 401 로 답하면 `POST /portal/refresh` 를
// 한 번 부르고(동시에 여럿이 401 을 받아도 갱신은 하나를 나눠 쓴다), 갱신이 받아들여졌을 때만 같은 요청을 한 번 다시 보낸다.
// 갱신이 거절되면(401) 문으로, 갱신이나 끝점이 503 이거나 닿지 않으면 확인하지 못함 문으로 간다. 다시 보낸 요청이 또 401 이면 문이다.
//
// 문에서는 탭이 다시 보일 때와 "다시 확인"을 누를 때 "들어온 사람"을 다시 묻는다(관리 화면에서 로그인하고 돌아오는 길이다).
//
// 사이트의 목록은 요청마다 위젯 관리 서버에서 받아 온다. 받아 오지 못하면 "들어온 사람"이 계정 이름과 함께 `status:
// "settings-unavailable"` 로 답한다. 그때는 위쪽 띠의 계정 이름을 두고 앞서 받은 목록과 위젯을 지운 채 위젯 자리에 경고와
// "다시 확인"을 보인다. 토큰과 고지 확인 끝점도 같은 때 502 로 답하는데, 이 스크립트는 그 답에 갱신을 부르지 않고(401 만 갱신한다)
// `tokenProvider` 가 끝점이 답하지 못한 것으로 읽어 던진다.
//
// 사이트 화면은 다른 사이트에 심은 위젯처럼 행동한다. 위젯 요소에는 `site` 속성 하나만 달고(값은 "들어온 사람"의 답에 든 사이트
// 이름), 에이전트와 제목과 테마와 고지 글은 위젯이 위젯 설정에서 받아 그린다. 고지 확인 덮개와 다크 모드 스위치도 위젯이 그린다.
// 이 스크립트가 하는 일은 사이트 목록으로 셀렉트를 채우고(항목은 "<위젯의 이름> (<사이트 이름>)" 이고 위젯의 이름이 없으면 사이트
// 이름만이다), `?site=` 의 사이트를(없거나 닫혀 목록에 없으면 첫 사이트를) 고르고, 제목과 `<h1>` 과
// 보고서 링크를 그 사이트의 값으로 채우고, 위젯 요소를 새로 만들어 `site` 속성과 `tokenProvider` 를 두는 것이다. 신원 확인
// 방식이 무엇이든 같다. 로그인 단추, 로그인한 이름, 만료 알림은 토큰 답을 받은 위젯이 그리고 이 스크립트는 그리지 않는다.
//
// `tokenProvider` 는 사이트의 토큰 끝점을 부른다. 끝점은 고지 확인 전이면 `{"status":"notice-required"}`, 후이면
// `{"token":"…"}` 로 답하고(둘 다 200), 이 함수는 그 답을 그대로 위젯에 돌려준다. 위젯이 사람의 "확인하고 질문하기" 누름 뒤에
// 까닭 `notice-acknowledged` 를 실어 부르면 확인을 먼저 기록(POST)한 뒤에 토큰 끝점을 부른다. 끝점이 답하지 못하면 던진다.
//
// 위젯이 준 까닭은 토큰 끝점의 본문 `{"reason":"<까닭>"}` 에 싣는다("로그인 없이 계속"의 `continue-anonymous` 를 서버가 읽는다).
// 갱신한 뒤 다시 보내는 요청에도 같은 본문을 싣고, 까닭이 없으면 본문 없이 보낸다. 이 스크립트는 서버 모듈을 import 하지 못해
// 타입이 이 꼴을 `server/handler.ts` 와 묶지 못한다. e2e(`e2e/login.e2e.ts`)가 둘을 함께 본다.
//
// 위젯 요소는 사이트를 고를 때마다 새로 만든다. 위젯은 같은 사이트의 화면에 든 대화를 그대로 두므로 요소를 재사용하면 같은
// 에이전트의 두 사이트 사이를 바꿔도 앞 사이트의 대화가 화면에 남는다. 문으로 나올 때도 위젯 요소를 지워 앞 사람의 대화가
// 남지 않게 한다.
//
// 사이트를 바꾼 뒤의 정보 글(`#pp-switched`)은 사람이 새 위젯을 처음 만질 때(클릭하거나 키를 누를 때) 거둔다. 누름은 끝난 뒤
// (`click`)에 센다. 누르기 시작할 때 거두면 글이 사라지며 위젯이 밀려 올라가, 손을 떼는 자리에 단추가 없어 그 누름이 사라질 수 있다.
// 위젯이 붙자마자 저장한 대화를 되돌리려고 토큰을 받는 것, 토큰이 끝나 새로 받는 것, 다른 창에서 돌아온 신호로 새로 받는 것은
// 모두 사람이 한 일이 아니므로 토큰 요청을 기준으로 삼지 않는다.
//
// 이 파일에서만 전역 `fetch` 를 쓴다(`web/eslint.config.mjs` 의 예외 블록). 부르는 것이 Agent OS 의 API 가 아니라
// 위젯 테스트 페이지 자신의 끝점이라 생성 클라이언트를 거치지 않는다. 쿠키 값과 계정 이름은 어디에도 기록하지 않는다.

(function (): void {
  type Assurance = "anonymous" | "login" | "both";

  interface SiteData {
    readonly name: string;
    readonly widgetName: string;
    readonly assurance: Assurance;
    readonly reportUrl: string | null;
  }

  interface Parts {
    readonly band: HTMLElement;
    readonly group: HTMLElement;
    readonly select: HTMLSelectElement;
    readonly operatorName: HTMLElement;
    readonly door: HTMLElement;
    readonly expired: HTMLElement;
    readonly signin: HTMLElement;
    readonly unverified: HTMLElement;
    readonly recheck: readonly HTMLButtonElement[];
    readonly tester: HTMLElement;
    readonly box: HTMLElement;
    readonly empty: HTMLElement;
    readonly unavailable: HTMLElement;
    readonly switched: HTMLElement;
    readonly switchedTemplate: HTMLTemplateElement;
    readonly report: HTMLAnchorElement;
  }

  /** "들어온 사람"에 대한 답. */
  type Asked =
    | { readonly kind: "in"; readonly name: string; readonly sites: readonly SiteData[] }
    | { readonly kind: "settings-unavailable"; readonly name: string }
    | { readonly kind: "out" }
    | { readonly kind: "unverified" };

  /** 끝점을 부른 결과. 로그인 시간이 끝나면 갱신을 거쳐 다시 보낸 뒤의 결과다. */
  type Sent =
    | { readonly kind: "done"; readonly response: Response }
    | { readonly kind: "signed-out" }
    | { readonly kind: "unverified" };

  type Refreshed = "accepted" | "rejected" | "unverified";

  type DoorState = "signin" | "expired" | "unverified";

  const PAGE_TITLE = document.title;

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
  }

  function assuranceOf(value: unknown): Assurance | undefined {
    return value === "anonymous" || value === "login" || value === "both" ? value : undefined;
  }

  function readSite(value: unknown): SiteData | undefined {
    if (!isRecord(value)) {
      return undefined;
    }
    const { name, widgetName, assurance, reportUrl } = value;
    const assuranceValue = assuranceOf(assurance);
    if (
      typeof name !== "string" ||
      typeof widgetName !== "string" ||
      assuranceValue === undefined ||
      (reportUrl !== null && typeof reportUrl !== "string")
    ) {
      return undefined;
    }
    return { name, widgetName, assurance: assuranceValue, reportUrl };
  }

  /**
   * "들어온 사람"의 200 답을 읽는다. 위젯 관리 서버에서 사이트 목록을 받아 오지 못했다는 답(`status`)은 계정 이름과 함께 따로
   * 읽는다. 꼴이 다르면 확인하지 못한 것으로 읽는다.
   */
  function readMe(value: unknown): Asked {
    if (!isRecord(value) || typeof value["name"] !== "string") {
      return { kind: "unverified" };
    }
    if (value["status"] === "settings-unavailable") {
      return { kind: "settings-unavailable", name: value["name"] };
    }
    if (!Array.isArray(value["sites"])) {
      return { kind: "unverified" };
    }
    const entries: unknown[] = value["sites"];
    const sites: SiteData[] = [];
    for (const entry of entries) {
      const site = readSite(entry);
      if (site === undefined) {
        return { kind: "unverified" };
      }
      sites.push(site);
    }
    return { kind: "in", name: value["name"], sites };
  }

  // ---- 서버 부르기 ----

  /** 같은 출처의 끝점을 부른다. `reason` 을 주면 본문에 싣는다. 닿지 않으면 던진다. */
  function send(url: string, method: "GET" | "POST", reason?: string): Promise<Response> {
    return fetch(url, {
      method,
      credentials: "same-origin",
      ...(reason === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) }),
    });
  }

  async function requestRefresh(): Promise<Refreshed> {
    try {
      const response = await send("/portal/refresh", "POST");
      if (response.ok) {
        return "accepted";
      }
      return response.status === 401 ? "rejected" : "unverified";
    } catch {
      return "unverified";
    }
  }

  let refreshing: Promise<Refreshed> | undefined;

  /** 갱신은 한 번에 하나만 일으키고 동시에 401 을 받은 요청들이 그 결과를 나눠 쓴다. */
  function refreshOnce(): Promise<Refreshed> {
    if (refreshing === undefined) {
      refreshing = requestRefresh().finally(() => {
        refreshing = undefined;
      });
    }
    return refreshing;
  }

  /**
   * 끝점을 부르고, 401 이면 갱신을 거쳐 한 번만 다시 보낸다. 다시 보내는 것은 갱신이 받아들여졌을 때뿐이다. 503 은 서버가 Agent OS
   * 에서 로그인을 확인하지 못했다는 답이라 갱신하지 않고 확인하지 못함으로 읽는다. 다시 보내는 요청의 본문은 처음과 같다.
   */
  async function sendWithRefresh(
    url: string,
    method: "GET" | "POST",
    reason?: string,
  ): Promise<Sent> {
    let response: Response;
    try {
      response = await send(url, method, reason);
    } catch {
      return { kind: "unverified" };
    }
    if (response.status === 503) {
      return { kind: "unverified" };
    }
    if (response.status !== 401) {
      return { kind: "done", response };
    }
    const refreshed = await refreshOnce();
    if (refreshed === "rejected") {
      return { kind: "signed-out" };
    }
    if (refreshed === "unverified") {
      return { kind: "unverified" };
    }
    try {
      response = await send(url, method, reason);
    } catch {
      return { kind: "unverified" };
    }
    if (response.status === 401) {
      return { kind: "signed-out" };
    }
    return response.status === 503 ? { kind: "unverified" } : { kind: "done", response };
  }

  async function askWho(): Promise<Asked> {
    const sent = await sendWithRefresh("/portal/me", "GET");
    if (sent.kind === "signed-out") {
      return { kind: "out" };
    }
    if (sent.kind === "unverified" || sent.response.status !== 200) {
      return { kind: "unverified" };
    }
    try {
      const body: unknown = await sent.response.json();
      return readMe(body);
    } catch {
      return { kind: "unverified" };
    }
  }

  /** 그 사이트의 끝점 주소. `name` 은 확인·토큰 끝점이다. */
  function endpoint(site: SiteData, name: "acknowledgement" | "token"): string {
    return `/portal/sites/${encodeURIComponent(site.name)}/${name}`;
  }

  /** 위젯이 토큰 함수에 넘기는 인자의 까닭. 인자가 없거나 까닭이 글이 아니면 없는 것이다. */
  function reasonOf(argument: unknown): string | undefined {
    return isRecord(argument) && typeof argument["reason"] === "string"
      ? argument["reason"]
      : undefined;
  }

  // ---- 화면 부품 ----

  function byId(id: string): HTMLElement | null {
    const found = document.getElementById(id);
    return found instanceof HTMLElement ? found : null;
  }

  function templateById(id: string): HTMLTemplateElement | null {
    const found = document.getElementById(id);
    return found instanceof HTMLTemplateElement ? found : null;
  }

  function anchorById(id: string): HTMLAnchorElement | null {
    const found = document.getElementById(id);
    return found instanceof HTMLAnchorElement ? found : null;
  }

  function selectById(id: string): HTMLSelectElement | null {
    const found = document.getElementById(id);
    return found instanceof HTMLSelectElement ? found : null;
  }

  function buttonById(id: string): HTMLButtonElement | null {
    const found = document.getElementById(id);
    return found instanceof HTMLButtonElement ? found : null;
  }

  function findParts(): Parts | undefined {
    const band = byId("pp-band");
    const group = byId("pp-site-group");
    const select = selectById("pp-site");
    const operatorName = byId("pp-operator-name");
    const door = byId("pp-door");
    const expired = byId("pp-door-expired");
    const signin = byId("pp-door-signin");
    const unverified = byId("pp-door-unverified");
    const recheck = buttonById("pp-door-recheck");
    const recheckUnverified = buttonById("pp-door-recheck-unverified");
    const tester = byId("pp-tester");
    const box = byId("pp-widget");
    const empty = byId("pp-empty");
    const unavailable = byId("pp-unavailable");
    const recheckUnavailable = buttonById("pp-unavailable-recheck");
    const switched = byId("pp-switched");
    const switchedTemplate = templateById("pp-switched-template");
    const report = anchorById("pp-report");
    if (
      band === null ||
      group === null ||
      select === null ||
      operatorName === null ||
      door === null ||
      expired === null ||
      signin === null ||
      unverified === null ||
      recheck === null ||
      recheckUnverified === null ||
      tester === null ||
      box === null ||
      empty === null ||
      unavailable === null ||
      recheckUnavailable === null ||
      switched === null ||
      switchedTemplate === null ||
      report === null
    ) {
      return undefined;
    }
    return {
      band,
      group,
      select,
      operatorName,
      door,
      expired,
      signin,
      unverified,
      recheck: [recheck, recheckUnverified, recheckUnavailable],
      tester,
      box,
      empty,
      unavailable,
      switched,
      switchedTemplate,
      report,
    };
  }

  /** 사이트를 바꾼 뒤의 정보 글을 세운다. 템플릿을 복제해 `role="status"` 자리에 넣어야 화면 읽기 프로그램이 새 글로 읽는다. */
  function announceSwitched(parts: Parts): void {
    parts.switched.replaceChildren(parts.switchedTemplate.content.cloneNode(true));
  }

  function clearSwitched(parts: Parts): void {
    parts.switched.replaceChildren();
  }

  function removeWidget(parts: Parts): void {
    parts.box.querySelectorAll("agent-os-widget").forEach((old) => {
      old.remove();
    });
  }

  // ---- 문 ----

  /** 로그인이 끊긴 일이 있었는지. 들어와 본 뒤의 문에만 "로그인이 끝났다" 알림을 보인다. */
  let wasEntered = false;

  /** 문을 보인다. 앞 사람의 위젯과 사이트 화면은 지운다. */
  function showDoor(parts: Parts, state: DoorState): void {
    removeWidget(parts);
    clearSwitched(parts);
    parts.band.hidden = true;
    parts.tester.hidden = true;
    parts.door.hidden = false;
    parts.expired.hidden = state !== "expired";
    parts.signin.hidden = state === "unverified";
    parts.unverified.hidden = state !== "unverified";
    document.title = PAGE_TITLE;
  }

  /** 갱신도 거절되어 로그인 시간이 끝났을 때 문으로 나간다. 확인하지 못한 것은 화면을 바꾸지 않는다. */
  function leaveSignedOut(parts: Parts): void {
    showDoor(parts, "expired");
  }

  // ---- 위젯 ----

  /**
   * 위젯이 요청을 보낼 때 부르는 토큰 함수. 고지 확인 직후라는 까닭을 받으면 확인을 먼저 기록하고, 기록하지 못하면 던진다. 받은
   * 까닭은 토큰 끝점에 전한다.
   * 토큰 끝점의 답(`{status}` 나 `{token}`)은 JSON 으로 읽어 꼴을 보지 않고 그대로 돌려준다(어떤 꼴인지는 위젯이 읽는다).
   * 끝점이 200 으로 답하지 못하거나 JSON 이 아니거나 로그인을 확인하지 못했으면(503, 닿지 못함) 화면은 두고 던져 위젯이 토큰을
   * 받지 못한 것으로 읽게 한다. 로그인 시간이 끝났으면(갱신도 거절) 문으로 나가고 던진다.
   */
  function tokenProviderOf(parts: Parts, site: SiteData): (argument?: unknown) => Promise<unknown> {
    return async (argument?: unknown): Promise<unknown> => {
      const reason = reasonOf(argument);
      if (reason === "notice-acknowledged") {
        const recorded = await sendWithRefresh(endpoint(site, "acknowledgement"), "POST");
        if (recorded.kind === "signed-out") {
          leaveSignedOut(parts);
        }
        if (recorded.kind !== "done") {
          throw new Error("로그인을 확인하지 못했다");
        }
        if (recorded.response.status !== 204) {
          throw new Error("고지 확인을 기록하지 못했다");
        }
      }
      const sent = await sendWithRefresh(endpoint(site, "token"), "POST", reason);
      if (sent.kind === "signed-out") {
        leaveSignedOut(parts);
      }
      if (sent.kind !== "done") {
        throw new Error("로그인을 확인하지 못했다");
      }
      if (sent.response.status !== 200) {
        throw new Error(`토큰 끝점이 ${String(sent.response.status)} 로 답했다`);
      }
      const answer: unknown = await sent.response.json();
      return answer;
    };
  }

  /**
   * 위젯 요소를 새로 만들어 위젯 자리에 붙인다. `site` 속성 하나만 달고 토큰 함수를 둔다. 위젯
   * 번들이 아직 요소를 정의하지 않았을 수 있다. 속성은 요소가 올라올 때 읽히고, 이 프로퍼티는 정의 전후 어느 때든 둔다.
   * 사람이 위젯을 처음 만지면(클릭했거나 키를 눌렀다) 정보 글을 거둔다.
   */
  function mountWidget(parts: Parts, site: SiteData): void {
    removeWidget(parts);
    const element = document.createElement("agent-os-widget");
    element.setAttribute("site", site.name);
    for (const type of ["click", "keydown"]) {
      element.addEventListener(
        type,
        () => {
          clearSwitched(parts);
        },
        { capture: true, once: true },
      );
    }
    Reflect.set(element, "tokenProvider", tokenProviderOf(parts, site));
    parts.box.append(element);
  }

  /** 고른 사이트의 값으로 제목과 `<h1>` 과 보고서 링크와 위젯 요소를 채운다. */
  function draw(parts: Parts, site: SiteData): void {
    document.title = site.name;
    const heading = document.getElementById("pp-heading");
    if (heading !== null) {
      heading.textContent = site.name;
    }
    if (site.reportUrl === null) {
      parts.report.removeAttribute("href");
      parts.report.hidden = true;
    } else {
      parts.report.setAttribute("href", site.reportUrl);
      parts.report.hidden = false;
    }
    mountWidget(parts, site);
  }

  let current: SiteData | undefined;
  let known: readonly SiteData[] = [];

  /** 사이트를 고른다. 처음 열 때도 셀렉트로 바꿀 때도 같은 일이다(정보 글만 바꿀 때 더한다). */
  function choose(parts: Parts, site: SiteData): void {
    current = site;
    const url = new URL(window.location.href);
    url.searchParams.set("site", site.name);
    window.history.replaceState(null, "", url);
    parts.select.value = site.name;
    draw(parts, site);
  }

  /** 셀렉트 항목의 글. 위젯의 이름이 있으면 "<위젯의 이름> (<사이트 이름>)", 없으면 사이트 이름만이다. */
  function optionLabel(site: SiteData): string {
    return site.widgetName === "" ? site.name : `${site.widgetName} (${site.name})`;
  }

  /** 위젯 자리에 상자 하나만 보이고 나머지는 숨긴다. 위젯 요소는 따로 지운다. */
  function showOnlyNotice(parts: Parts, notice: "empty" | "unavailable" | "none"): void {
    parts.empty.hidden = notice !== "empty";
    parts.unavailable.hidden = notice !== "unavailable";
  }

  /**
   * 위젯 관리 서버에서 사이트 목록을 받아 오지 못했을 때의 화면. 위쪽 띠의 계정 이름은 그대로 두고 사이트 고르기와 보고서 링크와
   * 앞서 만든 위젯은 지운다(앞서 받은 목록을 쓰지 않는다). 위젯 자리에 경고와 "다시 확인"을 보인다.
   */
  function showUnavailable(parts: Parts, name: string): void {
    wasEntered = true;
    known = [];
    current = undefined;
    parts.operatorName.textContent = name;
    parts.door.hidden = true;
    parts.band.hidden = false;
    parts.tester.hidden = false;
    clearSwitched(parts);
    removeWidget(parts);
    parts.select.replaceChildren();
    parts.group.hidden = true;
    parts.report.hidden = true;
    showOnlyNotice(parts, "unavailable");
    document.title = PAGE_TITLE;
  }

  /** 들어온 사람의 화면. 사이트가 둘 이상일 때만 셀렉트가 보이고, 하나도 없으면 안내 상자만 보인다. */
  function showTester(parts: Parts, name: string, sites: readonly SiteData[]): void {
    wasEntered = true;
    known = sites;
    parts.operatorName.textContent = name;
    parts.door.hidden = true;
    parts.band.hidden = false;
    parts.tester.hidden = false;
    clearSwitched(parts);
    parts.select.replaceChildren(...sites.map((site) => new Option(optionLabel(site), site.name)));
    parts.group.hidden = sites.length < 2;
    showOnlyNotice(parts, sites.length > 0 ? "none" : "empty");
    const wanted = new URLSearchParams(window.location.search).get("site");
    const chosen = sites.find((site) => site.name === wanted) ?? sites[0];
    if (chosen === undefined) {
      current = undefined;
      removeWidget(parts);
      parts.report.hidden = true;
      document.title = PAGE_TITLE;
      return;
    }
    choose(parts, chosen);
  }

  // ---- 확인 ----

  let checking = false;

  function startChecking(parts: Parts): void {
    checking = true;
    for (const button of parts.recheck) {
      button.disabled = true;
    }
  }

  function stopChecking(parts: Parts): void {
    checking = false;
    for (const button of parts.recheck) {
      button.disabled = false;
    }
  }

  /** "들어온 사람"을 묻고 그 답으로 화면을 가른다. 이미 묻는 중이면 겹쳐 묻지 않는다. */
  async function check(parts: Parts): Promise<void> {
    if (checking) {
      return;
    }
    startChecking(parts);
    try {
      const asked = await askWho();
      if (asked.kind === "in") {
        showTester(parts, asked.name, asked.sites);
      } else if (asked.kind === "settings-unavailable") {
        showUnavailable(parts, asked.name);
      } else {
        showDoor(
          parts,
          asked.kind === "unverified" ? "unverified" : wasEntered ? "expired" : "signin",
        );
      }
    } finally {
      stopChecking(parts);
    }
  }

  function bind(parts: Parts): void {
    parts.select.addEventListener("change", () => {
      const picked = known.find((site) => site.name === parts.select.value);
      if (picked === undefined || picked === current) {
        return;
      }
      choose(parts, picked);
      announceSwitched(parts);
    });
    for (const button of parts.recheck) {
      button.addEventListener("click", () => {
        void check(parts);
      });
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && !parts.door.hidden) {
        void check(parts);
      }
    });
  }

  const parts = findParts();
  if (parts === undefined) {
    return;
  }
  bind(parts);
  void check(parts);
})();
