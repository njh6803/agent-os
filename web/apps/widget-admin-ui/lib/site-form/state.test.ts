// 사이트 화면의 양식 상태를 바꾸는 규칙(portal-admin 티켓 07). 순수 함수라 화면 없이 본다.

import { describe, expect, test } from "vitest";
import { siteFixture } from "../../testing/site";
import { newSiteForm } from "./new-site";
import {
  changedOf,
  initialNewState,
  initialState,
  reduce,
  rejectedOf,
  type EditorState,
} from "./state";
import { errorCount } from "./violations";

const start = () => initialState(siteFixture());

describe("처음 상태는", () => {
  test("기본 탭이 골라져 있고 저장을 보내는 중도 저장한 직후도 아니다", () => {
    const state = start();
    expect(state.tab).toBe("basic");
    expect(state.saving).toBe(false);
    expect(state.justSaved).toBe(false);
    expect(state.saveNumber).toBe("7");
    expect(changedOf(state).size).toBe(0);
  });
});

describe("등록 화면의 처음 상태는", () => {
  test("처음 값이 마지막으로 저장한 값이라 바뀐 칸이 없다", () => {
    const state = initialNewState();

    expect(state.form).toEqual(newSiteForm());
    expect(state.saved).toEqual(state.form);
    expect(changedOf(state).size).toBe(0);
    expect(state.tab).toBe("basic");
  });

  test("이름을 적으면 이름 칸이 바뀐 칸이 된다", () => {
    const state = reduce(initialNewState(), { type: "edit", patch: { name: "help-center" } });

    expect([...changedOf(state)]).toEqual(["name"]);
  });

  test("고르는 탭과 고쳐 둔 칸을 사진용으로 바꿀 수 있다", () => {
    const state = initialNewState({ tab: "notice", edit: { name: "help-center" } });

    expect(state.tab).toBe("notice");
    expect(state.form.name).toBe("help-center");
  });
});

describe("위젯 테스트 페이지에 담기를 켤 때", () => {
  const off = (notice: string) =>
    initialState(siteFixture({ portal_enabled: false, notice_full: notice }));
  const on = { type: "edit", patch: { portal_enabled: true } } as const;

  test("고지 전문이 비어 있으면 처음 값이 들어간다", () => {
    const state = reduce(off(""), on);

    expect(state.form.notice_full).toBe(newSiteForm().notice_full);
    expect(changedOf(state).has("notice_full")).toBe(true);
  });

  test("공백뿐인 고지 전문도 빈 것으로 본다", () => {
    expect(reduce(off("  \n "), on).form.notice_full).toBe(newSiteForm().notice_full);
  });

  test("고지 전문에 글이 있으면 그대로 둔다", () => {
    expect(reduce(off("내가 쓴 글"), on).form.notice_full).toBe("내가 쓴 글");
  });

  test("끌 때는 고지 전문을 건드리지 않는다", () => {
    const state = initialState(siteFixture({ notice_full: "" }));

    expect(reduce(state, { type: "edit", patch: { portal_enabled: false } }).form.notice_full).toBe(
      "",
    );
  });

  test("이미 켜져 있는 채로 다른 칸을 고칠 때는 비운 고지 전문을 다시 채우지 않는다", () => {
    const state = initialState(siteFixture({ notice_full: "" }));

    expect(reduce(state, { type: "edit", patch: { intro: "새 글" } }).form.notice_full).toBe("");
  });

  test("켜면서 고지 전문을 함께 고쳤으면 그 글을 따른다", () => {
    const state = reduce(off(""), {
      type: "edit",
      patch: { portal_enabled: true, notice_full: "함께 쓴 글" },
    });

    expect(state.form.notice_full).toBe("함께 쓴 글");
  });

  test("껐다가 다시 켜면 그 사이 비운 고지 전문에 처음 값이 들어간다", () => {
    const first = initialState(siteFixture());
    const cleared = reduce(first, { type: "edit", patch: { notice_full: "" } });
    const turnedOff = reduce(cleared, { type: "edit", patch: { portal_enabled: false } });

    expect(reduce(turnedOff, on).form.notice_full).toBe(newSiteForm().notice_full);
  });
});

describe("칸을 고치면", () => {
  test("고친 칸만 바뀐 칸이 되고 값은 저장한 값과 따로 든다", () => {
    const state = reduce(start(), { type: "edit", patch: { intro: "밤에도 답합니다." } });
    expect(state.form.intro).toBe("밤에도 답합니다.");
    expect(state.saved.intro).toBe("주문, 배송, 환불을 물어보세요.");
    expect([...changedOf(state)]).toEqual(["intro"]);
  });

  test("저장한 직후의 안내가 사라진다", () => {
    const saved = reduce(start(), { type: "saved", site: siteFixture({ save_number: "8" }) });
    expect(saved.justSaved).toBe(true);
    expect(reduce(saved, { type: "edit", patch: { intro: "새 글" } }).justSaved).toBe(false);
  });
});

