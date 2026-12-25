// 사이트 등록 화면이 열릴 때의 처음 값(portal-admin 티켓 09). 순수 함수라 화면 없이 본다.

import { describe, expect, test } from "vitest";
import { FIELD_KEYS } from "./form";
import { newSiteForm } from "./new-site";

describe("등록 화면의 처음 값은", () => {
  const form = newSiteForm();

  test("모든 칸이 들어 있다", () => {
    expect(Object.keys(form).sort()).toEqual([...FIELD_KEYS].sort());
  });

  test("이름과 에이전트와 발급자를 비워 두어 운영자가 채우게 한다", () => {
    expect(form.name).toBe("");
    expect(form.agent).toBe("");
    expect(form.issuer).toBe("");
  });

  test("위젯 테스트 페이지에 담는 것이 켜져 있고 신원 확인 방식은 익명이다", () => {
    expect(form.portal_enabled).toBe(true);
    expect(form.assurance).toBe("anonymous");
  });

  test("로그인 서버는 고르지 않았다", () => {
    expect(form.login_server).toBeNull();
  });

  test("고르는 칸은 서버와 위젯이 비었을 때 쓰는 기본값이다", () => {
    expect(form.theme).toBe("nokcheong");
    expect(form.mode).toBe("device");
    expect(form.example_questions_style).toBe("list");
    expect(form.login_prompt_style).toBe("card");
    expect(form.expiry_notice_style).toBe("card");
    expect(form.notice_full_style).toBe("inline");
    expect(form.logout_method).toBe("background");
    expect(form.hide_mode_switch).toBe(false);
    expect(form.example_questions).toEqual([]);
  });

  test("고지 전문에 익명 식별자와 계정 기록을 말하는 세 문단이 들어 있다", () => {
    expect(form.notice_full.split("\n\n")).toHaveLength(3);
    expect(form.notice_full).toContain("익명 식별자");
    expect(form.notice_full).toContain("로그인한 계정");
  });

  test("그 밖의 글 칸은 비어 있어 위젯이 기본값을 그린다", () => {
    expect(form.heading).toBe("");
    expect(form.intro).toBe("");
    expect(form.placeholder).toBe("");
    expect(form.contact_url).toBe("");
    expect(form.login_url).toBe("");
    expect(form.logout_url).toBe("");
    expect(form.notice_summary).toBe("");
    expect(form.tab_title).toBe("");
    expect(form.report_url).toBe("");
  });
});
