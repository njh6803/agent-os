// 사이트 화면의 양식 상태를 바꾸는 규칙(portal-admin 티켓 07). 순수 함수라 화면 없이 본다.

import { describe, expect, test } from "vitest";
import { siteFixture } from "../../testing/site";
import { changedOf, initialState, reduce } from "./state";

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
  test("칸이 풀리고 고친 값은 그대로 남는다", () => {
    const sending = reduce(reduce(start(), { type: "edit", patch: { intro: "고친 글" } }), {
      type: "save-started",
    });
    const state = reduce(sending, { type: "not-saved" });
    expect(state.saving).toBe(false);
    expect(state.form.intro).toBe("고친 글");
    expect(state.justSaved).toBe(false);
    expect(changedOf(state).size).toBe(1);
  });
});