describe("되돌리기는", () => {
  test("모든 칸을 마지막으로 저장한 값으로 돌려놓는다", () => {
    const edited = reduce(start(), { type: "edit", patch: { intro: "새 글", theme: "jacho" } });
    const reverted = reduce(edited, { type: "revert" });
    expect(reverted.form).toEqual(reverted.saved);
    expect(changedOf(reverted).size).toBe(0);
  });

  test("고른 탭은 그대로 둔다", () => {
    const state = reduce(start(), { type: "select-tab", tab: "look" });
    const edited = reduce(state, { type: "edit", patch: { theme: "jacho" } });
    expect(reduce(edited, { type: "revert" }).tab).toBe("look");
  });
});

describe("저장을 보내는 동안에는", () => {
  const sending = () =>
    reduce(reduce(start(), { type: "edit", patch: { intro: "보내는 글" } }), {
      type: "save-started",
    });

  test("칸의 값이 바뀌지 않는다", () => {
    const state = reduce(sending(), { type: "edit", patch: { intro: "그사이 고친 글" } });
    expect(state.form.intro).toBe("보내는 글");
  });

  test("되돌리기도 듣지 않는다", () => {
    const state = reduce(sending(), { type: "revert" });
    expect(state.form.intro).toBe("보내는 글");
  });

  test("탭은 옮길 수 있다", () => {
    expect(reduce(sending(), { type: "select-tab", tab: "notice" }).tab).toBe("notice");
  });
});

describe("저장이 되었다는 답이 오면", () => {
  test("서버가 돌려준 값으로 기준선과 양식을 다시 채운다", () => {
    const sending = reduce(reduce(start(), { type: "edit", patch: { intro: " 공백이 있다 " } }), {
      type: "save-started",
    });
    const state = reduce(sending, {
      type: "saved",
      site: siteFixture({
        intro: "공백이 있다",
        save_number: "8",
        last_changed_at: "2026-11-16T11:05:00",
        last_changed_by: "kim.dev",
      }),
    });
    expect(state.form.intro).toBe("공백이 있다");
    expect(state.saved.intro).toBe("공백이 있다");
    expect(state.saveNumber).toBe("8");
    expect(state.saving).toBe(false);
    expect(state.justSaved).toBe(true);
    expect(state.lastChangedAt).toBe("2026-11-16T11:05:00");
    expect(state.lastChangedBy).toBe("kim.dev");
    expect(changedOf(state).size).toBe(0);
  });

  test("고른 탭이 그대로다", () => {
    const state = reduce(reduce(start(), { type: "select-tab", tab: "login" }), {
      type: "saved",
      site: siteFixture(),
    });
    expect(state.tab).toBe("login");
  });
});

describe("저장되지 못했다는 답이 오면", () => {
  const sending = () =>
    reduce(reduce(start(), { type: "edit", patch: { intro: "고친 글" } }), {
      type: "save-started",
    });

  test("칸이 풀리고 고친 값은 그대로 남는다", () => {
    const state = reduce(sending(), { type: "not-saved", outcome: { kind: "failed" } });
    expect(state.saving).toBe(false);
    expect(state.form.intro).toBe("고친 글");
    expect(state.justSaved).toBe(false);
    expect(changedOf(state).size).toBe(1);
  });

  test("요청 실패, 저장 번호가 다름, 로그인이 끝남은 저장 띠의 글만 정하고 칸의 오류는 만들지 않는다", () => {
    for (const kind of ["failed", "conflict", "signed-out"] as const) {
      const state = reduce(sending(), { type: "not-saved", outcome: { kind } });
      expect(state.notice).toBe(kind);
      expect(errorCount(state.errors)).toBe(0);
      expect(state.focus).toBeNull();
      expect(state.tab).toBe("basic");
    }
  });

  test("칸이 거절됐으면 그 칸의 오류를 세우고 첫 오류의 탭을 고르고 그 칸에 포커스를 요청한다", () => {
    const outcome = rejectedOf([
      { field: "body.tab_title", reason: "too_long", site: null, message: "x" },
      { field: "body.login_url", reason: "not_url", site: null, message: "x" },
    ]);
    const state = reduce(sending(), { type: "not-saved", outcome });
    expect(state.notice).toBe("rejected");
    expect(state.errors.fields.get("login_url")).toBe("https://로 시작하는 완전한 주소를 넣는다.");
    expect(state.errors.fields.get("tab_title")).toBe("100자까지 적을 수 있다.");
    expect(state.tab).toBe("login");
    expect(state.focus).toEqual({ kind: "field", field: "login_url" });
    expect(state.saving).toBe(false);
    expect(state.form.intro).toBe("고친 글");
  });

  test("화면이 글을 정하지 못하는 거절은 요청 실패로 읽는다", () => {
    const outcome = rejectedOf([
      { field: "body.theme", reason: "malformed", site: null, message: "x" },
    ]);
    expect(outcome).toEqual({ kind: "failed" });
  });
});

