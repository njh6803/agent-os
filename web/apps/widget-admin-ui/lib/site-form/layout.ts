// 사이트 화면의 탭 일곱과 칸의 자리(portal-admin 티켓 07, 명세 "사이트 하나의 화면과 칸"의 표). 어느 칸이 어느 탭에 드는지를 한 자리에
// 둔다. 탭 이름 뒤의 바뀐 칸 수와 거절된 칸이 든 탭을 고르는 일이 모두 이 표를 읽는다.
//
// "사이트 이름"은 기본 탭의 첫 칸이다. 등록할 때만 고치고 그 뒤에는 고치지 못해(portal-admin 티켓 09), 사이트 화면에서는 읽기만 한다.

import type { FieldKey } from "./form";

export type TabId = "basic" | "text" | "look" | "login" | "notice" | "window" | "portal";

export interface TabEntry {
  readonly id: TabId;
  readonly label: string;
  readonly fields: readonly FieldKey[];
}

export const TABS: readonly TabEntry[] = [
  { id: "basic", label: "기본", fields: ["name", "agent"] },
  {
    id: "text",
    label: "글",
    fields: [
      "heading",
      "intro",
      "placeholder",
      "example_questions",
      "example_questions_style",
      "contact_url",
    ],
  },
  { id: "look", label: "모양", fields: ["theme", "mode", "hide_mode_switch"] },
  {
    id: "login",
    label: "로그인과 로그아웃",
    fields: [
      "login_url",
      "login_label",
      "logout_url",
      "logout_method",
      "login_prompt_style",
      "expiry_notice_style",
    ],
  },
  { id: "notice", label: "고지", fields: ["notice_summary", "notice_full", "notice_full_style"] },
  { id: "window", label: "창으로 열 때", fields: ["tab_title"] },
  {
    id: "portal",
    label: "위젯 테스트 페이지",
    fields: ["portal_enabled", "issuer", "assurance", "login_server", "report_url"],
  },
];

/** 처음 열었을 때 골라져 있는 탭. */
export const FIRST_TAB: TabId = "basic";

/** 탭마다 바뀐 칸이 몇 개인지. 바뀐 칸이 없는 탭도 0으로 든다. */
export function changedCountByTab(changed: ReadonlySet<FieldKey>): ReadonlyMap<TabId, number> {
  return new Map(
    TABS.map((tab) => [tab.id, tab.fields.filter((field) => changed.has(field)).length]),
  );
}
