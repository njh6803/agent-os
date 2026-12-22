import { describe, expect, test } from "vitest";
import { siteFixture } from "../../testing/site";
import { formOf, type SiteForm } from "../site-form/form";
import {
  PREVIEW_REQUEST_CHARS,
  PREVIEW_STATES,
  previewScreenOf,
  SAMPLE_EXCHANGES,
  SAMPLE_NAME,
  type PreviewStateKey,
} from "./screen";

function at(site: SiteForm, state: PreviewStateKey) {
  return previewScreenOf(site, { state, dark: false });
}

function atDark(site: SiteForm, state: PreviewStateKey) {
  return previewScreenOf(site, { state, dark: true });
}

function form(overrides: Partial<SiteForm> = {}): SiteForm {
  return { ...formOf(siteFixture()), ...overrides };
}

describe("보는 상태", () => {
  test("늘 일곱이고 정해진 차례로 선다", () => {
    expect(PREVIEW_STATES.map((state) => state.label)).toEqual([
      "첫 화면",
      "대화가 한 번 오간 뒤",
      "로그인 전",
      "로그인한 뒤",
      "고지 확인 전",
      "고지 전문을 연 뒤",
      "로그인 시간이 끝남",
    ]);
  });
});

describe("양식의 칸을 화면 부품의 입력으로 옮긴다", () => {
  test("고친 값이 위젯 설정으로 실린다", () => {
    const props = at(
      form({
        heading: "새 이름",
        intro: "새 소개",
        placeholder: "새 안내 문구",
        contact_url: "https://example.com/contact",
        example_questions: ["하나", "둘"],
        example_questions_style: "pills",
        notice_summary: "새 고지 줄",
        notice_full: "새 고지 전문",
        notice_full_style: "overlay",
      }),
      "first",
    );

    expect(props.heading).toBe("새 이름");
    expect(props.intro).toBe("새 소개");
    expect(props.placeholder).toBe("새 안내 문구");
    expect(props.contactUrl).toBe("https://example.com/contact");
    expect(props.examples.questions).toEqual(["하나", "둘"]);
    expect(props.examples.style).toBe("pills");
    expect(props.notice.summary).toBe("새 고지 줄");
    expect(props.notice.full).toBe("새 고지 전문");
    expect(props.notice.style).toBe("overlay");
  });

  test("비운 칸은 위젯의 기본값으로 간다", () => {
    const props = at(
      form({
        intro: "",
        placeholder: "",
        contact_url: "",
        example_questions: [],
        notice_summary: "",
        notice_full: "",
      }),
      "first",
    );

    expect(props.intro).toBeNull();
    expect(props.placeholder).toBe("무엇을 도와드릴까요?");
    expect(props.contactUrl).toBeNull();
    expect(props.examples.questions).toEqual([]);
    expect(props.examples.style).toBe("list");
    expect(props.notice.summary).toBeNull();
    expect(props.notice.full).toBeNull();
    expect(props.notice.style).toBe("inline");
  });

  test("공백만 든 칸도 빈 것으로 읽는다", () => {
    const props = at(form({ intro: "   ", placeholder: " " }), "first");

    expect(props.intro).toBeNull();
    expect(props.placeholder).toBe("무엇을 도와드릴까요?");
  });

  test("위젯 이름이 비면 에이전트 이름을, 둘 다 비면 빈 이름을 쓴다", () => {
    expect(at(form({ heading: "" }), "first").heading).toBe("support-bot");
    expect(at(form({ heading: "", agent: "" }), "first").heading).toBe("");
  });

  test('위젯의 이름과 에이전트가 모두 비면 머리에 흐린 안내 글 "위젯의 이름"을 둔다', () => {
    expect(at(form({ heading: "", agent: "" }), "first").headingPlaceholder).toBe("위젯의 이름");
  });

  test("이름이나 에이전트가 하나라도 있으면 안내 글을 두지 않는다", () => {
    expect(at(form({ heading: "새 이름" }), "first").headingPlaceholder).toBeUndefined();
    expect(at(form({ heading: "", agent: "support-bot" }), "first").headingPlaceholder).toBe(
      undefined,
    );
  });

  test("형식이 틀린 주소는 없는 것으로 그린다", () => {
    const props = at(
      form({ contact_url: "javascript:alert(1)", login_url: "ftp://example.com" }),
      "first",
    );

    expect(props.contactUrl).toBeNull();
    expect(props.login.line).toBeNull();
  });

  test("밝기 스위치를 숨기는 사이트는 위젯의 설정 단추가 없다", () => {
    expect(at(form({ hide_mode_switch: true }), "first").modeSwitch).toBeNull();
    expect(atDark(form({ hide_mode_switch: false }), "first").modeSwitch?.dark).toBe(true);
  });

  test("요청 글자 수 상한에는 100을 주어 양식이 받는 예시 질문이 모두 보인다", () => {
    const longest = "가".repeat(100);
    const props = at(form({ example_questions: [longest, "둘", "셋", "넷"] }), "first");

    expect(PREVIEW_REQUEST_CHARS).toBe(100);
    expect(props.requestChars).toBe(100);
    expect(props.examples.questions).toEqual([longest, "둘", "셋", "넷"]);
  });
});

