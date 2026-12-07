// 위젯 미리보기 페이지의 페이지 스크립트(pilot-portal 명세 "페이지", widget-login-state 12). 서버가 시작 때 타입만 벗겨
// `/portal/portal.js` 로 내는 고전 스크립트라 import 와 export 가 없고 함수 하나로 감싼다(번들러가 없다). 그래서 서버 쪽
// `server/paths.ts` 를 읽지 못하고 사이트 끝점의 모양을 아래에 다시 적는다. 둘이 어긋나면 위젯 테스트 페이지 e2e
// (`e2e/acknowledge.e2e.ts`)가 빨개진다(확인·토큰 끝점을 실제로 부르는 사례다). 그 경로를 바꿀 때는 `server/paths.ts` 도 같이 고친다.
//
// 이 페이지는 다른 사이트에 심은 위젯처럼 행동한다. 위젯 요소에는 `site` 속성 하나만 달고(값은 설정의 `name`), 에이전트와 제목과
// 테마와 고지 글은 위젯이 위젯 설정에서 받아 그린다. 고지 확인 덮개와 다크 모드 스위치도 위젯이 그린다. 이 스크립트가 하는 일은
// 다섯이다. 데이터 블록에서 사이트 목록을 읽는다, `?site=` 의 사이트를(없거나 모르면 첫 사이트를) 고른다, 제목과 `<h1>` 과
// 보고서 링크를 그 사이트의 값으로 채운다, 위젯 요소를 새로 만들어 `site` 속성과 `tokenProvider` 를 둔다, 셀렉트로 사이트를
// 바꾸면 같은 일을 다시 한다. 로그인 사이트는 위젯 요소 없이 로그인 안내 상자를 보인다.
//
// `tokenProvider` 는 사이트의 토큰 끝점을 부른다. 끝점은 고지 확인 전이면 `{"status":"notice-required"}`, 후이면
// `{"token":"…"}` 로 답하고(둘 다 200), 이 함수는 그 답을 그대로 위젯에 돌려준다. 위젯이 사람의 "확인하고 질문하기" 누름 뒤에
// 까닭 `notice-acknowledged` 를 실어 부르면 확인을 먼저 기록(POST)한 뒤에 토큰 끝점을 부른다. 끝점이 답하지 못하면 던진다.
//
// 위젯 요소는 사이트를 고를 때마다 새로 만든다. 위젯은 같은 사이트의 화면에 든 대화를 그대로 두므로 요소를 재사용하면 같은
// 에이전트의 두 사이트 사이를 바꿔도 앞 사이트의 대화가 화면에 남는다.
//
// 사이트를 바꾼 뒤의 정보 글(`#pp-switched`)은 사람이 새 위젯을 처음 만질 때(누르거나 키를 누를 때) 거둔다. 위젯이 붙자마자
// 저장한 대화를 되돌리려고 토큰을 받는 것, 토큰이 끝나 새로 받는 것, 다른 창에서 돌아온 신호로 새로 받는 것은 모두 사람이 한
// 일이 아니므로 토큰 요청을 기준으로 삼지 않는다.
//
// 이 파일에서만 전역 `fetch` 를 쓴다(`web/eslint.config.mjs` 의 예외 블록). 부르는 것이 Agent OS 의 API 가 아니라
// 위젯 미리보기 페이지 자신의 끝점이라 생성 클라이언트를 거치지 않는다.

