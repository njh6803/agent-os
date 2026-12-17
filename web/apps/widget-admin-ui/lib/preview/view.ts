// 미리보기가 쥐는 값(portal-admin 티켓 11). 운영자가 고른 보는 상태와 밝기 단추의 위치다. 순수 함수라 화면 없이 시험한다.
//
// 밝기 단추는 미리보기의 위젯만 바꾼다. 위젯 관리 화면 자신의 밝기와 무관하다. 화면을 열 때의 값은 양식의 처음 밝기가 "밝게"나
// "어둡게"면 그 값이고 "기기 설정을 따른다"면 "밝게"다. 운영자가 양식의 처음 밝기를 고치면 단추도 그 값으로 옮겨 간다. 그래서
// 보는 값은 어느 처음 밝기를 보고 정했는지(`mode`)를 함께 들고, 지금 양식의 값과 다를 때만 단추를 옮긴다. 운영자가 단추로 고른
// 밝기는 처음 밝기가 그대로인 동안 지켜진다.

import type { ModeChoice } from "../site-form/form";
import type { PreviewChoice, PreviewStateKey } from "./screen";

export interface PreviewView extends PreviewChoice {
  /** 이 밝기를 정할 때 본 양식의 처음 밝기. */
  readonly mode: ModeChoice;
}

/** 양식의 처음 밝기가 가리키는 단추의 위치. 기기 설정을 따른다면 밝게다. */
function darkOf(mode: ModeChoice): boolean {
  return mode === "dark";
}

export function initialView(mode: ModeChoice): PreviewView {
  return { mode, dark: darkOf(mode), state: "first" };
}

/** 밝기 단추를 눌렀다. 보는 상태는 건드리지 않는다. */
export function chooseBrightness(view: PreviewView, brightness: "light" | "dark"): PreviewView {
  return { ...view, dark: brightness === "dark" };
}

export function chooseState(view: PreviewView, state: PreviewStateKey): PreviewView {
  return { ...view, state };
}

/** 양식의 처음 밝기가 바뀌었으면 단추를 그 값으로 옮기고, 그대로면 같은 값을 돌려준다. 보는 상태는 건드리지 않는다. */
export function followMode(view: PreviewView, mode: ModeChoice): PreviewView {
  return view.mode === mode ? view : { ...view, mode, dark: darkOf(mode) };
}
