import { describe, expect, test } from "vitest";
import { chooseBrightness, chooseState, followMode, initialView } from "./view";

describe("처음 값", () => {
  test("양식의 처음 밝기가 어둡게면 어둡게로 연다", () => {
    expect(initialView("dark")).toEqual({ mode: "dark", dark: true, state: "first" });
  });

  test("양식의 처음 밝기가 밝게면 밝게로 연다", () => {
    expect(initialView("light").dark).toBe(false);
  });

  test("기기 설정을 따른다면 밝게로 연다", () => {
    expect(initialView("device").dark).toBe(false);
  });
});

describe("밝기 단추", () => {
  test("고른 밝기가 남고 보는 상태는 그대로다", () => {
    const view = chooseState(initialView("light"), "expired");

    expect(chooseBrightness(view, "dark")).toEqual({ mode: "light", dark: true, state: "expired" });
  });
});

describe("보는 상태", () => {
  test("고른 상태가 남고 밝기는 그대로다", () => {
    const view = chooseBrightness(initialView("light"), "dark");

    expect(chooseState(view, "signed-in")).toEqual({
      mode: "light",
      dark: true,
      state: "signed-in",
    });
  });
});

describe("양식의 처음 밝기를 고치면", () => {
  test("밝기 단추가 그 값으로 옮겨 가고 보는 상태는 그대로다", () => {
    const view = chooseState(initialView("light"), "conversation");

    expect(followMode(view, "dark")).toEqual({ mode: "dark", dark: true, state: "conversation" });
  });

  test("기기 설정을 따른다로 고치면 밝게로 옮겨 간다", () => {
    const view = chooseBrightness(initialView("dark"), "dark");

    expect(followMode(view, "device")).toEqual({ mode: "device", dark: false, state: "first" });
  });

  test("처음 밝기가 그대로면 운영자가 단추로 고른 밝기를 지키고 같은 값을 돌려준다", () => {
    const view = chooseBrightness(initialView("light"), "dark");

    expect(followMode(view, "light")).toBe(view);
  });
});
