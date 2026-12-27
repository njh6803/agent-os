// 사이트 화면의 시험과 스토리가 쓰는 사이트 견본(portal-admin 티켓 07). 값은 완성 화면(`mk-site.dc.html`)의 help-center 이고, 필요한
// 칸만 `overrides` 로 바꾼다. 생성 타입으로 적어 계약이 바뀌면 컴파일에서 깨진다.

import type { components } from "@agent-os/widget-admin-client";

export type Site = components["schemas"]["Site"];

export function siteFixture(overrides: Partial<Site> = {}): Site {
  return {
    name: "help-center",
    agent: "support-bot",
    heading: "고객센터 도우미",
    intro: "주문, 배송, 환불을 물어보세요.",
    placeholder: "무엇을 도와드릴까요?",
    example_questions: ["주문한 상품은 언제 오나요?", "환불은 어떻게 신청하나요?"],
    example_questions_style: "list",
    contact_url: "https://help.example.com/contact",
    theme: "nokcheong",
    mode: null,
    hide_mode_switch: false,
    login_url: "https://help.example.com/widget-login",
    login_label: "로그인하고 질문하기",
    logout_url: "https://help.example.com/api/logout",
    logout_method: "background",
    login_prompt_style: "card",
    expiry_notice_style: "card",
    notice_summary: "질문과 답은 기록되고, 답을 만들기 위해 모델 API로 보내집니다.",
    notice_full:
      "이 위젯에서 보낸 질문과 받은 출력은 기록됩니다.\n\n로그인하면 질문이 계정과 함께 기록됩니다.",
    notice_full_style: "inline",
    tab_title: "고객센터 도우미 | Help Center",
    portal_enabled: true,
    issuer: "https://help.example.com",
    assurance: "both",
    login_server: null,
    report_url: "https://agent.example.com/reports/help-center.html",
    save_number: "7",
    last_changed_at: "2026-11-16T10:42:00",
    last_changed_by: "ops-lead",
    // 위젯 테스트 페이지에 담은 사이트는 열린다. 담지 않은 사이트는 열림을 묻지 않아 비어 있다.
    portal_openness: overrides.portal_enabled === false ? null : { state: "open" },
    ...overrides,
  };
}