(function (): void {
  type Assurance = "anonymous" | "login" | "both";

  interface SiteData {
    readonly name: string;
    readonly assurance: Assurance;
    readonly reportUrl: string | null;
  }

  interface Parts {
    readonly box: HTMLElement;
    readonly login: HTMLElement;
    readonly switched: HTMLElement;
    readonly switchedTemplate: HTMLTemplateElement;
    readonly report: HTMLAnchorElement;
    /** 사이트가 하나면 서버가 셀렉트를 그리지 않아 없다. */
    readonly select: HTMLSelectElement | null;
  }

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
    const { name, assurance, reportUrl } = value;
    const assuranceValue = assuranceOf(assurance);
    if (
      typeof name !== "string" ||
      assuranceValue === undefined ||
      (reportUrl !== null && typeof reportUrl !== "string")
    ) {
      return undefined;
    }
    return { name, assurance: assuranceValue, reportUrl };
  }

  function readSites(): SiteData[] {
    const block = document.getElementById("pp-data");
    const parsed: unknown = JSON.parse(block?.textContent ?? "{}");
    const list = isRecord(parsed) ? parsed["sites"] : undefined;
    const sites: SiteData[] = [];
    if (Array.isArray(list)) {
      const entries: unknown[] = list;
      for (const entry of entries) {
        const site = readSite(entry);
        if (site !== undefined) {
          sites.push(site);
        }
      }
    }
    return sites;
  }

  /** 그 사이트의 끝점 주소. `name` 은 확인·토큰 끝점이다. */
  function endpoint(site: SiteData, name: "acknowledgement" | "token"): string {
    return `/portal/sites/${encodeURIComponent(site.name)}/${name}`;
  }

  /** 고지 확인을 기록한다. 쿠키는 서버가 이 응답으로 낸다. 204 만 기록된 것이다. */
  async function recordAcknowledgement(site: SiteData): Promise<boolean> {
    try {
      const response = await fetch(endpoint(site, "acknowledgement"), {
        method: "POST",
        credentials: "same-origin",
      });
      return response.status === 204;
    } catch {
      return false;
    }
  }

  /** 위젯이 토큰 함수에 넘기는 인자의 `reason` 이 고지 확인 직후인지. 인자가 없거나 꼴이 다르면 아니다. */
  function acknowledgedNow(argument: unknown): boolean {
    return isRecord(argument) && argument["reason"] === "notice-acknowledged";
  }

  /**
   * 위젯이 요청을 보낼 때 부르는 토큰 함수. 고지 확인 직후라는 까닭을 받으면 확인을 먼저 기록하고, 기록하지 못하면 던진다.
   * 토큰 끝점의 답(`{status}` 나 `{token}`)은 JSON 으로 읽어 꼴을 보지 않고 그대로 돌려준다(어떤 꼴인지는 위젯이 읽는다).
   * 끝점이 200 으로 답하지 못하거나 JSON 이 아니면 던져 위젯이 토큰을 받지 못한 것으로 읽게 한다.
   */
  function tokenProviderOf(site: SiteData): (argument?: unknown) => Promise<unknown> {
    return async (argument?: unknown): Promise<unknown> => {
      if (acknowledgedNow(argument) && !(await recordAcknowledgement(site))) {
        throw new Error("고지 확인을 기록하지 못했다");
      }
      const response = await fetch(endpoint(site, "token"), {
        method: "POST",
        credentials: "same-origin",
      });
      if (response.status !== 200) {
        throw new Error(`토큰 끝점이 ${String(response.status)} 로 답했다`);
      }
      const answer: unknown = await response.json();
      return answer;
    };
  }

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

  function findParts(): Parts | undefined {
    const box = byId("pp-widget");
    const login = byId("pp-login");
    const switched = byId("pp-switched");
    const switchedTemplate = templateById("pp-switched-template");
    const report = anchorById("pp-report");
    const picked = document.getElementById("pp-site");
    if (
      box === null ||
      login === null ||
      switched === null ||
      switchedTemplate === null ||
      report === null
    ) {
      return undefined;
    }
    return {
      box,
      login,
      switched,
      switchedTemplate,
      report,
      select: picked instanceof HTMLSelectElement ? picked : null,
    };
  }

  /** 사이트를 바꾼 뒤의 정보 글을 세운다. 템플릿을 복제해 `role="status"` 자리에 넣어야 화면 읽기 프로그램이 새 글로 읽는다. */
  function announceSwitched(parts: Parts): void {
    parts.switched.replaceChildren(parts.switchedTemplate.content.cloneNode(true));
  }

  function clearSwitched(parts: Parts): void {
    parts.switched.replaceChildren();
  }

  /**
   * 위젯 요소를 새로 만들어 위젯 자리에 붙인다(로그인 사이트는 만들지 않는다). `site` 속성 하나만 달고 토큰 함수를 둔다. 위젯
   * 번들이 아직 요소를 정의하지 않았을 수 있다. 속성은 요소가 올라올 때 읽히고, 이 프로퍼티는 정의 전후 어느 때든 둔다.
   * 사람이 위젯을 처음 만지면(눌렀거나 키를 눌렀다) 정보 글을 거둔다.
   */
  function mountWidget(parts: Parts, site: SiteData): void {
    parts.box.querySelectorAll("agent-os-widget").forEach((old) => {
      old.remove();
    });
    parts.login.hidden = site.assurance !== "login";
    if (site.assurance === "login") {
      return;
    }
    const element = document.createElement("agent-os-widget");
    element.setAttribute("site", site.name);
    for (const type of ["pointerdown", "keydown"]) {
      element.addEventListener(
        type,
        () => {
          clearSwitched(parts);
        },
        { capture: true, once: true },
      );
    }
    Reflect.set(element, "tokenProvider", tokenProviderOf(site));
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

  /** 사이트를 고른다. 처음 열 때도 셀렉트로 바꿀 때도 같은 일이다(정보 글만 바꿀 때 더한다). */
  function choose(parts: Parts, site: SiteData): void {
    current = site;
    const url = new URL(window.location.href);
    url.searchParams.set("site", site.name);
    window.history.replaceState(null, "", url);
    if (parts.select !== null) {
      parts.select.value = site.name;
    }
    draw(parts, site);
  }

  function bind(parts: Parts, sites: readonly SiteData[]): void {
    parts.select?.addEventListener("change", () => {
      const picked = sites.find((site) => site.name === parts.select?.value);
      if (picked === undefined || picked === current) {
        return;
      }
      choose(parts, picked);
      announceSwitched(parts);
    });
  }

  const sites = readSites();
  const wanted = new URLSearchParams(window.location.search).get("site");
  const chosen = sites.find((site) => site.name === wanted) ?? sites[0];
  const parts = findParts();
  if (chosen === undefined || parts === undefined) {
    return;
  }
  bind(parts, sites);
  choose(parts, chosen);
})();
