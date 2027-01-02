// 생성물이다. 손으로 고치지 않는다. 루트 openapi.json 에서 `pnpm -C web run generate:api-client` 로 만든다.
// openapi-typescript 의 출력에서 재귀 Json 한 자리만 unknown 으로 바꿨다(web/tools/generate-api-client.ts).

export interface paths {
  "/accounts": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 계정 전부를 시스템 관리자부터 이름순으로 읽는다 */
    get: operations["list_accounts"];
    put?: never;
    /** 관리자 계정을 비밀번호 없이 만들고 첫 비밀번호 링크를 받는다 */
    post: operations["create_account"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/accounts/{name}/active": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    /** 계정을 활성이나 비활성으로 바꾼다. 이미 그 상태면 아무것도 바꾸지 않는다 */
    put: operations["set_account_active"];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/accounts/{name}/link": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 그 계정의 앞 링크를 못 쓰게 하고 새 비밀번호 링크를 만든다 */
    post: operations["create_password_link"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/accounts/{name}/unlock": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 계정의 잠금과 틀린 횟수를 지운다 */
    post: operations["unlock_account"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/auth/login": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 계정 이름과 비밀번호로 로그인하고 쿠키 둘을 받는다 */
    post: operations["log_in"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/auth/logout": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 이 로그인을 끊고 쿠키를 지운다 */
    post: operations["log_out"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/auth/me": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 지금 로그인한 계정을 짧은 JWT 만 보고 답한다 */
    get: operations["get_me"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/auth/password": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 로그인한 계정이 자기 비밀번호를 바꾼다. 이 브라우저의 로그인만 남는다 */
    post: operations["change_my_password"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/auth/refresh": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 갱신용 번호 쿠키 하나로 로그인을 잇고 새 쿠키 둘을 받는다 */
    post: operations["refresh_login"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/auth/set-password": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 비밀번호 링크로 비밀번호를 정한다. 로그인은 시키지 않는다 */
    post: operations["set_password_by_link"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/auth/setup": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 첫 계정이 필요한지 로그인 없이 묻는다 */
    get: operations["get_setup"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/backup-schedules": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 백업 예약 전부를 다음 실행과 가장 최근 백업과 함께 읽는다 */
    get: operations["list_backup_schedules"];
    put?: never;
    /** 켜진 백업 예약 하나를 만든다 */
    post: operations["create_backup_schedule"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/backup-schedules/preview": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 적은 표현식과 시간대로 다음에 도는 세 때를 서버가 센다 */
    post: operations["preview_backup_schedule"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/backup-schedules/{schedule_id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    /** 예약의 표현식과 시간대와 남길 개수를 고친다 */
    put: operations["update_backup_schedule"];
    post?: never;
    /** 예약을 지운다. 그 예약이 만든 백업은 남는다 */
    delete: operations["delete_backup_schedule"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/backup-schedules/{schedule_id}/enabled": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    /** 예약을 켜거나 끈다. 켜면 다음 실행을 지금부터 세고 끄면 비운다 */
    put: operations["set_backup_schedule_enabled"];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/backup-status": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** '백업' 메뉴 옆에 붙일 경고 하나를 읽는다 */
    get: operations["get_backup_status"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/backups": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Agent OS 쪽 백업을 최근 것부터 한 쪽씩, 볼륨 전체의 요약과 함께 읽는다 */
    get: operations["list_backups"];
    put?: never;
    /** '지금 백업'을 따로 띄우고 그 이름을 바로 돌려준다 */
    post: operations["create_backup"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/backups/{name}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /** 백업이나 실패의 기록 하나를 지운다 */
    delete: operations["delete_backup"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/conversations": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 이어 가기로 이어진 실행들을 대화 한 줄씩으로 묶어 최근 것부터 한 쪽씩 */
    get: operations["list_conversations"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/end-user/runs": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 서명한 최종 사용자로 실행 하나를 일으켜 그 항목을 생기는 대로 흘린다 */
    post: operations["start_end_user_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/end-user/runs/{run_id}/approval": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 서명한 최종 사용자의 멈춘 실행에 결정 하나를 내고 결정 항목부터 흘린다 */
    post: operations["decide_end_user_approval"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/end-user/runs/{run_id}/continuation": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 서명한 최종 사용자의 끝난 실행을 이어 가는 새 실행을 일으켜 그 항목을 흘린다 */
    post: operations["continue_end_user_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/end-user/runs/{run_id}/stop": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 서명한 최종 사용자의 도는 실행을 멈춘다. 결말은 열린 스트림으로 온다 */
    post: operations["stop_end_user_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/end-user/runs/{run_id}/subscription": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 서명한 최종 사용자의 실행에 다시 붙어 놓친 항목부터 결말까지 흘린다 */
    get: operations["subscribe_end_user_run"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluation-agents/{name}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Evaluation Agent */
    get: operations["read_evaluation_agent"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluation-comparison": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Compare Evaluations */
    get: operations["compare_evaluations"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluation-comparison/report": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Comparison Report */
    get: operations["read_comparison_report"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluation-sets": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List Sets */
    get: operations["list_evaluation_sets"];
    put?: never;
    /** Create Set */
    post: operations["create_evaluation_set"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluation-sets/check": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** Check File */
    post: operations["check_evaluation_set_file"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluation-sets/{set_id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Set */
    get: operations["read_evaluation_set"];
    /** Update Set */
    put: operations["update_evaluation_set"];
    post?: never;
    /** Delete Set */
    delete: operations["delete_evaluation_set"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List Evaluations */
    get: operations["list_evaluations"];
    put?: never;
    /** Start Evaluation */
    post: operations["start_evaluation"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Evaluation */
    get: operations["read_evaluation"];
    put?: never;
    post?: never;
    /** Delete Evaluation */
    delete: operations["delete_evaluation"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/answers": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List Answers */
    get: operations["list_evaluation_answers"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/answers/{run_id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Answer */
    get: operations["read_evaluation_answer"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/answers/{run_id}/verdict": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    /** Set Verdict */
    put: operations["set_evaluation_verdict"];
    post?: never;
    /** Delete Verdict */
    delete: operations["delete_evaluation_verdict"];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/items": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List Items */
    get: operations["list_evaluation_items"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/report": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Evaluation Report */
    get: operations["read_evaluation_report"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/resume": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** Resume Evaluation */
    post: operations["resume_evaluation"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/retry": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** Retry Evaluation */
    post: operations["retry_evaluation"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/runs/{run_id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read Evaluation Run */
    get: operations["read_evaluation_run"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/evaluations/{evaluation_id}/stop": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** Stop Evaluation */
    post: operations["stop_evaluation"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/health": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 살아 있는지만 답한다 */
    get: operations["read_health"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/plugins": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 등록된 플러그인 전부를 종류를 가리지 않고 켜짐과 함께 한 목록으로 */
    get: operations["list_plugins"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/plugins/{kind}/{name}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 플러그인 하나를 켜짐과 매니페스트 통째로를 든 행으로 */
    get: operations["read_plugin"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/plugins/{kind}/{name}/connection-check": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 켜 둔 원격 MCP 서버나 모델에 붙는지 확인한다 */
    get: operations["check_connection"];
    put?: never;
    /** 켜 둔 stdio MCP 서버를 한 번 띄워 붙는지 확인한다 */
    post: operations["check_connection_by_launching"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/plugins/{kind}/{name}/enabled": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    /** 플러그인 하나를 켜거나 끈다 */
    put: operations["set_plugin_enabled"];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/runs": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 실행 하나를 일으켜 그 이벤트를 생기는 대로 흘린다 */
    post: operations["start_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/runs/{run_id}/approval": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 멈춘 실행에 결정 하나를 내고 재개된 실행의 이벤트를 생기는 대로 흘린다 */
    post: operations["decide_approval"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/runs/{run_id}/continuation": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 끝난 실행을 이어 가는 새 실행을 일으켜 그 이벤트를 생기는 대로 흘린다 */
    post: operations["continue_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/runs/{run_id}/stop": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 도는 실행을 멈춘다. 결말은 열린 스트림으로 온다 */
    post: operations["stop_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/runs/{run_id}/subscription": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 실행에 다시 붙어 놓친 이벤트부터 결말까지 흘린다 */
    get: operations["subscribe_run"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/traces": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 지나간 실행의 요약을 최근 것부터 한 쪽씩 */
    get: operations["list_traces"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/traces/{run_id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 한 실행의 이벤트 전부를 쓴 순서 그대로 */
    get: operations["read_trace"];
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
     * AccountList
     * @description 계정 목록. 시스템 관리자가 먼저이고 나머지는 이름순이다.
     */
    AccountList: {
      /** Accounts */
      accounts: components["schemas"]["AccountSummary"][];
    };
    /**
     * AccountSummary
     * @description 계정 목록의 줄. 이름과 단계와 상태와 잠겨 풀리는 시각과 만든 시각.
     */
    AccountSummary: {
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Locked Until */
      locked_until: string | null;
      /** Name */
      name: string;
      /**
       * State
       * @enum {string}
       */
      state: "active" | "disabled" | "password_unset";
      /**
       * Tier
       * @enum {string}
       */
      tier: "system_admin" | "admin";
    };
    /** @enum {string} */
    AppliedRule: "deny" | "require_login" | "requires_approval" | "ask" | "allow" | "default";
    /**
     * ApprovalDenied
     * @description 사람이 거부했다. 사유는 거부에만 있다. 거부는 실행을 끝내지 않는다.
     */
    ApprovalDenied: {
      /** Approver */
      approver: string;
      /** Deciding Account */
      deciding_account: string | null;
      /** Reason */
      reason: string;
      /** Run Id */
      run_id: string;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "approval_denied";
    };
    /**
     * ApprovalGranted
     * @description 사람이 일시정지한 도구 호출을 허가했다. 승인자는 필수다(ADR 0009).
     */
    ApprovalGranted: {
      /** Approver */
      approver: string;
      /** Deciding Account */
      deciding_account: string | null;
      /** Run Id */
      run_id: string;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "approval_granted";
    };
    /**
     * Approve
     * @description 허가. 멈춘 도구 호출이 실제로 실행된다. 사유를 담을 자리가 없다.
     */
    Approve: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      decision: "approve";
      /**
       * Pause Index
       * @description 이 결정이 답하는 run_paused 이벤트가 트레이스 상세 events 에서 서는 0부터 센 인덱스. 최종 사용자 스트림에서는 일시정지 항목의 id 다. 지금의 일시정지가 아니면 409 다
       */
      pause_index: number;
    };
    AttemptFailureCause: components["schemas"]["FailureCause"] | ("not_started" | "cut_off");
    /** @enum {string} */
    Audience: "agent" | "user";
    /**
     * Backup
     * @description 백업 볼륨의 행 하나. 성공한 백업이거나 만드는 중인 것이거나 실패의 기록이다.
     */
    Backup: {
      /** Finished At */
      finished_at: string | null;
      /** Name */
      name: string;
      /** Reason */
      reason: string | null;
      /** Size Bytes */
      size_bytes: number | null;
      /**
       * Started At
       * Format: date-time
       */
      started_at: string;
      /**
       * Status
       * @enum {string}
       */
      status: "succeeded" | "failed" | "running";
      trigger: components["schemas"]["BackupTrigger"] | null;
    };
    /**
     * BackupPage
     * @description 백업 목록의 한 쪽. 최근 것이 먼저다. next_cursor가 null이면 더 없다.
     */
    BackupPage: {
      /** Backups */
      backups: components["schemas"]["Backup"][];
      /** Next Cursor */
      next_cursor: string | null;
      summary: components["schemas"]["BackupSummary"];
    };
    /**
     * BackupSchedule
     * @description 백업 예약 하나와 다음 실행, 가장 최근 백업, 제때 돌지 않은 때.
     */
    BackupSchedule: {
      /** Cron */
      cron: string;
      /** Enabled */
      enabled: boolean;
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Keep */
      keep: number;
      last: components["schemas"]["BackupScheduleLast"] | null;
      /** Missed At */
      missed_at: string | null;
      /** Next Run */
      next_run: string | null;
      /** Timezone */
      timezone: string;
    };
    /**
     * BackupScheduleEnabled
     * @description 예약을 켜거나 끄는 본문. 엄격한 불린 하나다.
     */
    BackupScheduleEnabled: {
      /** Enabled */
      enabled: boolean;
    };
    /**
     * BackupScheduleFields
     * @description 예약의 표현식과 시간대와 남길 개수. 만들기와 고치기의 본문이다.
     */
    BackupScheduleFields: {
      /** Cron */
      cron: string;
      /** Keep */
      keep: number;
      /** Timezone */
      timezone: string;
    };
    /**
     * BackupScheduleLast
     * @description 그 예약의 가장 최근 백업이나 실패의 기록 하나.
     */
    BackupScheduleLast: {
      /** Finished At */
      finished_at: string | null;
      /** Reason */
      reason: string | null;
      /**
       * Started At
       * Format: date-time
       */
      started_at: string;
      /**
       * Status
       * @enum {string}
       */
      status: "succeeded" | "failed" | "running";
    };
    /**
     * BackupSchedulePreview
     * @description 다음 실행을 미리 볼 표현식과 시간대.
     */
    BackupSchedulePreview: {
      /** Cron */
      cron: string;
      /** Timezone */
      timezone: string;
    };
    /**
     * BackupSchedules
     * @description 백업 예약 전부. 만든 차례다.
     */
    BackupSchedules: {
      /** Schedules */
      schedules: components["schemas"]["BackupSchedule"][];
    };
    /**
     * BackupStarted
     * @description 띄운 '지금 백업'의 이름. 목록에는 잠시 뒤에 만드는 중이거나 끝난 행으로 나타난다.
     */
    BackupStarted: {
      /** Name */
      name: string;
    };
    /**
     * BackupStatus
     * @description '백업' 메뉴 옆에 붙일 경고 하나. 없으면 비었다.
     */
    BackupStatus: {
      warning: components["schemas"]["BackupWarning"] | null;
    };
    /**
     * BackupSummary
     * @description 볼륨 전체의 요약. 백업 수, 크기의 합, 백업 폴더가 든 디스크의 남은 자리다.
     */
    BackupSummary: {
      /** Count */
      count: number;
      /** Free Bytes */
      free_bytes: number;
      /** Total Bytes */
      total_bytes: number;
    };
    BackupTrigger:
      | components["schemas"]["CommandTrigger"]
      | components["schemas"]["NowTrigger"]
      | components["schemas"]["ScheduleTrigger"];
    /** @enum {string} */
    BackupWarning: "missed" | "latest_failed" | "none_enabled" | "no_schedules";
    /**
     * CallingItem
     * @description 모델이 도구를 요청했다. 모델이 요청한 도구의 이름을 요청한 차례대로 든다.
     */
    CallingItem: {
      /** Interim Text */
      interim_text: string | null;
      /** Tools */
      tools: string[];
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "calling";
    };
    /**
     * ChangePasswordRequest
     * @description 내 비밀번호 바꾸기 요청. 지금 비밀번호와 새 비밀번호를 받는다.
     */
    ChangePasswordRequest: {
      /** Current Password */
      current_password: string;
      /** New Password */
      new_password: string;
    };
    /**
     * CheckableKind
     * @description 접속 확인이 있는 플러그인의 종류. 값은 둘이다.
     * @enum {string}
     */
    CheckableKind: "mcp" | "model";
    /**
     * CommandTrigger
     * @description 서버 명령이 만들었다.
     */
    CommandTrigger: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: "command";
    };
    ConnectionCheck:
      | components["schemas"]["ConnectionReached"]
      | components["schemas"]["ConnectionUnreached"]
      | components["schemas"]["ConnectionDisabled"]
      | components["schemas"]["ConnectionNotApplicable"];
    /**
     * ConnectionDisabled
     * @description 꺼 둔 플러그인이라 접속 확인을 하지 않았다.
     */
    ConnectionDisabled: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      status: "disabled";
    };
    /**
     * ConnectionNotApplicable
     * @description 이 오퍼레이션이 확인하는 플러그인이 아니라 접속 확인을 하지 않았다.
     */
    ConnectionNotApplicable: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      status: "not_applicable";
    };
    /**
     * ConnectionReached
     * @description 접속 확인이 붙었다.
     */
    ConnectionReached: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      status: "reached";
    };
    /**
     * ConnectionUnreached
     * @description 접속 확인이 붙어 보았지만 붙지 못했다. 까닭의 글을 든다.
     */
    ConnectionUnreached: {
      /** Reason */
      reason: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      status: "unreached";
    };
    /**
     * Conversation
     * @description 이어 가기로 이어진 실행들의 한 줄. 갈라진 끝 하나를 대표한다.
     */
    Conversation: {
      /** Agent */
      agent: string;
      /** Complete */
      complete: boolean;
      /** First Request */
      first_request: string;
      /**
       * Last At
       * Format: date-time
       */
      last_at: string;
      /** Last Run */
      last_run: string;
      /**
       * Last Started At
       * Format: date-time
       */
      last_started_at: string;
      /** Principal */
      principal: string;
      /** Requesting Account */
      requesting_account: string | null;
      /** Run Count */
      run_count: number;
      status: components["schemas"]["RunStatus"];
    };
    /**
     * ConversationPage
     * @description 대화 목록의 한 쪽. 끝 실행이 최근인 대화가 먼저다. next_cursor 가 null 이면 더 없다.
     */
    ConversationPage: {
      /** Conversations */
      conversations: components["schemas"]["ConversationRow"][];
      /** Next Cursor */
      next_cursor: string | null;
    };
    ConversationRow:
      components["schemas"]["Conversation"] | components["schemas"]["UnreadableTrace"];
    /**
     * ConversationSummarized
     * @description 런타임이 앞 요약과 오래된 교환을 새 대화 요약으로 접었다. 에이전트가 내면 실행이 실패한다.
     */
    ConversationSummarized: {
      /** Input Tokens */
      input_tokens: number;
      /** Last Covered Run */
      last_covered_run: string;
      /** Model */
      model: string;
      /** Output Tokens */
      output_tokens: number;
      /** Run Id */
      run_id: string;
      /** Summary */
      summary: string;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "conversation_summarized";
    };
    /**
     * CreateAccountRequest
     * @description 계정 만들기 요청. 새 계정의 이름을 받는다.
     */
    CreateAccountRequest: {
      /** Name */
      name: string;
    };
    /**
     * CreatedAccount
     * @description 만든 계정의 이름과 그 계정의 첫 비밀번호 링크.
     */
    CreatedAccount: {
      /**
       * Link Expires At
       * Format: date-time
       */
      link_expires_at: string;
      /** Link Token */
      link_token: string;
      /** Name */
      name: string;
    };
    /**
     * DecidedItem
     * @description 결정이 기록됐다. 허가인지 거부인지와 거부의 사유를 든다.
     */
    DecidedItem: {
      /**
       * Decision
       * @enum {string}
       */
      decision: "approve" | "deny";
      /** Reason */
      reason: string | null;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "decided";
    };
    Decision: components["schemas"]["Approve"] | components["schemas"]["Deny"];
    /**
     * Deny
     * @description 거부. 도구를 부르지 않고 사유를 모델에 되돌린다. 사유는 비어 있을 수 없다.
     */
    Deny: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      decision: "deny";
      /**
       * Pause Index
       * @description 이 결정이 답하는 run_paused 이벤트가 트레이스 상세 events 에서 서는 0부터 센 인덱스. 최종 사용자 스트림에서는 일시정지 항목의 id 다. 지금의 일시정지가 아니면 409 다
       */
      pause_index: number;
      /** Reason */
      reason: string;
    };
    EndUserItem:
      | components["schemas"]["StartedItem"]
      | components["schemas"]["CallingItem"]
      | components["schemas"]["WrittenItem"]
      | components["schemas"]["ProgressItem"]
      | components["schemas"]["PausedItem"]
      | components["schemas"]["DecidedItem"]
      | components["schemas"]["FinishedItem"]
      | components["schemas"]["FailedItem"]
      | components["schemas"]["UnfinishedItem"];
    EndUserMessage: components["schemas"]["EndUserItem"] | components["schemas"]["Writing"];
    /**
     * EndUserStop
     * @description 사람이 멈춘 실행이다. 끊은 도구와 처리됐을 수 있는 도구의 이름을 든다.
     */
    EndUserStop: {
      /** Cut Tools */
      cut_tools: string[];
      /** Maybe Done Tools */
      maybe_done_tools: string[];
    };
    /**
     * ErrorCode
     * @description 에러 봉투의 어휘. 상태 코드와 1:1 이다.
     * @enum {string}
     */
    ErrorCode:
      | "unauthorized"
      | "forbidden"
      | "invalid_request"
      | "not_found"
      | "conflict"
      | "too_many_requests"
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
     * Evaluation
     * @description 평가 하나.
     */
    Evaluation: {
      accuracy: components["schemas"]["EvaluationAccuracy"] | null;
      /** Agent */
      agent: string;
      /** Ahead */
      ahead: number | null;
      conditions: components["schemas"]["EvaluationConditions"];
      /** Criterion Count */
      criterion_count: number;
      /** Denied Tools */
      denied_tools: components["schemas"]["EvaluationDeniedTool"][];
      /** Failed Count */
      failed_count: number;
      /** Finished Count */
      finished_count: number;
      /** Has Approved Tools */
      has_approved_tools: boolean;
      /**
       * Id
       * Format: uuid
       */
      id: string;
      interruption: components["schemas"]["Interruption"] | null;
      judge_changed: components["schemas"]["EvaluationChangedCount"] | null;
      /** Judge Model */
      judge_model: string | null;
      /** Last Run By */
      last_run_by: string;
      /** Model */
      model: string;
      numbers: components["schemas"]["EvaluationNumbers"];
      /** Pass Number */
      pass_number: number;
      /** Remaining Seconds */
      remaining_seconds: number | null;
      /** Retry Runs */
      retry_runs: number;
      /** Retry Verdicts */
      retry_verdicts: number;
      /** Rounds */
      rounds: number;
      /**
       * Set Id
       * Format: uuid
       */
      set_id: string;
      /** Set Name */
      set_name: string;
      settings_changed: components["schemas"]["EvaluationChangedCount"] | null;
      /** Slot Count */
      slot_count: number;
      /**
       * Started At
       * Format: date-time
       */
      started_at: string;
      /** Started By */
      started_by: string;
      state: components["schemas"]["EvaluationState"];
      /** Unread Pieces */
      unread_pieces: boolean;
      /** Version */
      version: number;
      /** Worker Running */
      worker_running: boolean;
    };
    /**
     * EvaluationAccuracy
     * @description 평가의 정답률.
     */
    EvaluationAccuracy: {
      /** Correct */
      correct: number;
      /** Counted */
      counted: number;
      /** Unjudged */
      unjudged: number;
    };
    /**
     * EvaluationAgent
     * @description 평가를 시작하며 고를 것. `servers`는 그 에이전트가 쓰는 연결의 이름들이다.
     */
    EvaluationAgent: {
      /** Servers */
      servers: string[];
      /** Tools */
      tools: components["schemas"]["EvaluationAgentTool"][];
    };
    /**
     * EvaluationAgentTool
     * @description 승인을 묻거나 막히는 도구 하나. `blocked`면 승인해도 부르지 않는다.
     */
    EvaluationAgentTool: {
      /** Blocked */
      blocked: boolean;
      /** Server */
      server: string;
      /** Tool */
      tool: string;
      /** Written In */
      written_in: components["schemas"]["WrittenIn"][];
    };
    /**
     * EvaluationAnswer
     * @description 판정할 답 하나.
     */
    EvaluationAnswer: {
      /** Criterion */
      criterion: string;
      /** Duration Ms */
      duration_ms: number | null;
      /** Expected Documents */
      expected_documents: string[];
      human_verdict: components["schemas"]["EvaluationHumanVerdict"] | null;
      /** Item Id */
      item_id: string;
      /** Model */
      model: string;
      record: components["schemas"]["EvaluationAnswerRecord"] | null;
      /** Request */
      request: string;
      /** Round */
      round: number;
      /** Run Id */
      run_id: string;
      /** Type */
      type: string | null;
      /** Unjudged Reason */
      unjudged_reason: string | null;
      verdict: components["schemas"]["EvaluationVerdict"] | null;
    };
    /**
     * EvaluationAnswerCounts
     * @description 거르기마다의 답의 수.
     */
    EvaluationAnswerCounts: {
      /** All */
      all: number;
      /** Incorrect */
      incorrect: number;
      /** Unjudged */
      unjudged: number;
      /** Unseen */
      unseen: number;
    };
    /**
     * EvaluationAnswerList
     * @description 판정할 답의 한 쪽. 회차, 항목 차례다.
     */
    EvaluationAnswerList: {
      /** Answers */
      answers: components["schemas"]["EvaluationAnswerRow"][];
      counts: components["schemas"]["EvaluationAnswerCounts"];
      /** Next Cursor */
      next_cursor: string | null;
    };
    /**
     * EvaluationAnswerPiece
     * @description 검색한 조각 하나.
     */
    EvaluationAnswerPiece: {
      /** Document */
      document: string;
      /** Search */
      search: number;
      /** Text */
      text: string;
      /** Title */
      title: string;
      /** Updated At */
      updated_at: string;
    };
    /**
     * EvaluationAnswerRecord
     * @description 실행 기록에서 읽은 답과 검색한 조각과 다른 도구의 결과.
     */
    EvaluationAnswerRecord: {
      /** Answer */
      answer: string;
      /** Other Results */
      other_results: components["schemas"]["EvaluationOtherResult"][];
      /** Pieces */
      pieces: components["schemas"]["EvaluationAnswerPiece"][];
    };
    /**
     * EvaluationAnswerRow
     * @description 판정할 답의 줄.
     */
    EvaluationAnswerRow: {
      human_verdict: components["schemas"]["EvaluationHumanVerdict"] | null;
      /** Item Id */
      item_id: string;
      /** Request */
      request: string;
      /** Round */
      round: number;
      /** Run Id */
      run_id: string;
      verdict: components["schemas"]["EvaluationVerdict"] | null;
    };
    /**
     * EvaluationApprovedTool
     * @description 미리 승인하는 도구 하나.
     */
    EvaluationApprovedTool: {
      /** Server */
      server: string;
      /** Tool */
      tool: string;
    };
    /**
     * EvaluationAttemptRow
     * @description 자리의 시도 하나. 실행을 시작하지 못했으면 `run_id`가 없다.
     */
    EvaluationAttemptRow: {
      /** Attempt */
      attempt: number;
      failure_cause: components["schemas"]["AttemptFailureCause"] | null;
      /** Failure Text */
      failure_text: string | null;
      /** Round */
      round: number;
      /** Run Id */
      run_id: string | null;
    };
    /** @enum {string} */
    EvaluationChange: "worse" | "better" | "same" | "incomparable";
    /**
     * EvaluationChangeCounts
     * @description 바뀜마다의 항목 수.
     */
    EvaluationChangeCounts: {
      /** All */
      all: number;
      /** Better */
      better: number;
      /** Incomparable */
      incomparable: number;
      /** Same */
      same: number;
      /** Worse */
      worse: number;
    };
    /**
     * EvaluationChangedCount
     * @description 시작할 때와 지문이 다른 것의 수(`changed`)와 지문이 있는 것의 수(`total`).
     */
    EvaluationChangedCount: {
      /** Changed */
      changed: number;
      /** Total */
      total: number;
    };
    /**
     * EvaluationComparedAccuracy
     * @description 정답률 둘과 그 차이.
     */
    EvaluationComparedAccuracy: {
      base: components["schemas"]["EvaluationComparedAccuracySide"] | null;
      /** Difference */
      difference: number | null;
      other: components["schemas"]["EvaluationComparedAccuracySide"] | null;
    };
    /**
     * EvaluationComparedAccuracySide
     * @description 평가 하나의 정답률. `unjudged`는 판정이 없는 자리의 수다.
     */
    EvaluationComparedAccuracySide: {
      /** Denominator */
      denominator: number;
      /** Judged By Human */
      judged_by_human: number;
      /** Judged By Model */
      judged_by_model: number;
      /** No Answer */
      no_answer: number;
      /** Not Judged */
      not_judged: number;
      /** Numerator */
      numerator: number;
      /** Tool Failure Judged */
      tool_failure_judged: number;
      /** Unjudged */
      unjudged: number;
    };
    /**
     * EvaluationComparedCount
     * @description 수 둘. `difference`는 견줄 평가에서 기준을 뺀 값이다.
     */
    EvaluationComparedCount: {
      /** Base */
      base: number;
      /** Difference */
      difference: number;
      /** Other */
      other: number;
    };
    /**
     * EvaluationComparedItem
     * @description 항목 하나. 그 판에 없는 쪽은 비었다. 바뀜은 좋은 회차의 비율로 가른다.
     */
    EvaluationComparedItem: {
      base: components["schemas"]["EvaluationRoundsOutcome"] | null;
      change: components["schemas"]["EvaluationChange"];
      /** Item Id */
      item_id: string;
      other: components["schemas"]["EvaluationRoundsOutcome"] | null;
      /** Request */
      request: string;
      /** Type */
      type: string | null;
    };
    /**
     * EvaluationComparedNumbers
     * @description 평가 둘의 숫자와 차이.
     */
    EvaluationComparedNumbers: {
      accuracy: components["schemas"]["EvaluationComparedAccuracy"];
      duration_ms: components["schemas"]["EvaluationComparedCount"];
      failed: components["schemas"]["EvaluationComparedCount"];
      search_hit: components["schemas"]["EvaluationComparedRatio"];
      source_hit: components["schemas"]["EvaluationComparedRatio"];
      tokens: components["schemas"]["EvaluationComparedCount"];
      ungrounded: components["schemas"]["EvaluationComparedRatio"];
    };
    /**
     * EvaluationComparedRatio
     * @description 비율 둘과 그 차이.
     */
    EvaluationComparedRatio: {
      base: components["schemas"]["EvaluationRatio"] | null;
      /** Difference */
      difference: number | null;
      other: components["schemas"]["EvaluationRatio"] | null;
    };
    /**
     * EvaluationComparedType
     * @description 유형 하나의 기대대로 답한 비율 둘. 그 유형의 항목이 없는 판이면 비었다.
     */
    EvaluationComparedType: {
      base: components["schemas"]["EvaluationRatio"] | null;
      other: components["schemas"]["EvaluationRatio"] | null;
      /** Type */
      type: string | null;
    };
    /**
     * EvaluationComparison
     * @description 같은 평가 세트로 돌린 평가 둘. `items`는 나빠짐, 나아짐, 같음, 견줄 수 없음의 차례다.
     */
    EvaluationComparison: {
      base: components["schemas"]["EvaluationSummaryRow"];
      counts: components["schemas"]["EvaluationChangeCounts"];
      /** Items */
      items: components["schemas"]["EvaluationComparedItem"][];
      notices: components["schemas"]["EvaluationComparisonNotices"];
      numbers: components["schemas"]["EvaluationComparedNumbers"];
      other: components["schemas"]["EvaluationSummaryRow"];
      /** Types */
      types: components["schemas"]["EvaluationComparedType"][];
    };
    /**
     * EvaluationComparisonNotices
     * @description 차이를 모델 탓으로 읽지 않게 알리는 것.
     */
    EvaluationComparisonNotices: {
      /** Human Verdicts Differ */
      human_verdicts_differ: boolean;
      /** Judge Differs */
      judge_differs: boolean;
      /** Settings Changed */
      settings_changed: boolean;
      /** Tool Failures */
      tool_failures: boolean;
      /** Version Differs */
      version_differs: boolean;
    };
    /**
     * EvaluationConditions
     * @description 시작할 때 적은 조건.
     */
    EvaluationConditions: {
      /** Agent Os Version */
      agent_os_version: string | null;
      /** Agent Version */
      agent_version: string | null;
      /** Approved Tools */
      approved_tools: components["schemas"]["EvaluationApprovedTool"][];
      /** Judge Instructions */
      judge_instructions: string | null;
      /** Judge Model Id */
      judge_model_id: string | null;
      model_card: components["schemas"]["EvaluationModelCard"];
      /** Model Id */
      model_id: string | null;
      /** Model Version */
      model_version: string | null;
    };
    /**
     * EvaluationConsistency
     * @description 검사마다 회차 사이에 결과가 같았던 항목의 비율.
     */
    EvaluationConsistency: {
      phrase_check: components["schemas"]["EvaluationRatio"];
      search_hit: components["schemas"]["EvaluationRatio"];
      source_hit: components["schemas"]["EvaluationRatio"];
      tool_check: components["schemas"]["EvaluationRatio"];
      verdict: components["schemas"]["EvaluationRatio"];
    };
    /**
     * EvaluationDefaultInstructions
     * @description 제품에 든 기본 판정 지시문 둘.
     */
    EvaluationDefaultInstructions: {
      /** With Reading */
      with_reading: string;
      /** Without Reading */
      without_reading: string;
    };
    /**
     * EvaluationDeniedTool
     * @description 승인을 거부한 도구와 횟수.
     */
    EvaluationDeniedTool: {
      /** Count */
      count: number;
      /** Tool */
      tool: string;
    };
    /**
     * EvaluationHumanVerdict
     * @description 사람의 판정 하나.
     */
    EvaluationHumanVerdict: {
      /** Account */
      account: string;
      /** Correct */
      correct: boolean;
      /**
       * Decided At
       * Format: date-time
       */
      decided_at: string;
      /** Reason */
      reason: string;
      /** Ungrounded */
      ungrounded: boolean | null;
    };
    /**
     * EvaluationItem
     * @description 평가 항목 하나. 에이전트에게 보낼 요청과 그 실행에 거는 검사다.
     */
    EvaluationItem: {
      /** Criterion */
      criterion?: string | null;
      /**
       * Evidence
       * @default []
       */
      evidence: components["schemas"]["ExpectedEvidence"][];
      /** Id */
      id: string;
      /**
       * @default {
       *       "forbidden": [],
       *       "required": []
       *     }
       */
      phrases: components["schemas"]["ExpectedPhrases"];
      /** Request */
      request: string;
      /**
       * @default {
       *       "forbidden": [],
       *       "required": []
       *     }
       */
      tools: components["schemas"]["ExpectedTools"];
      /** Type */
      type?: string | null;
    };
    /**
     * EvaluationItemCounts
     * @description 거르는 값마다의 항목 수.
     */
    EvaluationItemCounts: {
      /** All */
      all: number;
      /** Failed */
      failed: number;
      /** Finished */
      finished: number;
      /** Incorrect */
      incorrect: number;
      /** Remaining */
      remaining: number;
      /** Unexpected */
      unexpected: number;
      /** Varied */
      varied: number;
    };
    /**
     * EvaluationItemList
     * @description 평가의 항목 목록.
     */
    EvaluationItemList: {
      counts: components["schemas"]["EvaluationItemCounts"];
      /** Items */
      items: components["schemas"]["EvaluationItemRow"][];
    };
    /**
     * EvaluationItemRound
     * @description 항목의 한 회차. 마지막으로 끝난 시도의 값이고, 끝난 시도가 없으면 `attempt`가 비었다.
     */
    EvaluationItemRound: {
      /** Answered */
      answered: boolean | null;
      /** Attempt */
      attempt: number | null;
      /** Duration Ms */
      duration_ms: number | null;
      evidence: components["schemas"]["EvidenceResult"] | null;
      human_verdict: components["schemas"]["EvaluationHumanVerdict"] | null;
      phrases: components["schemas"]["PhraseCheckResult"] | null;
      /** Round */
      round: number;
      /** Search Count */
      search_count: number | null;
      source: components["schemas"]["SourceOutcome"] | null;
      /** Tool Failure */
      tool_failure: boolean | null;
      tools: components["schemas"]["ToolCheckResult"] | null;
      /** Unjudged Reason */
      unjudged_reason: string | null;
      /** Unlisted Source */
      unlisted_source: boolean | null;
      verdict: components["schemas"]["EvaluationVerdict"] | null;
    };
    /**
     * EvaluationItemRow
     * @description 항목의 줄. 검사 결과와 걸린 시간은 회차마다 있다.
     */
    EvaluationItemRow: {
      /** Attempts */
      attempts: components["schemas"]["EvaluationAttemptRow"][];
      /** Evidence Count */
      evidence_count: number;
      /** Item Id */
      item_id: string;
      /** Request */
      request: string;
      /** Rounds */
      rounds: components["schemas"]["EvaluationItemRound"][];
      /** Type */
      type: string | null;
    };
    /**
     * EvaluationList
     * @description 도는 것과 기다리는 것 전부와 나머지의 한 쪽.
     */
    EvaluationList: {
      /** Active */
      active: components["schemas"]["EvaluationSummaryRow"][];
      /** Evaluations */
      evaluations: components["schemas"]["EvaluationSummaryRow"][];
      /** Next Cursor */
      next_cursor: string | null;
      /** Total */
      total: number;
      /** Worker Running */
      worker_running: boolean;
    };
    /**
     * EvaluationModelCard
     * @description 운영자가 모델카드를 보고 적는 값. 모두 비울 수 있다.
     */
    EvaluationModelCard: {
      /** Gpu */
      gpu?: string | null;
      /** License */
      license?: string | null;
      /** Quantization */
      quantization?: string | null;
    };
    /**
     * EvaluationNumbers
     * @description 평가의 요약 숫자. 비율과 분포는 한 번도 돌지 않은 자리가 있으면 비었다.
     */
    EvaluationNumbers: {
      accuracy: components["schemas"]["EvaluationRatio"] | null;
      consistency: components["schemas"]["EvaluationConsistency"] | null;
      /** Duration Ms */
      duration_ms: number;
      /** First Failed Count */
      first_failed_count: number;
      human_agreement: components["schemas"]["EvaluationRatio"] | null;
      /** Input Tokens */
      input_tokens: number;
      /** Judge Input Tokens */
      judge_input_tokens: number;
      /** Judge Output Tokens */
      judge_output_tokens: number;
      /** Model Call Count */
      model_call_count: number;
      /** Output Tokens */
      output_tokens: number;
      phrase_check: components["schemas"]["EvaluationRatio"] | null;
      /** Rerun Count */
      rerun_count: number;
      /** Search Counts */
      search_counts: components["schemas"]["EvaluationSearchCount"][] | null;
      search_hit: components["schemas"]["EvaluationSearchHits"] | null;
      source_hit: components["schemas"]["EvaluationRatio"] | null;
      /** Tool Call Count */
      tool_call_count: number;
      tool_check: components["schemas"]["EvaluationRatio"] | null;
      /** Tool Failures */
      tool_failures: number;
      /** Types */
      types: components["schemas"]["EvaluationTypeRatio"][] | null;
      ungrounded: components["schemas"]["EvaluationRatio"] | null;
      unlisted_source: components["schemas"]["EvaluationRatio"] | null;
      /** Unlisted Source Counted */
      unlisted_source_counted: boolean;
      verdicts: components["schemas"]["EvaluationVerdictCounts"] | null;
    };
    /**
     * EvaluationOtherResult
     * @description 검색 도구가 아닌 도구의 결과 하나.
     */
    EvaluationOtherResult: {
      /** Content */
      content: string;
      /** Tool */
      tool: string;
    };
    /**
     * EvaluationRatio
     * @description 분자와 분모로 주는 비율.
     */
    EvaluationRatio: {
      /** Denominator */
      denominator: number;
      /** Numerator */
      numerator: number;
    };
    /**
     * EvaluationReport
     * @description 내려받을 평가 보고서 파일.
     */
    EvaluationReport: {
      /** File Name */
      file_name: string;
      /** Media Type */
      media_type: string;
      /** Text */
      text: string;
    };
    /**
     * EvaluationRoundsOutcome
     * @description 항목 하나의 회차들.
     */
    EvaluationRoundsOutcome: {
      /** Failed */
      failed: number;
      /** Good */
      good: number;
      /** Measured */
      measured: number;
    };
    /**
     * EvaluationRun
     * @description 평가의 실행 하나. 실행 기록이 없으면 `events`가 비었다.
     */
    EvaluationRun: {
      /** Answered */
      answered: boolean | null;
      /** Attempt */
      attempt: number;
      /** Attempts */
      attempts: components["schemas"]["EvaluationAttemptRow"][];
      /** Duration Ms */
      duration_ms: number | null;
      /** Events */
      events: components["schemas"]["TraceEvent"][] | null;
      evidence: components["schemas"]["EvidenceResult"] | null;
      failure_cause: components["schemas"]["AttemptFailureCause"] | null;
      /** Failure Text */
      failure_text: string | null;
      human_verdict: components["schemas"]["EvaluationHumanVerdict"] | null;
      /** Input Tokens */
      input_tokens: number | null;
      item: components["schemas"]["EvaluationItem"];
      /** Item Id */
      item_id: string;
      /** Model Call Count */
      model_call_count: number | null;
      /** Output Tokens */
      output_tokens: number | null;
      phrases: components["schemas"]["PhraseCheckResult"] | null;
      /** Round */
      round: number;
      /** Run Id */
      run_id: string;
      /** Search Count */
      search_count: number | null;
      source: components["schemas"]["SourceOutcome"] | null;
      /** Tool Call Count */
      tool_call_count: number | null;
      /** Tool Failure */
      tool_failure: boolean | null;
      tools: components["schemas"]["ToolCheckResult"] | null;
      /** Unjudged Reason */
      unjudged_reason: string | null;
      /** Unlisted Source */
      unlisted_source: boolean | null;
      verdict: components["schemas"]["EvaluationVerdict"] | null;
    };
    /**
     * EvaluationSearchCount
     * @description 검색을 `searches`번 한 실행의 수. `or_more`면 그 이상을 모두 센다.
     */
    EvaluationSearchCount: {
      /** Or More */
      or_more: boolean;
      /** Runs */
      runs: number;
      /** Searches */
      searches: number;
    };
    /**
     * EvaluationSearchHits
     * @description 검색 적중. 첫 검색에서 찾은 수와 다시 검색해 찾은 수다.
     */
    EvaluationSearchHits: {
      /** Denominator */
      denominator: number;
      /** First */
      first: number;
      /** Later */
      later: number;
    };
    /**
     * EvaluationSetFile
     * @description 검사할 평가 세트 파일의 글과 바탕으로 삼을 세트.
     */
    EvaluationSetFile: {
      /** Set Id */
      set_id?: string | null;
      /** Text */
      text: string;
    };
    /**
     * EvaluationSetFileCheck
     * @description 파일에서 읽어 낸 것. 저장하지 않았다.
     */
    EvaluationSetFileCheck: {
      /** Criterion Count */
      criterion_count: number;
      /** Item Count */
      item_count: number;
      /** Items */
      items: components["schemas"]["EvaluationItem"][];
      /** Problem Count */
      problem_count: number;
      /** Problems */
      problems: components["schemas"]["SetFileProblemRow"][];
      settings: components["schemas"]["EvaluationSetSettings"];
      settings_from: components["schemas"]["SettingsSource"];
    };
    /**
     * EvaluationSetList
     * @description 평가 세트 전부. 새로 만든 것부터.
     */
    EvaluationSetList: {
      /** Evaluation Sets */
      evaluation_sets: components["schemas"]["EvaluationSetRow"][];
    };
    /**
     * EvaluationSetRow
     * @description 평가 세트의 줄.
     */
    EvaluationSetRow: {
      /** Criterion Count */
      criterion_count: number;
      /** Evaluation Count */
      evaluation_count: number;
      /** Has Reading */
      has_reading: boolean;
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Item Count */
      item_count: number;
      /** Name */
      name: string;
      /**
       * Saved At
       * Format: date-time
       */
      saved_at: string;
      /** Saved By */
      saved_by: string;
      /** Version */
      version: number;
    };
    /**
     * EvaluationSetSave
     * @description 바탕으로 삼은 판 번호와 이름, 저장할 이름과 설정과 항목 전체.
     */
    EvaluationSetSave: {
      /** Base Name */
      base_name: string;
      /** Base Version */
      base_version: number;
      /** Items */
      items: components["schemas"]["EvaluationItem"][];
      /** Name */
      name: string;
      settings: components["schemas"]["EvaluationSetSettings"];
    };
    /**
     * EvaluationSetSettings
     * @description 평가 세트 설정.
     */
    EvaluationSetSettings: {
      /**
       * Judging Instructions
       * @default
       */
      judging_instructions: string;
      /**
       * @default {
       *       "document": "",
       *       "source_line": "",
       *       "text": "",
       *       "title": "",
       *       "tool": "",
       *       "updated_at": ""
       *     }
       */
      reading: components["schemas"]["ReadingRule"];
    };
    /**
     * EvaluationSetVersion
     * @description 평가 세트의 판 하나.
     */
    EvaluationSetVersion: {
      /** Criterion Count */
      criterion_count: number;
      default_instructions: components["schemas"]["EvaluationDefaultInstructions"];
      /** Evaluation Count */
      evaluation_count: number;
      /** Has Reading */
      has_reading: boolean;
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Item Count */
      item_count: number;
      /** Items */
      items: components["schemas"]["EvaluationItem"][];
      /** Latest Version */
      latest_version: number;
      /** Name */
      name: string;
      /**
       * Saved At
       * Format: date-time
       */
      saved_at: string;
      /** Saved By */
      saved_by: string;
      settings: components["schemas"]["EvaluationSetSettings"];
      /** Version */
      version: number;
      /** Versions */
      versions: components["schemas"]["EvaluationSetVersionRow"][];
    };
    /**
     * EvaluationSetVersionRow
     * @description 판 하나의 요약.
     */
    EvaluationSetVersionRow: {
      /** Criterion Count */
      criterion_count: number;
      /** Item Count */
      item_count: number;
      /**
       * Saved At
       * Format: date-time
       */
      saved_at: string;
      /** Saved By */
      saved_by: string;
      /** Version */
      version: number;
    };
    /**
     * EvaluationStart
     * @description 시작할 평가. 매니페스트가 모델을 정한 에이전트에는 `model`을 적지 않는다.
     */
    EvaluationStart: {
      /** Agent */
      agent: string;
      /**
       * Approved Tools
       * @default []
       */
      approved_tools: components["schemas"]["EvaluationApprovedTool"][];
      /** Judge Model */
      judge_model?: string | null;
      /** Model */
      model?: string | null;
      /** @default {} */
      model_card: components["schemas"]["EvaluationModelCard"];
      /**
       * Rounds
       * @default 1
       */
      rounds: number;
      /**
       * Set Id
       * Format: uuid
       */
      set_id: string;
      /** Version */
      version: number;
    };
    /** @enum {string} */
    EvaluationState: "queued" | "running" | "stopping" | "finished" | "interrupted";
    /**
     * EvaluationSummaryRow
     * @description 평가의 줄.
     */
    EvaluationSummaryRow: {
      accuracy: components["schemas"]["EvaluationAccuracy"] | null;
      /** Agent */
      agent: string;
      /** Ahead */
      ahead: number | null;
      /** Criterion Count */
      criterion_count: number;
      /** Failed Count */
      failed_count: number;
      /** Finished Count */
      finished_count: number;
      /** Has Approved Tools */
      has_approved_tools: boolean;
      /**
       * Id
       * Format: uuid
       */
      id: string;
      interruption: components["schemas"]["Interruption"] | null;
      /** Judge Model */
      judge_model: string | null;
      /** Model */
      model: string;
      /** Retry Runs */
      retry_runs: number;
      /** Retry Verdicts */
      retry_verdicts: number;
      /** Rounds */
      rounds: number;
      /**
       * Set Id
       * Format: uuid
       */
      set_id: string;
      /** Set Name */
      set_name: string;
      /** Slot Count */
      slot_count: number;
      /**
       * Started At
       * Format: date-time
       */
      started_at: string;
      /** Started By */
      started_by: string;
      state: components["schemas"]["EvaluationState"];
      /** Version */
      version: number;
    };
    /**
     * EvaluationTypeRatio
     * @description 유형 하나에서 기대대로 답한 비율. 유형이 없는 항목의 `type`은 비었다.
     */
    EvaluationTypeRatio: {
      /** Denominator */
      denominator: number;
      /** Numerator */
      numerator: number;
      /** Type */
      type: string | null;
    };
    /**
     * EvaluationVerdict
     * @description 판정 모델의 판정 하나.
     */
    EvaluationVerdict: {
      /** Correct */
      correct: boolean;
      /** Reason */
      reason: string;
      /** Ungrounded */
      ungrounded: boolean | null;
    };
    /**
     * EvaluationVerdictCounts
     * @description 정답률 옆에 적는 수.
     */
    EvaluationVerdictCounts: {
      /** Criterion Slots */
      criterion_slots: number;
      /** Judged By Human */
      judged_by_human: number;
      /** Judged By Model */
      judged_by_model: number;
      /** No Answer */
      no_answer: number;
      /** Not Judged */
      not_judged: number;
      /** Tool Failure Judged */
      tool_failure_judged: number;
    };
    /**
     * EvaluationVerdictSave
     * @description 적을 사람의 판정.
     */
    EvaluationVerdictSave: {
      /** Correct */
      correct: boolean;
      /**
       * Reason
       * @default
       */
      reason: string;
      /** Ungrounded */
      ungrounded?: boolean | null;
    };
    Event:
      | components["schemas"]["RunStarted"]
      | components["schemas"]["LlmCalled"]
      | components["schemas"]["ToolCalled"]
      | components["schemas"]["RunPaused"]
      | components["schemas"]["ApprovalGranted"]
      | components["schemas"]["ApprovalDenied"]
      | components["schemas"]["RunResumed"]
      | components["schemas"]["RunFinished"]
      | components["schemas"]["RunFailed"]
      | components["schemas"]["ConversationSummarized"];
    /**
     * EvidenceResult
     * @description 문서 근거 검사의 결과.
     */
    EvidenceResult: {
      /** Found */
      found: number;
      /** Search */
      search: number | null;
    };
    /**
     * ExpectedEvidence
     * @description 검색이 찾아야 하는 문서와 그 문서의 구절.
     */
    ExpectedEvidence: {
      /** Document */
      document: string;
      /** Passage */
      passage: string;
    };
    /**
     * ExpectedPhrases
     * @description 답에 들어 있어야 하는 말과 들어 있으면 안 되는 말.
     */
    ExpectedPhrases: {
      /**
       * Forbidden
       * @default []
       */
      forbidden: string[];
      /**
       * Required
       * @default []
       */
      required: string[];
    };
    /**
     * ExpectedTools
     * @description 꼭 불러야 하는 도구와 부르면 안 되는 도구. 이름은 트레이스에 남는 도구 이름이다.
     */
    ExpectedTools: {
      /**
       * Forbidden
       * @default []
       */
      forbidden: string[];
      /**
       * Required
       * @default []
       */
      required: string[];
    };
    /**
     * FailedItem
     * @description 실행이 실패로 끝났다. 고정 문구와 실행 식별자와 실패 원인(없으면 null)을 든다.
     */
    FailedItem: {
      cause: components["schemas"]["FailureCause"] | null;
      /** Message */
      message: string;
      /** Run Id */
      run_id: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "failed";
    };
    /** @enum {string} */
    FailureCause:
      | "conversation_summary"
      | "timeout"
      | "tool_connection"
      | "model_call"
      | "tool_failure"
      | "loop_limit"
      | "resume_mismatch"
      | "agent_code"
      | "login_required"
      | "other";
    /**
     * FinishedItem
     * @description 실행이 출력을 내고 끝났다.
     */
    FinishedItem: {
      /** Output */
      output: string;
      stopped: components["schemas"]["EndUserStop"] | null;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "finished";
    };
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
     * HttpServer
     * @description mcp 플러그인이 주소로 붙는 원격 서버의 정보.
     */
    HttpServer: {
      /**
       * Headers
       * @default {}
       */
      headers: {
        [key: string]: string;
      };
      /**
       * Secret Args
       * @default {}
       */
      secret_args: {
        [key: string]: string[];
      };
      /**
       * Transport
       * @constant
       */
      transport: "http";
      /** Url */
      url: string;
    };
    /** @enum {string} */
    Interruption: "stopped" | "restored" | "account_blocked";
    Json: unknown;
    /**
     * LimitEnvelope
     * @description 상한에 걸린 429 의 에러 응답. 봉투의 네 필드에 어느 상한인지를 더한다.
     */
    LimitEnvelope: {
      code: components["schemas"]["ErrorCode"];
      limit: components["schemas"]["LimitKind"];
      /** Message */
      message: string;
      /** Request Id */
      request_id: string;
      /** Violations */
      violations: components["schemas"]["Violation"][];
    };
    /**
     * LimitKind
     * @description 상한의 종류. 동시 실행 수, 시간당 실행 수, 구독 수다.
     * @enum {string}
     */
    LimitKind: "concurrent_runs" | "hourly_runs" | "subscriptions";
    /**
     * LlmCalled
     * @description 모델 호출 하나. 관찰용이면서 재개의 입력이다. prompt 는 루프의 첫 턴에만 담긴다.
     */
    LlmCalled: {
      audience: components["schemas"]["Audience"] | null;
      /** Input Tokens */
      input_tokens: number;
      /** Model */
      model: string;
      /** Output Tokens */
      output_tokens: number;
      /**
       * Prompt
       * @default
       */
      prompt: string;
      /** Run Id */
      run_id: string;
      /**
       * Text
       * @default
       */
      text: string;
      /**
       * Tool Calls
       * @default []
       */
      tool_calls: components["schemas"]["ToolCall"][];
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "llm_called";
    };
    /**
     * LoginRequest
     * @description 로그인 요청. 계정 이름과 비밀번호를 받는다.
     */
    LoginRequest: {
      /** Name */
      name: string;
      /** Password */
      password: string;
    };
    /**
     * Me
     * @description 지금 로그인한 계정. 이름과 단계와 짧은 로그인의 수명(분)과 서버의 실행 제한 시간(초).
     */
    Me: {
      /** Name */
      name: string;
      /** Run Timeout Seconds */
      run_timeout_seconds: number;
      /**
       * Tier
       * @enum {string}
       */
      tier: "system_admin" | "admin";
      /** Token Minutes */
      token_minutes: number;
    };
    /**
     * ModelProvider
     * @description 모델 플러그인의 제공사.
     * @enum {string}
     */
    ModelProvider: "anthropic" | "openai-compatible";
    /**
     * ModelReceive
     * @description 모델의 답을 받는 방식.
     * @enum {string}
     */
    ModelReceive: "pieces" | "whole";
    /**
     * NewEvaluationSet
     * @description 만들 평가 세트. 설정과 항목은 비울 수 있다.
     */
    NewEvaluationSet: {
      /**
       * Items
       * @default []
       */
      items: components["schemas"]["EvaluationItem"][];
      /** Name */
      name: string;
      /**
       * @default {
       *       "judging_instructions": "",
       *       "reading": {
       *         "document": "",
       *         "source_line": "",
       *         "text": "",
       *         "title": "",
       *         "tool": "",
       *         "updated_at": ""
       *       }
       *     }
       */
      settings: components["schemas"]["EvaluationSetSettings"];
    };
    /**
     * NowTrigger
     * @description 관리 화면의 '지금 백업'이 만들었다.
     */
    NowTrigger: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: "now";
    };
    OperatorMessage: components["schemas"]["Event"] | components["schemas"]["Writing"];
    /**
     * PasswordLink
     * @description 새 비밀번호 링크. 토큰과 그 기한이다.
     */
    PasswordLink: {
      /**
       * Link Expires At
       * Format: date-time
       */
      link_expires_at: string;
      /** Link Token */
      link_token: string;
    };
    /**
     * PausedItem
     * @description 승인을 기다리며 멈췄다. 멈춘 도구와 그 인자를 든다. 이 항목의 id 가 결정의 pause_index 다.
     */
    PausedItem: {
      /** Args */
      args: {
        [key: string]: components["schemas"]["Json"];
      };
      /** Tool */
      tool: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "paused";
    };
    /**
     * PhraseCheckResult
     * @description 답의 글귀 검사의 결과.
     */
    PhraseCheckResult: {
      /**
       * Forbidden Found
       * @default []
       */
      forbidden_found: string[];
      /**
       * Missing
       * @default []
       */
      missing: string[];
      /** Passed */
      passed: boolean;
    };
    /**
     * Plugin
     * @description 등록된 플러그인 하나. 종류와 이름과 켜짐, 그리고 매니페스트 통째로다.
     */
    Plugin: {
      /** Enabled */
      enabled: boolean;
      kind: components["schemas"]["PluginKind"];
      manifest: components["schemas"]["PluginManifest"];
      /** Name */
      name: string;
    };
    /**
     * PluginKind
     * @description 플러그인의 종류. 값은 넷이다.
     * @enum {string}
     */
    PluginKind: "agent" | "mcp" | "skill" | "model";
    /**
     * PluginManifest
     * @description 플러그인 하나의 매니페스트. plugin.toml 하나를 옮긴 것이다.
     */
    PluginManifest: {
      /**
       * Api Key Env
       * @description 키 값이 아니라 런타임이 호출 때 읽을 환경 변수의 이름.
       */
      api_key_env: string | null;
      /**
       * Base Url
       * @description 모델 서버의 API 뿌리까지 적은 주소. vLLM이면 /v1 까지 적고 그 뒤에 chat/completions 가 붙으며 끝의 / 는 있어도 없어도 같다.
       */
      base_url: string | null;
      /** Conversation Limit */
      conversation_limit: number | null;
      /** Entrypoint */
      entrypoint: string | null;
      kind: components["schemas"]["PluginKind"];
      /** Max Tokens */
      max_tokens: number | null;
      /** Max Tool Calls */
      max_tool_calls: number | null;
      /** Max Turns */
      max_turns: number | null;
      /**
       * Mcp
       * @default []
       */
      mcp: string[];
      /** Model */
      model: string | null;
      /** Model Id */
      model_id: string | null;
      /** Name */
      name: string;
      provider: components["schemas"]["ModelProvider"] | null;
      /** @description 답을 조금씩 받는 pieces 가 기본이고 whole 은 한꺼번에 받는다. */
      receive: components["schemas"]["ModelReceive"] | null;
      /**
       * Requires Approval
       * @default []
       */
      requires_approval: string[];
      /**
       * Schema Version
       * @constant
       */
      schema_version: "1";
      /** Server */
      server: (components["schemas"]["StdioServer"] | components["schemas"]["HttpServer"]) | null;
      /**
       * Skills
       * @default []
       */
      skills: string[];
      /** Temperature */
      temperature: number | null;
      /** Version */
      version: string;
    };
    /**
     * PluginPlaceholder
     * @description 매니페스트로 읽히지 않는 플러그인의 자리에 서는 표지. 종류와 이름과 켜짐과 이유를 든다.
     */
    PluginPlaceholder: {
      /** Enabled */
      enabled: boolean;
      kind: components["schemas"]["PluginKind"];
      /** Name */
      name: string;
      /** Reason */
      reason: string;
    };
    PluginRow: components["schemas"]["Plugin"] | components["schemas"]["PluginPlaceholder"];
    /**
     * ProgressItem
     * @description 도구 하나가 불렸다. 도구 이름과 성패만 든다.
     */
    ProgressItem: {
      /** Ok */
      ok: boolean;
      /** Tool */
      tool: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "progress";
    };
    /**
     * ReadingRule
     * @description 검색 결과와 답의 출처 줄에서 무엇을 읽는지. 통째로 비우거나 필요한 칸을 모두 적는다.
     */
    ReadingRule: {
      /**
       * Document
       * @default
       */
      document: string;
      /**
       * Source Line
       * @default
       */
      source_line: string;
      /**
       * Text
       * @default
       */
      text: string;
      /**
       * Title
       * @default
       */
      title: string;
      /**
       * Tool
       * @default
       */
      tool: string;
      /**
       * Updated At
       * @default
       */
      updated_at: string;
    };
    /**
     * RunFailed
     * @description 실행이 실패로 끝났다. error 는 내용, cause 는 실패 원인(없으면 null)이다. 런타임이 낸다.
     */
    RunFailed: {
      cause: components["schemas"]["FailureCause"] | null;
      /** Error */
      error: string;
      /** Run Id */
      run_id: string;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "run_failed";
    };
    /**
     * RunFinished
     * @description 실행이 출력을 내고 끝났다. 에이전트가 마지막에 하나 내고, 중지면 런타임이 낸다.
     */
    RunFinished: {
      /** Output */
      output: string;
      /** Run Id */
      run_id: string;
      stopped: components["schemas"]["RunStop"] | null;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "run_finished";
    };
    /**
     * RunPaused
     * @description 승인을 기다리며 멈췄다. 실패도 끝난 것도 아니다. 도구 하나만 담아 승인과 실행이 1:1이다.
     */
    RunPaused: {
      /** Args */
      args: {
        [key: string]: components["schemas"]["Json"];
      };
      rule: components["schemas"]["AppliedRule"] | null;
      /** Run Id */
      run_id: string;
      /** Server */
      server: string | null;
      /** Tool */
      tool: string;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "run_paused";
    };
    /**
     * RunResumed
     * @description 재생이 끝나고 실제 실행이 다시 시작된다. 재생 구간과 실제 구간의 경계다.
     */
    RunResumed: {
      /** Run Id */
      run_id: string;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "run_resumed";
    };
    RunRow: components["schemas"]["RunSummary"] | components["schemas"]["UnreadableTrace"];
    /**
     * RunStarted
     * @description 실행이 시작됐다. 에이전트·요청·주체·앞 실행·바로가기·요청한 계정·로그인 전 주체를 든다.
     */
    RunStarted: {
      /** Agent */
      agent: string;
      /** Previous Run */
      previous_run: string | null;
      /** Principal */
      principal: string;
      /** Request */
      request: string;
      /** Requesting Account */
      requesting_account: string | null;
      /** Run Id */
      run_id: string;
      /** Shortcuts */
      shortcuts: {
        [key: string]: string;
      } | null;
      /** Taken Over Principal */
      taken_over_principal: string | null;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "run_started";
    };
    /** @enum {string} */
    RunStatus: "paused" | "finished" | "failed" | "unfinished";
    /**
     * RunStop
     * @description 실행 중지의 기록. 멈춘 계정과, 이미 부른 도구·끊은 도구·처리됐을 수 있는 도구.
     */
    RunStop: {
      /** Account */
      account: string | null;
      /** Called Tools */
      called_tools: string[];
      /** Cut Tools */
      cut_tools: string[];
      /** Maybe Done Tools */
      maybe_done_tools: string[];
    };
    /**
     * RunSummary
     * @description 목록에서 보이는 한 실행의 개요. 프롬프트와 토큰 수는 싣지 않는다.
     */
    RunSummary: {
      /** Agent */
      agent: string;
      /**
       * Last At
       * Format: date-time
       */
      last_at: string;
      /** Principal */
      principal: string;
      /** Run Id */
      run_id: string;
      schema_version: components["schemas"]["TraceSchemaVersion"];
      /**
       * Started At
       * Format: date-time
       */
      started_at: string;
      status: components["schemas"]["RunStatus"];
    };
    /**
     * ScheduleRuns
     * @description 다음에 도는 세 때. 시간대를 붙인 ISO 8601이다.
     */
    ScheduleRuns: {
      /** Runs */
      runs: string[];
    };
    /**
     * ScheduleTrigger
     * @description 백업 예약이 만들었다.
     */
    ScheduleTrigger: {
      /** Cron */
      cron: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: "schedule";
      /** Schedule Id */
      schedule_id: number | string;
      /** Scheduled For */
      scheduled_for: string;
      /** Timezone */
      timezone: string;
    };
    /**
     * ServerSentEvent
     * @description Represents a single Server-Sent Event.
     *
     *     When `yield`ed from a *path operation function* that uses
     *     `response_class=EventSourceResponse`, each `ServerSentEvent` is encoded
     *     into the [SSE wire format](https://html.spec.whatwg.org/multipage/server-sent-events.html#parsing-an-event-stream)
     *     (`text/event-stream`).
     *
     *     If you yield a plain object (dict, Pydantic model, etc.) instead, it is
     *     automatically JSON-encoded and sent as the `data:` field.
     *
     *     All `data` values **including plain strings** are JSON-serialized.
     *
     *     For example, `data="hello"` produces `data: "hello"` on the wire (with
     *     quotes).
     */
    ServerSentEvent: {
      /** Comment */
      comment?: string | null;
      /** Data */
      data?: unknown;
      /** Event */
      event?: string | null;
      /** Id */
      id?: string | null;
      /** Raw Data */
      raw_data?: string | null;
      /** Retry */
      retry?: number | null;
    };
    /**
     * SetActiveRequest
     * @description 활성과 비활성을 바꾸는 요청. 엄격한 불린 하나를 받는다.
     */
    SetActiveRequest: {
      /** Active */
      active: boolean;
    };
    /**
     * SetEnabled
     * @description 켜짐 하나를 쓰는 요청. 거짓이면 끄고 참이면 켠다. 이미 그 상태여도 성공이다.
     */
    SetEnabled: {
      /** Enabled */
      enabled: boolean;
    };
    /**
     * SetFileProblemRow
     * @description 틀린 줄 하나. 줄에 매이지 않은 문제는 `line`이 없다.
     */
    SetFileProblemRow: {
      /** Field */
      field: string | null;
      /** Line */
      line: number | null;
      /** Reason */
      reason: string;
    };
    /**
     * SetPasswordRequest
     * @description 링크로 비밀번호 정하기 요청. 링크 토큰과 새 비밀번호를 받는다.
     */
    SetPasswordRequest: {
      /** Password */
      password: string;
      /** Token */
      token: string;
    };
    /** @enum {string} */
    SettingsSource: "file" | "previous" | "none";
    /**
     * Setup
     * @description 첫 계정이 필요한지. 운영자 계정이 하나도 없을 때만 참이다.
     */
    Setup: {
      /** Needs First Account */
      needs_first_account: boolean;
    };
    /** @enum {string} */
    SourceOutcome: "hit" | "other" | "none";
    /**
     * StartRun
     * @description 실행 하나를 일으키는 요청. 등록된 에이전트의 이름과 요청 문자열이다.
     */
    StartRun: {
      /** Agent */
      agent: string;
      /** Request */
      request: string;
    };
    /**
     * StartedItem
     * @description 실행이 시작됐다. 구독과 결정에 쓸 실행 식별자를 든다.
     */
    StartedItem: {
      /** Run Id */
      run_id: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "started";
    };
    /**
     * StdioServer
     * @description mcp 플러그인이 띄우는 stdio 서버의 실행 정보.
     */
    StdioServer: {
      /**
       * Args
       * @default []
       */
      args: string[];
      /** Command */
      command: string;
      /**
       * Secret Args
       * @default {}
       */
      secret_args: {
        [key: string]: string[];
      };
      /**
       * Transport
       * @default stdio
       * @constant
       */
      transport: "stdio";
    };
    /**
     * ToolCall
     * @description 모델이 요청한 도구 호출 하나. 실행되기 전이다. 실행된 기록은 ToolCalled 다.
     */
    ToolCall: {
      /** Args */
      args: {
        [key: string]: components["schemas"]["Json"];
      };
      /** Id */
      id: string;
      /** Name */
      name: string;
    };
    /**
     * ToolCalled
     * @description 실행된 도구 호출 하나. ok 가 거짓이면 content 는 에러 내용이다(용어집 "도구 결과").
     */
    ToolCalled: {
      /**
       * Args
       * @default {}
       */
      args: {
        [key: string]: components["schemas"]["Json"];
      };
      /**
       * Content
       * @default
       */
      content: string;
      /** Ok */
      ok: boolean;
      rule: components["schemas"]["AppliedRule"] | null;
      /** Run Id */
      run_id: string;
      /** Tool */
      tool: string;
      /**
       * Ts
       * Format: date-time
       */
      ts: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "tool_called";
    };
    /**
     * ToolCheckResult
     * @description 도구 호출 검사의 결과.
     */
    ToolCheckResult: {
      /**
       * Failed
       * @default []
       */
      failed: string[];
      /**
       * Forbidden Called
       * @default []
       */
      forbidden_called: string[];
      /**
       * Missing
       * @default []
       */
      missing: string[];
      /** Passed */
      passed: boolean;
    };
    /**
     * Trace
     * @description 한 실행의 트레이스. 이벤트는 쓴 순서 그대로다.
     */
    Trace: {
      /** Events */
      events: components["schemas"]["TraceEvent"][];
      /** Run Id */
      run_id: string;
      schema_version: components["schemas"]["TraceSchemaVersion"];
    };
    TraceEvent:
      | components["schemas"]["RunStarted"]
      | components["schemas"]["LlmCalled"]
      | components["schemas"]["ToolCalled"]
      | components["schemas"]["RunPaused"]
      | components["schemas"]["ApprovalGranted"]
      | components["schemas"]["ApprovalDenied"]
      | components["schemas"]["RunResumed"]
      | components["schemas"]["RunFinished"]
      | components["schemas"]["RunFailed"]
      | components["schemas"]["ConversationSummarized"]
      | components["schemas"]["UnknownEvent"];
    /**
     * TracePage
     * @description 실행 목록의 한 쪽. 최근 실행이 먼저다. next_cursor 가 null 이면 더 없다.
     */
    TracePage: {
      /** Next Cursor */
      next_cursor: string | null;
      /** Runs */
      runs: components["schemas"]["RunRow"][];
    };
    /** @enum {string} */
    TraceSchemaVersion: "1" | "2" | "3";
    /**
     * UnfinishedItem
     * @description 실행이 끝내지 못하고 사라졌다. 구독이 닫을 때만 낸다.
     */
    UnfinishedItem: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "unfinished";
    };
    /**
     * UnknownEvent
     * @description 이 런타임이 모르는 종류의 이벤트. 원문 한 줄을 문자열 그대로 든다.
     */
    UnknownEvent: {
      /** Raw */
      raw: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "unknown";
    };
    /**
     * UnreadableTrace
     * @description 트레이스로 읽히지 않는 것의 표지. 실행 식별자와 이유를 든다. 실행 요약이 아니다.
     */
    UnreadableTrace: {
      /** Reason */
      reason: string;
      /** Run Id */
      run_id: string;
    };
    /**
     * Violation
     * @description 형식 오류 하나. field 는 `query.limit` 처럼 점으로 이은 경로 문자열이다.
     */
    Violation: {
      /** Field */
      field: string;
      /** Message */
      message: string;
    };
    /**
     * Writing
     * @description 모델이 쓰고 있는 글의 조각. 항목이 아니라 id 가 없다.
     */
    Writing: {
      part: components["schemas"]["WritingPart"];
      /** Text */
      text: string;
      /**
       * Type
       * @default writing
       * @constant
       */
      type: "writing";
    };
    /** @enum {string} */
    WritingPart: "start" | "more" | "so_far";
    /** @enum {string} */
    WrittenIn: "manifest" | "rules";
    /**
     * WrittenItem
     * @description 모델이 보여도 되는 글을 다 썼고 도구는 요청하지 않았다.
     */
    WrittenItem: {
      /** Text */
      text: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: "written";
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
  list_accounts: {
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
          "application/json": components["schemas"]["AccountList"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  create_account: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["CreateAccountRequest"];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["CreatedAccount"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 같은 이름의 계정이 이미 있다 */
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
    };
  };
  set_account_active: {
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
        "application/json": components["schemas"]["SetActiveRequest"];
      };
    };
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  create_password_link: {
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
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["PasswordLink"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  unlock_account: {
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
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  log_in: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["LoginRequest"];
      };
    };
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          /** @description 쿠키 둘(`__Host-aos_at`, `__Host-aos_rt`)을 심거나 지우는 줄이다. 줄이 둘 온다 */
          "Set-Cookie"?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  log_out: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          /** @description 쿠키 둘(`__Host-aos_at`, `__Host-aos_rt`)을 심거나 지우는 줄이다. 줄이 둘 온다 */
          "Set-Cookie"?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  get_me: {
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
          "application/json": components["schemas"]["Me"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  change_my_password: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["ChangePasswordRequest"];
      };
    };
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 계정이 잠겼다 */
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
    };
  };
  refresh_login: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          /** @description 쿠키 둘(`__Host-aos_at`, `__Host-aos_rt`)을 심거나 지우는 줄이다. 줄이 둘 온다 */
          "Set-Cookie"?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
      401: {
        headers: {
          /** @description 쿠키 둘(`__Host-aos_at`, `__Host-aos_rt`)을 심거나 지우는 줄이다. 줄이 둘 온다 */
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
    };
  };
  set_password_by_link: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SetPasswordRequest"];
      };
    };
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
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
      /** @description 링크가 없거나 이미 썼거나 기한이 지났거나 못 쓰게 됐다 */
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
  get_setup: {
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
          "application/json": components["schemas"]["Setup"];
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
  list_backup_schedules: {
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
          "application/json": components["schemas"]["BackupSchedules"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  create_backup_schedule: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["BackupScheduleFields"];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["BackupSchedule"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  preview_backup_schedule: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["BackupSchedulePreview"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ScheduleRuns"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  update_backup_schedule: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        schedule_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["BackupScheduleFields"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["BackupSchedule"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  delete_backup_schedule: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        schedule_id: string;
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
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  set_backup_schedule_enabled: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        schedule_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["BackupScheduleEnabled"];
      };
    };
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  get_backup_status: {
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
          "application/json": components["schemas"]["BackupStatus"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  list_backups: {
    parameters: {
      query?: {
        limit?: number;
        /** @description 앞 쪽의 next_cursor를 그대로 넘긴다 */
        after?: string | null;
      };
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
          "application/json": components["schemas"]["BackupPage"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  create_backup: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["BackupStarted"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 다른 백업이나 복원이 도는 중이다. */
      409: {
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
  delete_backup: {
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
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 만드는 중인 백업은 지울 수 없다. */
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
    };
  };
  list_conversations: {
    parameters: {
      query?: {
        /** @description 없으면 전부다. 끝 실행의 상태로 거른다 */
        status?: components["schemas"]["RunStatus"] | null;
        limit?: number;
        /** @description 앞 쪽의 next_cursor 를 그대로 넘긴다 */
        after?: string | null;
      };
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
          "application/json": components["schemas"]["ConversationPage"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  start_end_user_run: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartRun"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
      401: {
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않거나 request 가 그 사이트의 글자 수 상한을 넘었다. 글자는 코드 포인트(파이썬 len)로 세고 상한의 기본값은 20,000자다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청하는 쪽의 상한을 넘었다. Retry-After 의 초가 지난 뒤 다시 보낸다 */
      429: {
        headers: {
          /** @description 다시 보내도 되기까지의 초. 1 이상의 정수다 */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LimitEnvelope"];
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
  decide_end_user_approval: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["Decision"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
      401: {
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
      /** @description 요청하는 쪽의 상한을 넘었다. Retry-After 의 초가 지난 뒤 다시 보낸다 */
      429: {
        headers: {
          /** @description 다시 보내도 되기까지의 초. 1 이상의 정수다 */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LimitEnvelope"];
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
  continue_end_user_run: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartRun"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
      401: {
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청의 형식이 올바르지 않거나 request 가 그 사이트의 글자 수 상한을 넘었다. 글자는 코드 포인트(파이썬 len)로 세고 상한의 기본값은 20,000자다 */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ErrorEnvelope"];
        };
      };
      /** @description 요청하는 쪽의 상한을 넘었다. Retry-After 의 초가 지난 뒤 다시 보낸다 */
      429: {
        headers: {
          /** @description 다시 보내도 되기까지의 초. 1 이상의 정수다 */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LimitEnvelope"];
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
  stop_end_user_run: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
      401: {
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  subscribe_end_user_run: {
    parameters: {
      query?: never;
      header?: {
        "last-event-id"?: string | null;
      };
      path: {
        run_id: string;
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
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
      401: {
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
      /** @description 요청하는 쪽의 상한을 넘었다. Retry-After 의 초가 지난 뒤 다시 보낸다 */
      429: {
        headers: {
          /** @description 다시 보내도 되기까지의 초. 1 이상의 정수다 */
          "Retry-After"?: number;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["LimitEnvelope"];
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
  read_evaluation_agent: {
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
          "application/json": components["schemas"]["EvaluationAgent"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  compare_evaluations: {
    parameters: {
      query: {
        base: string;
        other: string;
      };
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
          "application/json": components["schemas"]["EvaluationComparison"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 기다리는 중이거나 도는 중이거나 중지하는 중인 평가이거나, 한 번도 돌지 않은 자리가 있다 */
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
    };
  };
  read_comparison_report: {
    parameters: {
      query: {
        base: string;
        other: string;
        format?: "html" | "markdown" | "json";
        texts?: boolean;
      };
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
          "application/json": components["schemas"]["EvaluationReport"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 기다리는 중이거나 도는 중이거나 중지하는 중인 평가이거나, 한 번도 돌지 않은 자리가 있다 */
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
    };
  };
  list_evaluation_sets: {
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
          "application/json": components["schemas"]["EvaluationSetList"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  create_evaluation_set: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["NewEvaluationSet"];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["EvaluationSetVersion"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 같은 이름의 평가 세트가 이미 있다 */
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
    };
  };
  check_evaluation_set_file: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["EvaluationSetFile"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["EvaluationSetFileCheck"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  read_evaluation_set: {
    parameters: {
      query?: {
        version?: number | null;
      };
      header?: never;
      path: {
        set_id: string;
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
          "application/json": components["schemas"]["EvaluationSetVersion"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  update_evaluation_set: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        set_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["EvaluationSetSave"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["EvaluationSetVersion"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 다른 사람이 먼저 저장했거나 같은 이름의 평가 세트가 있다 */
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
    };
  };
  delete_evaluation_set: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        set_id: string;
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
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 이 평가 세트로 돌린 평가가 있다 */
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
    };
  };
  list_evaluations: {
    parameters: {
      query?: {
        limit?: number;
        /** @description 앞 쪽의 next_cursor를 그대로 넘긴다 */
        after?: string | null;
        set_id?: string | null;
      };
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
          "application/json": components["schemas"]["EvaluationList"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  start_evaluation: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["EvaluationStart"];
      };
    };
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["EvaluationSummaryRow"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 에이전트나 그 연결, 스킬, 모델, 판정 모델 가운데 꺼진 것이 있다 */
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
    };
  };
  read_evaluation: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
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
          "application/json": components["schemas"]["Evaluation"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  delete_evaluation: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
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
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 기다리는 중이거나 도는 중이거나 중지하는 중인 평가다 */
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
    };
  };
  list_evaluation_answers: {
    parameters: {
      query?: {
        show?: "all" | "unseen" | "incorrect" | "unjudged";
        limit?: number;
        /** @description 앞 쪽의 next_cursor를 그대로 넘긴다 */
        after?: string | null;
      };
      header?: never;
      path: {
        evaluation_id: string;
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
          "application/json": components["schemas"]["EvaluationAnswerList"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  read_evaluation_answer: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
        run_id: string;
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
          "application/json": components["schemas"]["EvaluationAnswer"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  set_evaluation_verdict: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
        run_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["EvaluationVerdictSave"];
      };
    };
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 기다리는 중이거나 도는 중이거나 중지하는 중인 평가다 */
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
    };
  };
  delete_evaluation_verdict: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
        run_id: string;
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
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 기다리는 중이거나 도는 중이거나 중지하는 중인 평가다 */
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
    };
  };
  list_evaluation_items: {
    parameters: {
      query?: {
        show?: "all" | "finished" | "remaining" | "failed" | "incorrect" | "unexpected" | "varied";
      };
      header?: never;
      path: {
        evaluation_id: string;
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
          "application/json": components["schemas"]["EvaluationItemList"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  read_evaluation_report: {
    parameters: {
      query?: {
        format?: "html" | "markdown" | "json";
        texts?: boolean;
      };
      header?: never;
      path: {
        evaluation_id: string;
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
          "application/json": components["schemas"]["EvaluationReport"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 기다리는 중이거나 도는 중이거나 중지하는 중인 평가다 */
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
    };
  };
  resume_evaluation: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["EvaluationSummaryRow"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 중단된 평가가 아니거나, 다시 쓸 것이 꺼졌거나, 그사이 상태가 바뀌었다 */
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
    };
  };
  retry_evaluation: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["EvaluationSummaryRow"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 끝나지 않았거나, 다시 돌릴 게 없거나, 꺼졌거나, 상태가 바뀌었다 */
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
    };
  };
  read_evaluation_run: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
        run_id: string;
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
          "application/json": components["schemas"]["EvaluationRun"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  stop_evaluation: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        evaluation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["EvaluationSummaryRow"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 끝났거나 중단된 평가이거나, 이미 중지하는 중이거나, 상태가 바뀌었다 */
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
    };
  };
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
  list_plugins: {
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
          "application/json": components["schemas"]["PluginRow"][];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  read_plugin: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        kind: components["schemas"]["PluginKind"];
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
          "application/json": components["schemas"]["Plugin"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  check_connection: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        kind: components["schemas"]["CheckableKind"];
        name: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description 결과를 다시 쓰지 못하게 한다. 값은 no-store 다. */
          "Cache-Control"?: string;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ConnectionCheck"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  check_connection_by_launching: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        kind: components["schemas"]["CheckableKind"];
        name: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description 결과를 다시 쓰지 못하게 한다. 값은 no-store 다. */
          "Cache-Control"?: string;
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ConnectionCheck"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  set_plugin_enabled: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        kind: components["schemas"]["PluginKind"];
        name: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SetEnabled"];
      };
    };
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  start_run: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartRun"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  decide_approval: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["Decision"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  continue_run: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["StartRun"];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  stop_run: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  subscribe_run: {
    parameters: {
      query?: never;
      header?: {
        "last-event-id"?: string | null;
      };
      path: {
        run_id: string;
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
          "text/event-stream": unknown;
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
      /** @description 있지만 상태나 주체가 요청을 허락하지 않는다 */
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
    };
  };
  list_traces: {
    parameters: {
      query?: {
        /** @description 없으면 전부다. paused 가 곧 멈춘 실행 목록이다 */
        status?: components["schemas"]["RunStatus"] | null;
        limit?: number;
        /** @description 앞 쪽의 next_cursor 를 그대로 넘긴다 */
        after?: string | null;
      };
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
          "application/json": components["schemas"]["TracePage"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
  read_trace: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        run_id: string;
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
          "application/json": components["schemas"]["Trace"];
        };
      };
      /** @description 토큰이 없거나 틀리다 */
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
    };
  };
}
