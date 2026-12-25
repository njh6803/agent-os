// 생성물이다. 손으로 고치지 않는다. widget-admin/openapi.json 에서 `pnpm -C web run generate:api-client` 로 만든다.
// openapi-typescript 의 출력 그대로다(web/tools/generate-api-client.ts).

export interface paths {
  "/health": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Health */
    get: operations["read_health"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/internal/portal-settings": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 위젯 테스트 페이지에 담은 사이트의 설정을 답한다 */
    get: operations["read_portal_settings"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/operator/login-servers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 로그인 서버 목록과 회사에 등록할 주소의 틀을 답한다 */
    get: operations["list_login_servers"];
    put?: never;
    /** 새 로그인 서버를 등록한다 */
    post: operations["create_login_server"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/operator/login-servers/{name}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 로그인 서버 하나와 회사에 등록할 주소의 틀을 답한다 */
    get: operations["read_login_server"];
    /** 로그인 서버를 고친다. 본문의 이름이 경로의 이름과 다르면 이름 바꾸기다 */
    put: operations["update_login_server"];
    post?: never;
    /** 로그인 서버를 지운다. 바꾼 기록은 남는다 */
    delete: operations["delete_login_server"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/operator/me": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 로그인한 운영자 계정의 이름을 답한다 */
    get: operations["read_operator_me"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/operator/refresh": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 받은 로그인 쿠키로 Agent OS 의 로그인을 갱신하고 새 쿠키를 그대로 돌려준다 */
    post: operations["refresh_operator_login"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/operator/sites": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 사이트 목록을 답한다 */
    get: operations["list_sites"];
    put?: never;
    /** 새 사이트를 등록한다 */
    post: operations["create_site"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/operator/sites/{name}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 사이트 하나의 위젯 설정과 위젯 테스트 페이지 설정을 답한다 */
    get: operations["read_site"];
    /** 사이트의 위젯 설정과 위젯 테스트 페이지 설정을 통째로 바꾼다 */
    put: operations["update_site"];
    post?: never;
    /** 사이트를 지운다. 바꾼 기록은 남는다 */
    delete: operations["delete_site"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/widget-settings/{site}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 사이트 하나의 위젯 설정을 읽는다 */
    get: operations["read_widget_settings"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
}
export type webhooks = Record<string, never>;
export interface components {
  schemas: {
    /**
     * AddressTemplates
     * @description 회사에 등록할 주소 넷의 틀. 이름이 들 자리는 `{name}` 이다.
     */
    AddressTemplates: {
      /** Login */
      login: string;
      /** Login Callback */
      login_callback: string;
      /** Logout */
      logout: string;
      /** Logout Done */
      logout_done: string;
    };
    /**
     * Assurance
     * @description 위젯 테스트 페이지가 그 사이트에 어떤 신원 확인을 허락하는가.
     * @enum {string}
     */
    Assurance: "anonymous" | "login" | "both";
    /**
     * ClientAuth
     * @description 비밀 값을 로그인 서버에 보내는 방법.
     * @enum {string}
     */
    ClientAuth: "basic" | "post";
    /**
     * ClosedReason
     * @description 사이트가 위젯 테스트 페이지에서 닫히는 까닭. 이름은 위젯 테스트 페이지의 서버 로그에도
     *     남는다.
     * @enum {string}
     */
    ClosedReason:
      "issuer_not_in_site_file" | "origin_not_allowed" | "key_mismatch" | "login_server_missing";
    /**
     * ErrorCode
     * @description 에러 봉투의 어휘. 표 안의 상태 코드와 1:1 이다.
     * @enum {string}
     */
    ErrorCode:
      | "unauthorized"
      | "forbidden"
      | "invalid_request"
      | "not_found"
      | "conflict"
      | "service_unavailable"
      | "portal_unavailable"
      | "internal_error";
    /**
     * ErrorEnvelope
     * @description 에러 응답의 모양. 성공 응답은 이것으로 감싸지 않는다.
     */
    ErrorEnvelope: {
      code: components["schemas"]["ErrorCode"];
      /** Message */
      message: string;
      /** Request Id */
      request_id: string;
      /** Violations */
      violations: components["schemas"]["Violation"][];
    };
    /**
     * ExampleQuestionsStyle
     * @description 예시 질문을 보이는 모양.
     * @enum {string}
     */
    ExampleQuestionsStyle: "list" | "pills" | "band";
    /**
     * ExpiryNoticeStyle
     * @description 로그인 만료 안내를 보이는 모양.
     * @enum {string}
     */
    ExpiryNoticeStyle: "card" | "overlay" | "banner";
    /**
     * Health
     * @description 살아 있다는 것만 답한다. 내부 구성을 싣지 않는다.
     */
    Health: {
      /**
       * Status
       * @constant
       */
      status: "ok";
    };
    /**
     * LoginMethod
     * @description 로그인 방식.
     * @enum {string}
     */
    LoginMethod: "oidc";
    /**
     * LoginPromptStyle
     * @description 로그인 전의 모양.
     * @enum {string}
     */
    LoginPromptStyle: "card" | "input_button" | "intro_button";
    /**
     * LoginServer
     * @description 로그인 서버 항목 하나.
     */
    LoginServer: {
      client_auth: components["schemas"]["ClientAuth"];
      /** Client Id */
      client_id: string;
      /** Issuer */
      issuer: string;
      /** Last Changed At */
      last_changed_at: string | null;
      /** Last Changed By */
      last_changed_by: string | null;
      logout: components["schemas"]["LoginServerLogout"];
      method: components["schemas"]["LoginMethod"];
      /** Name */
      name: string;
      /** Save Number */
      save_number: string;
      /** Scopes */
      scopes: string[];
      secret_state: components["schemas"]["SecretState"];
      session: components["schemas"]["SessionKind"];
      /** Session Minutes */
      session_minutes: number | null;
      /** Sites */
      sites: string[];
      /** Subject Claim */
      subject_claim: string;
    };
    /**
     * LoginServerAddresses
     * @description 회사에 등록할 주소의 틀과, 사이트가 그 주소를 받는지의 표시.
     */
    LoginServerAddresses: {
      /** Accepted By Sites */
      accepted_by_sites: boolean;
      /** Login */
      login: string;
      /** Login Callback */
      login_callback: string;
      /** Logout */
      logout: string;
      /** Logout Done */
      logout_done: string;
    };
    /**
     * LoginServerCreate
     * @description 로그인 서버를 등록하는 요청.
     */
    LoginServerCreate: {
      client_auth: components["schemas"]["ClientAuth"];
      /** Client Id */
      client_id: string;
      /** Client Secret */
      client_secret: string | null;
      /** Issuer */
      issuer: string;
      logout: components["schemas"]["LoginServerLogout"];
      method: components["schemas"]["LoginMethod"];
      /** Name */
      name: string;
      /** Scopes */
      scopes: string[];
      session: components["schemas"]["SessionKind"];
      /** Session Minutes */
      session_minutes: number | null;
      /** Subject Claim */
      subject_claim: string;
    };
    /**
     * LoginServerDetail
     * @description 로그인 서버 항목 하나의 답.
     */
    LoginServerDetail: {
      addresses: components["schemas"]["LoginServerAddresses"] | null;
      login_server: components["schemas"]["LoginServer"];
    };
    /**
     * LoginServerList
     * @description 로그인 서버의 목록.
     */
    LoginServerList: {
      addresses: components["schemas"]["LoginServerAddresses"] | null;
      /** Login Servers */
      login_servers: components["schemas"]["LoginServer"][];
    };
    /**
     * LoginServerLogout
     * @description 로그아웃 방식.
     * @enum {string}
     */
    LoginServerLogout: "local" | "login_server";
    /**
     * LoginServerSecretAnswer
     * @description 위젯 테스트 페이지의 서버가 암호화한 글.
     */
    LoginServerSecretAnswer: {
      /** Client Secret Sealed */
      client_secret_sealed: string;
    };
    /**
     * LoginServerSecretRequest
     * @description 비밀 값 하나를 암호화해 달라는 물음. 발급자와 클라이언트 식별자에 묶인다.
     */
    LoginServerSecretRequest: {
      /** Client Id */
      client_id: string;
      /** Client Secret */
      client_secret: string;
      /** Issuer */
      issuer: string;
    };
    /**
     * LoginServerStatesAnswer
     * @description 풀리지 않는 항목의 이름들과 등록할 주소의 틀.
     */
    LoginServerStatesAnswer: {
      addresses: components["schemas"]["AddressTemplates"];
      /** Unreadable */
      unreadable: string[];
    };
    /**
     * LoginServerStatesRequest
     * @description 위젯 테스트 페이지의 서버에 보내는 항목의 목록. 비어 있어도 되고 1,000개까지다.
     */
    LoginServerStatesRequest: {
      /** Login Servers */
      login_servers: components["schemas"]["LoginServerToCheck"][];
    };
    /**
     * LoginServerToCheck
     * @description 암호화한 글이 풀리는지 물을 항목 하나.
     */
    LoginServerToCheck: {
      /** Client Id */
      client_id: string;
      /** Client Secret Sealed */
      client_secret_sealed: string;
      /** Issuer */
      issuer: string;
      /** Name */
      name: string;
    };
    /**
     * LoginServerUpdate
     * @description 로그인 서버를 고치는 요청.
     */
    LoginServerUpdate: {
      client_auth: components["schemas"]["ClientAuth"];
      /** Client Id */
      client_id: string;
      /** Client Secret */
      client_secret: string | null;
      /** Issuer */
      issuer: string;
      logout: components["schemas"]["LoginServerLogout"];
      method: components["schemas"]["LoginMethod"];
      /** Name */
      name: string;
      /** Save Number */
      save_number: string;
      /** Scopes */
      scopes: string[];
      session: components["schemas"]["SessionKind"];
      /** Session Minutes */
      session_minutes: number | null;
      /** Subject Claim */
      subject_claim: string;
    };
    /**
     * LogoutMethod
     * @description 로그아웃 주소를 부르는 방법.
     * @enum {string}
     */
    LogoutMethod: "background" | "new_window";
    /**
     * Mode
     * @description 위젯의 밝기.
     * @enum {string}
     */
    Mode: "light" | "dark";
    /**
     * NoticeFullStyle
     * @description 고지 전문을 보이는 모양.
     * @enum {string}
     */
    NoticeFullStyle: "inline" | "overlay" | "card";
    /**
     * OperatorMe
     * @description 로그인한 운영자 계정의 이름.
     */
    OperatorMe: {
      /** Name */
      name: string;
    };
    /**
     * PortalClosed
     * @description 위젯 테스트 페이지가 그 사이트를 열지 않는다. 까닭이 하나 이상 붙는다.
     */
    PortalClosed: {
      /** Reasons */
      reasons: components["schemas"]["ClosedReason"][];
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      state: "closed";
    };
    /**
     * PortalLoginServer
     * @description 안쪽 길이 싣는 로그인 서버 항목 하나. 칸 열과 암호화한 비밀 값이다.
     */
    PortalLoginServer: {
      client_auth: components["schemas"]["ClientAuth"];
      /** Client Id */
      client_id: string;
      /** Client Secret Sealed */
      client_secret_sealed: string;
      /** Issuer */
      issuer: string;
      logout: components["schemas"]["LoginServerLogout"];
      method: components["schemas"]["LoginMethod"];
      /** Name */
      name: string;
      /** Scopes */
      scopes: string[];
      session: components["schemas"]["SessionKind"];
      /** Session Minutes */
      session_minutes: number | null;
      /** Subject Claim */
      subject_claim: string;
    };
    /**
     * PortalOpen
     * @description 위젯 테스트 페이지가 그 사이트를 연다.
     */
    PortalOpen: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      state: "open";
    };
    /**
     * PortalSettings
     * @description 위젯 테스트 페이지에 담은 사이트와 로그인 서버 항목의 목록. 각각 이름의 오름차순이다.
     */
    PortalSettings: {
      /** Login Servers */
      login_servers: components["schemas"]["PortalLoginServer"][];
      /** Sites */
      sites: components["schemas"]["PortalSite"][];
    };
    /**
     * PortalSite
     * @description 위젯 테스트 페이지에 담은 사이트 하나. 사이트 이름과 신원 확인에 필요한 칸만 싣는다.
     */
    PortalSite: {
      assurance: components["schemas"]["Assurance"];
      /** Issuer */
      issuer: string;
      /** Login Server */
      login_server: string | null;
      /** Name */
      name: string;
      /** Report Url */
      report_url: string | null;
      /** Widget Name */
      widget_name: string;
    };
    /**
     * PortalUnknown
     * @description 위젯 테스트 페이지에 묻지 못했거나 답을 읽지 못해 열리는지 확인하지 못했다.
     */
    PortalUnknown: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      state: "unknown";
    };
    /**
     * Reason
     * @description 거절 한 줄의 까닭 이름.
     * @enum {string}
     */
    Reason:
      | "required"
      | "bad_format"
      | "too_long"
      | "malformed"
      | "not_url"
      | "url_userinfo"
      | "name_taken"
      | "issuer_taken"
      | "out_of_range"
      | "unknown_login_server"
      | "in_use";
    /**
     * SecretState
     * @description 저장한 비밀 값의 상태.
     * @enum {string}
     */
    SecretState: "set" | "must_reenter" | "unknown";
    /**
     * SessionKind
     * @description 로그인을 유지하는 시간의 기준.
     * @enum {string}
     */
    SessionKind: "fixed" | "id_token";
    /**
     * Site
     * @description 사이트 하나. 모든 칸과 저장 번호와 마지막으로 바꾼 때와 계정과 열림이다.
     */
    Site: {
      /** Agent */
      agent: string | null;
      assurance: components["schemas"]["Assurance"] | null;
      /** Contact Url */
      contact_url: string | null;
      /** Example Questions */
      example_questions: string[];
      example_questions_style: components["schemas"]["ExampleQuestionsStyle"];
      expiry_notice_style: components["schemas"]["ExpiryNoticeStyle"];
      /** Heading */
      heading: string | null;
      /** Hide Mode Switch */
      hide_mode_switch: boolean;
      /** Intro */
      intro: string | null;
      /** Issuer */
      issuer: string | null;
      /** Last Changed At */
      last_changed_at: string | null;
      /** Last Changed By */
      last_changed_by: string | null;
      /** Login Label */
      login_label: string | null;
      login_prompt_style: components["schemas"]["LoginPromptStyle"];
      /** Login Server */
      login_server: string | null;
      /** Login Url */
      login_url: string | null;
      logout_method: components["schemas"]["LogoutMethod"];
      /** Logout Url */
      logout_url: string | null;
      mode: components["schemas"]["Mode"] | null;
      /** Name */
      name: string;
      /** Notice Full */
      notice_full: string | null;
      notice_full_style: components["schemas"]["NoticeFullStyle"];
      /** Notice Summary */
      notice_summary: string | null;
      /** Placeholder */
      placeholder: string | null;
      /** Portal Enabled */
      portal_enabled: boolean;
      /** Portal Openness */
      portal_openness:
        | (
            | components["schemas"]["PortalOpen"]
            | components["schemas"]["PortalClosed"]
            | components["schemas"]["PortalUnknown"]
          )
        | null;
      /** Report Url */
      report_url: string | null;
      /** Save Number */
      save_number: string;
      /** Tab Title */
      tab_title: string | null;
      theme: components["schemas"]["Theme"];
    };
    /**
     * SiteCreate
     * @description 사이트 등록의 요청. 이름과 모든 칸을 보낸다.
     */
    SiteCreate: {
      /** Agent */
      agent: string | null;
      assurance: components["schemas"]["Assurance"] | null;
      /** Contact Url */
      contact_url: string | null;
      /** Example Questions */
      example_questions: string[];
      example_questions_style: components["schemas"]["ExampleQuestionsStyle"];
      expiry_notice_style: components["schemas"]["ExpiryNoticeStyle"];
      /** Heading */
      heading: string | null;
      /** Hide Mode Switch */
      hide_mode_switch: boolean;
      /** Intro */
      intro: string | null;
      /** Issuer */
      issuer: string | null;
      /** Login Label */
      login_label: string | null;
      login_prompt_style: components["schemas"]["LoginPromptStyle"];
      /** Login Server */
      login_server: string | null;
      /** Login Url */
      login_url: string | null;
      logout_method: components["schemas"]["LogoutMethod"];
      /** Logout Url */
      logout_url: string | null;
      mode: components["schemas"]["Mode"] | null;
      /** Name */
      name: string;
      /** Notice Full */
      notice_full: string | null;
      notice_full_style: components["schemas"]["NoticeFullStyle"];
      /** Notice Summary */
      notice_summary: string | null;
      /** Placeholder */
      placeholder: string | null;
      /** Portal Enabled */
      portal_enabled: boolean;
      /** Report Url */
      report_url: string | null;
      /** Tab Title */
      tab_title: string | null;
      theme: components["schemas"]["Theme"];
    };
    /**
     * SiteList
     * @description 사이트 목록. 마지막으로 바꾼 때가 가까운 차례이고 쪽을 나누지 않는다.
     */
    SiteList: {
      /** Sites */
      sites: components["schemas"]["SiteSummary"][];
    };
    /**
     * SiteOpenness
     * @description 물은 사이트 하나의 답. 위젯 테스트 페이지의 서버가 정하므로 열림과 닫힘 둘뿐이다.
     */
    SiteOpenness: {
      /** Name */
      name: string;
      /** Openness */
      openness: components["schemas"]["PortalOpen"] | components["schemas"]["PortalClosed"];
    };
    /**
     * SiteOpennessAnswer
     * @description 위젯 테스트 페이지의 서버가 답하는 사이트마다의 열림. 받은 사이트의 이름만 싣는다.
     */
    SiteOpennessAnswer: {
      /** Sites */
      sites: components["schemas"]["SiteOpenness"][];
    };
    /**
     * SiteOpennessRequest
     * @description 위젯 테스트 페이지의 서버에 보내는 물음. 사이트의 목록이다.
     */
    SiteOpennessRequest: {
      /** Sites */
      sites: components["schemas"]["SiteToCheck"][];
    };
    /**
     * SiteSummary
     * @description 사이트 목록의 줄 하나.
     */
    SiteSummary: {
      /** Agent */
      agent: string | null;
      assurance: components["schemas"]["Assurance"] | null;
      /** Heading */
      heading: string | null;
      /** Issuer */
      issuer: string | null;
      /** Last Changed At */
      last_changed_at: string | null;
      /** Last Changed By */
      last_changed_by: string | null;
      /** Name */
      name: string;
      /** Portal Enabled */
      portal_enabled: boolean;
      /** Portal Openness */
      portal_openness:
        | (
            | components["schemas"]["PortalOpen"]
            | components["schemas"]["PortalClosed"]
            | components["schemas"]["PortalUnknown"]
          )
        | null;
    };
    /**
     * SiteToCheck
     * @description 열리는지 물을 사이트 하나. 이름, 발급자, 신원 확인 방식, 로그인 서버 이름이다.
     */
    SiteToCheck: {
      assurance: components["schemas"]["Assurance"];
      /** Issuer */
      issuer: string;
      /** Login Server */
      login_server: string | null;
      /** Name */
      name: string;
    };
    /**
     * SiteUpdate
     * @description 사이트 고치기의 요청. 모든 칸과 화면이 읽은 저장 번호를 보낸다.
     */
    SiteUpdate: {
      /** Agent */
      agent: string | null;
      assurance: components["schemas"]["Assurance"] | null;
      /** Contact Url */
      contact_url: string | null;
      /** Example Questions */
      example_questions: string[];
      example_questions_style: components["schemas"]["ExampleQuestionsStyle"];
      expiry_notice_style: components["schemas"]["ExpiryNoticeStyle"];
      /** Heading */
      heading: string | null;
      /** Hide Mode Switch */
      hide_mode_switch: boolean;
      /** Intro */
      intro: string | null;
      /** Issuer */
      issuer: string | null;
      /** Login Label */
      login_label: string | null;
      login_prompt_style: components["schemas"]["LoginPromptStyle"];
      /** Login Server */
      login_server: string | null;
      /** Login Url */
      login_url: string | null;
      logout_method: components["schemas"]["LogoutMethod"];
      /** Logout Url */
      logout_url: string | null;
      mode: components["schemas"]["Mode"] | null;
      /** Notice Full */
      notice_full: string | null;
      notice_full_style: components["schemas"]["NoticeFullStyle"];
      /** Notice Summary */
      notice_summary: string | null;
      /** Placeholder */
      placeholder: string | null;
      /** Portal Enabled */
      portal_enabled: boolean;
      /** Report Url */
      report_url: string | null;
      /** Save Number */
      save_number: string;
      /** Tab Title */
      tab_title: string | null;
      theme: components["schemas"]["Theme"];
    };
    /**
     * Theme
     * @description 위젯의 색 이름.
     * @enum {string}
     */
    Theme: "guncheong" | "nokcheong" | "jacho" | "jjokbit";
    /**
     * Violation
     * @description 거절 한 줄. field 는 `body.login_url` 처럼 점으로 이은 경로 문자열이다.
     */
    Violation: {
      /** Field */
      field: string;
      /** Message */
      message: string;
      reason: components["schemas"]["Reason"];
      /** Site */
      site: string | null;
    };
    /**
     * WidgetSettings
     * @description 사이트의 위젯 설정. 값이 없으면 null, 예시 질문은 빈 목록, 밝기 스위치 숨기기는 거짓이다.
     */
    WidgetSettings: {
      /** Agent */
      agent: string | null;
      /** Contact Url */
      contact_url: string | null;
      /** Example Questions */
      example_questions: string[];
      example_questions_style: components["schemas"]["ExampleQuestionsStyle"] | null;
      expiry_notice_style: components["schemas"]["ExpiryNoticeStyle"] | null;
      /** Heading */
      heading: string | null;
      /** Hide Mode Switch */
      hide_mode_switch: boolean;
      /** Intro */
      intro: string | null;
      /** Login Label */
      login_label: string | null;
      login_prompt_style: components["schemas"]["LoginPromptStyle"] | null;
      /** Login Url */
      login_url: string | null;
      logout_method: components["schemas"]["LogoutMethod"] | null;
      /** Logout Url */
      logout_url: string | null;
      mode: components["schemas"]["Mode"] | null;
      /** Notice Full */
      notice_full: string | null;
      notice_full_style: components["schemas"]["NoticeFullStyle"] | null;
      /** Notice Summary */
      notice_summary: string | null;
      /** Placeholder */
      placeholder: string | null;
      /** Schema Version */
      schema_version: number;
      /** Tab Title */
      tab_title: string | null;
      theme: components["schemas"]["Theme"] | null;
    };
  };
  responses: never;
  parameters: never;
  requestBodies: never;
  headers: never;
  pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
  read_health: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Health"];
        };
      };
    };
  };
  read_portal_settings: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["PortalSettings"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  list_login_servers: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LoginServerList"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  create_login_server: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["LoginServerCreate"];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LoginServerDetail"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 위젯 테스트 페이지의 서버가 답하지 않아 저장하지 못했다 */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  read_login_server: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        name: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LoginServerDetail"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 찾는 것이 없다 */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  update_login_server: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        name: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["LoginServerUpdate"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LoginServerDetail"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 찾는 것이 없다 */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 다른 저장이 먼저 있었다 */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 위젯 테스트 페이지의 서버가 답하지 않아 저장하지 못했다 */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  delete_login_server: {
    parameters: {
      query: {
        save_number: string;
      };
      header?: never;
      path: {
        name: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 찾는 것이 없다 */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 다른 저장이 먼저 있었다 */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  read_operator_me: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["OperatorMe"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  refresh_operator_login: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 갱신했다 */
      204: {
        headers: {
          /** @description Agent OS 가 낸 `Set-Cookie` 줄들을 줄마다 글자 그대로 옮긴다 */
          "Set-Cookie"?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          /** @description Agent OS 가 낸 `Set-Cookie` 줄들을 줄마다 글자 그대로 옮긴다 */
          "Set-Cookie"?: string;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  list_sites: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["SiteList"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  create_site: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SiteCreate"];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Site"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  read_site: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        name: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Site"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 찾는 것이 없다 */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  update_site: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        name: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SiteUpdate"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["Site"];
        };
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 찾는 것이 없다 */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 다른 저장이 먼저 있었다 */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  delete_site: {
    parameters: {
      query: {
        save_number: string;
      };
      header?: never;
      path: {
        name: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 로그인하지 않았다 */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 이 요청의 출처를 받지 않는다 */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 찾는 것이 없다 */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 다른 저장이 먼저 있었다 */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 로그인을 확인하지 못했다 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
  read_widget_settings: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        site: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["WidgetSettings"];
        };
      };
      /** @description 찾는 것이 없다 */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 서버가 요청을 처리하지 못했다 */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
    };
  };
}
