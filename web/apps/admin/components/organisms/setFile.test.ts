// 평가 세트 파일의 틀린 줄에서 서버가 준 칸의 경로를 화면의 말로 옮기는 것(answer-eval 티켓 17).

import { describe, expect, test } from "vitest";
import { fieldLabel } from "./setFile";

describe("틀린 줄의 칸 이름", () => {
  test.each([
    [null, "줄 전체"],
    ["id", "항목 번호"],
    ["evidence", "문서 근거"],
    ["evidence.0", "문서 근거 1"],
    ["evidence.1.passage", "문서 근거 2의 구절"],
    ["tools.forbidden.0", "부르면 안 되는 도구"],
    ["phrases.required", "들어 있어야 하는 말"],
    ["settings.judging_instructions", "판정 지시문"],
    ["settings.reading", "읽는 법"],
    ["settings.reading.source_line", "읽는 법의 답의 출처 줄 모양"],
  ])("%s 는 %s 다", (field, label) => {
    expect(fieldLabel(field)).toBe(label);
  });

  test.each([
    ["evidnce", "evidnce"],
    ["evidence.0.documnet", "문서 근거 1의 documnet"],
    ["settings.reading.tol", "읽는 법의 tol"],
    ["tools.requird", "tools.requird"],
    ["settings.redaing", "settings.redaing"],
  ])("잘못 적은 칸 %s 는 적은 이름이 남는다", (field, label) => {
    expect(fieldLabel(field)).toBe(label);
  });
});