describe("보는 상태마다의 견본 입력", () => {
  function screenOf(state: PreviewStateKey, overrides: Partial<SiteForm> = {}) {
    return at(form(overrides), state);
  }

  test("첫 화면은 질문할 수 있고 대화가 비어 있다", () => {
    const props = screenOf("first");

    expect(props.exchanges).toEqual([]);
    expect(props.sendBlocked).toBe(false);
    expect(props.login.gate).toBeNull();
    expect(props.login.expiry).toBeNull();
    expect(props.notice.gate).toBeNull();
    expect(props.misconfigured).toBe(false);
    expect(props.draft).toBe("");
  });

  test("첫 화면의 줄은 로그인 주소가 있으면 로그인하지 않음과 로그인 단추다", () => {
    const line = screenOf("first", { login_label: "내 로그인" }).login.line;

    expect(line?.kind).toBe("logged-out");
    expect(line?.kind === "logged-out" ? line.button?.label : null).toBe("내 로그인");
    expect(line?.kind === "logged-out" ? line.button?.url : null).toBe(
      "https://help.example.com/widget-login",
    );
    expect(screenOf("first", { login_url: "" }).login.line).toBeNull();
  });

  test("로그인 단추의 글은 비우면 위젯의 기본 글이다", () => {
    const line = screenOf("first", { login_label: "" }).login.line;

    expect(line?.kind === "logged-out" ? line.button?.label : null).toBe("로그인하고 질문하기");
  });

  test("대화가 한 번 오간 뒤는 질문 하나와 도구 줄 하나와 출력 하나가 있다", () => {
    const props = screenOf("conversation");

    expect(props.exchanges).toBe(SAMPLE_EXCHANGES);
    expect(props.exchanges).toHaveLength(1);
    expect(props.exchanges[0]?.request).toBe("주문한 상품은 언제 오나요?");
    expect(props.exchanges[0]?.tools).toHaveLength(1);
    expect(props.exchanges[0]?.outcome).toEqual({
      kind: "finished",
      output: "주문 번호를 알려 주시면 배송 상태를 찾아 드릴게요.",
    });
    expect(props.sendBlocked).toBe(false);
  });

  test("로그인 전은 질문을 막고 로그인 안내가 선다", () => {
    const props = screenOf("logged-out", { login_prompt_style: "input_button" });

    expect(props.sendBlocked).toBe(true);
    expect(props.newConversationDisabled).toBe(true);
    expect(props.login.gate?.kind).toBe("button");
    expect(props.login.gate?.kind === "button" ? props.login.gate.style : null).toBe(
      "input_button",
    );
    expect(props.login.line).toEqual({ kind: "logged-out", button: null });
  });

  test("로그인 주소가 비면 로그인 전에도 단추 없는 안내가 선다", () => {
    const props = screenOf("logged-out", { login_url: "" });

    expect(props.login.gate).toEqual({ kind: "no-url" });
    expect(props.login.line).toBeNull();
  });

  test("로그인한 뒤는 견본 이름과 로그아웃 단추가 서고 대화가 비어 있다", () => {
    const props = screenOf("signed-in");

    expect(SAMPLE_NAME).toBe("김하늘");
    expect(props.exchanges).toEqual([]);
    expect(props.sendBlocked).toBe(false);
    expect(props.login.line?.kind).toBe("signed-in");
    const line = props.login.line;
    expect(line?.kind === "signed-in" ? line.name : null).toBe("김하늘");
    expect(line?.kind === "signed-in" ? line.logout?.url : null).toBe(
      "https://help.example.com/api/logout",
    );
  });

  test("로그아웃 주소가 비면 로그아웃 단추가 없다", () => {
    const line = screenOf("signed-in", { logout_url: "" }).login.line;

    expect(line?.kind === "signed-in" ? line.logout : "줄이 다르다").toBeNull();
  });

  test("고지 확인 전은 고지 확인 덮개가 서고 전문은 접혀 있다", () => {
    const props = screenOf("notice-gate");

    expect(props.notice.gate).not.toBeNull();
    expect(props.notice.gate?.acknowledging).toBe(false);
    expect(props.notice.open).toBe(false);
    expect(props.misconfigured).toBe(false);
  });

  test("고지 전문이 비면 고지 확인 전은 실제 위젯처럼 설정이 올바르지 않은 화면이다", () => {
    const props = screenOf("notice-gate", { notice_full: "" });

    expect(props.notice.gate).toBeNull();
    expect(props.misconfigured).toBe(true);
    // 실제 위젯은 줄을 준비가 끝난 때만 세우므로 설정이 올바르지 않은 화면에는 줄이 없다.
    expect(props.login.line).toBeNull();
  });

  test("고지 전문을 연 뒤는 첫 화면에서 전문을 열어 둔다", () => {
    const props = screenOf("notice-open");

    expect(props.notice.open).toBe(true);
    expect(props.notice.gate).toBeNull();
    expect(props.exchanges).toEqual([]);
    expect(props.sendBlocked).toBe(false);
  });

  test("고지 전문이 비면 전문을 열지 않는다", () => {
    expect(screenOf("notice-open", { notice_full: "" }).notice.open).toBe(false);
  });

  test("로그인 시간이 끝남은 만료 알림이 서고 보내기를 막되 적던 글은 남는다", () => {
    const props = screenOf("expired", { expiry_notice_style: "overlay" });

    expect(props.sendBlocked).toBe(true);
    expect(props.login.expiry?.style).toBe("overlay");
    expect(props.login.expiry?.login?.label).toBe("다시 로그인");
    expect(props.login.expiry?.anonymous).toBeNull();
    expect(props.login.line).toBeNull();
    expect(props.exchanges).toBe(SAMPLE_EXCHANGES);
    expect(props.draft).toBe("주문 번호는 A-1042예요.");
  });

  test("로그인 주소가 비면 만료 알림에 로그인 단추가 없다", () => {
    expect(screenOf("expired", { login_url: "" }).login.expiry?.login).toBeNull();
  });

  test("일곱 상태 어디서도 처리기는 서버에 묻지 않고 아무 일도 하지 않는다", () => {
    for (const state of PREVIEW_STATES) {
      const props = screenOf(state.key);
      expect(() => {
        props.onSend("질문");
        props.onRetry("질문");
        props.onNewConversation();
        props.onDecide({ decision: "approve" });
        props.onRetryReceived();
        props.onDraftChange("글");
        props.login.onTouch();
      }).not.toThrow();
    }
  });
});

describe("받는 일과 대화의 나머지 상태", () => {
  test("값은 다 받은 것으로 그리고 끊김과 기다림과 승인 묻기가 없다", () => {
    for (const state of PREVIEW_STATES) {
      const props = at(form(), state.key);

      expect(props.received).toBe("ready");
      expect(props.restore).toBe("ready");
      expect(props.reconnect).toBeNull();
      expect(props.wait).toBeNull();
      expect(props.invalid).toBe(false);
      expect(props.paused).toBe(false);
      expect(props.restarted).toBe(false);
      expect(props.announcements).toEqual([]);
      expect(props.login.denial).toBeNull();
    }
  });
});