describe("저장 띠와 칸의 오류는", () => {
  const rejected = (): EditorState => {
    const outcome = rejectedOf([
      { field: "body.agent", reason: "required", site: null, message: "x" },
      { field: "body.intro", reason: "too_long", site: null, message: "x" },
    ]);
    const edited = reduce(start(), { type: "edit", patch: { agent: "", intro: "고친 글" } });
    return reduce(reduce(edited, { type: "save-started" }), { type: "not-saved", outcome });
  };

  test("그 칸의 값을 고치면 그 칸의 오류만 사라진다", () => {
    const state = reduce(rejected(), { type: "edit", patch: { agent: "새 이름" } });
    expect([...state.errors.fields.keys()]).toEqual(["intro"]);
    expect(state.notice).toBe("rejected");
  });

  test("마지막 오류가 사라지면 저장 띠의 거절 글도 거둔다", () => {
    const fixed = reduce(reduce(rejected(), { type: "edit", patch: { agent: "새 이름" } }), {
      type: "edit",
      patch: { intro: "짧은 글" },
    });
    expect(errorCount(fixed.errors)).toBe(0);
    expect(fixed.notice).toBeNull();
  });

  test("다른 계정이 먼저 고쳤다는 글은 값을 고쳐도 남는다", () => {
    const conflict = reduce(reduce(start(), { type: "edit", patch: { intro: "고친 글" } }), {
      type: "not-saved",
      outcome: { kind: "conflict" },
    });
    expect(reduce(conflict, { type: "edit", patch: { intro: "또 고침" } }).notice).toBe("conflict");
  });

  test("저장을 다시 시작하면 거둔다. 칸의 오류는 새 답이 올 때까지 남는다", () => {
    const state = reduce(rejected(), { type: "save-started" });
    expect(state.notice).toBeNull();
    expect(errorCount(state.errors)).toBe(2);
  });

  test("되돌리기로 모두 사라진다", () => {
    const state = reduce(rejected(), { type: "revert" });
    expect(state.notice).toBeNull();
    expect(errorCount(state.errors)).toBe(0);
    expect(state.focus).toBeNull();
  });

  test("저장이 되면 모두 사라진다", () => {
    const state = reduce(rejected(), { type: "saved", site: siteFixture({ save_number: "8" }) });
    expect(state.notice).toBeNull();
    expect(errorCount(state.errors)).toBe(0);
  });

  test("포커스를 옮기고 나면 요청한 것을 거둔다", () => {
    expect(reduce(rejected(), { type: "focus-handled" }).focus).toBeNull();
  });
});

describe("주소 칸을 떠날 때의 검사는", () => {
  test("어긋나면 그 칸의 오류를 세우되 저장 띠는 바꾸지 않고 탭도 옮기지 않는다", () => {
    const state = reduce(start(), {
      type: "address-checked",
      field: "contact_url",
      problem: "not_url",
    });
    expect(state.errors.fields.get("contact_url")).toBe(
      "https://로 시작하는 완전한 주소를 넣는다.",
    );
    expect(state.notice).toBeNull();
    expect(state.focus).toBeNull();
    expect(state.tab).toBe("basic");
  });

  test("너무 길면 주소인 칸의 상한을 싣는다", () => {
    const state = reduce(start(), {
      type: "address-checked",
      field: "login_url",
      problem: "too_long",
    });
    expect(state.errors.fields.get("login_url")).toBe("2,000자까지 적을 수 있다.");
  });

  test("맞으면 아무것도 바꾸지 않는다", () => {
    const state = start();
    expect(reduce(state, { type: "address-checked", field: "contact_url", problem: null })).toBe(
      state,
    );
  });

  test("칸을 고치면 오류가 사라진다", () => {
    const wrong = reduce(start(), {
      type: "address-checked",
      field: "contact_url",
      problem: "not_url",
    });
    const state = reduce(wrong, { type: "edit", patch: { contact_url: "https://a.example/" } });
    expect(errorCount(state.errors)).toBe(0);
  });
});
