// 사이트 등록 화면이 열릴 때의 처음 값(portal-admin 티켓 09, 명세 "사이트 등록과 고지 전문의 처음 값". 고지의 두 글은
// pilot-release 명세 "AI 안내"). 순수 함수라 화면 없이 시험한다.
//
// 위젯 테스트 페이지에 담는 것이 켜져 있고 신원 확인 방식은 익명이다. 고르는 칸은 서버와 위젯이 그 칸이 비었을 때 쓰는 기본값이고(`choices.ts`
// 의 "(기본)"), 글 칸은 고지의 두 칸(짧은 줄과 전문)만 처음 값이 들어 있고 나머지는 비어 있다. 두 글은 공유 패키지
// (`@agent-os/portal-policy`)에서 받는다. 전문에 든 쿠키의 날 수는 위젯 테스트 페이지의 서버와 같은 수여야 한다. 이 화면이 날 수를
// 따로 들면 쿠키의 수명을 고쳤을 때 고지의 글이 따라가지 않는다.

import {
  COOKIE_LIFETIME_DAYS,
  INITIAL_NOTICE_SUMMARY,
  initialNoticeFull,
} from "@agent-os/portal-policy";
import type { SiteForm } from "./form";

/** 고지 전문의 처음 값. 등록 화면을 열 때와 담기를 켤 때 고지 전문이 비어 있으면 넣는다. */
export function startNoticeFull(): string {
  return initialNoticeFull(COOKIE_LIFETIME_DAYS);
}

export function newSiteForm(): SiteForm {
  return {
    name: "",
    agent: "",
    heading: "",
    intro: "",
    placeholder: "",
    example_questions: [],
    example_questions_style: "list",
    contact_url: "",
    theme: "nokcheong",
    mode: "device",
    hide_mode_switch: false,
    login_url: "",
    login_label: "",
    logout_url: "",
    logout_method: "background",
    login_prompt_style: "card",
    expiry_notice_style: "card",
    notice_summary: INITIAL_NOTICE_SUMMARY,
    notice_full: startNoticeFull(),
    notice_full_style: "inline",
    tab_title: "",
    portal_enabled: true,
    issuer: "",
    assurance: "anonymous",
    login_server: null,
    report_url: "",
  };
}
