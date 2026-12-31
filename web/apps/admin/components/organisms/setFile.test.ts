// 평가 세트 파일을 읽지 못한 까닭과, 틀린 줄에서 서버가 준 칸의 경로를 화면의 말로 옮기는 것(answer-eval 티켓 17).

import { describe, expect, test, vi } from "vitest";
import { fieldLabel, NOT_UTF8, readFileText, UNREADABLE } from "./setFile";

describe("파일 읽기", () => {
  test("파일을 읽지 못하면 UTF-8 이 아닌 탓으로 알리지 않는다", async () => {
    const file = new File(["{}"], "public-docs.jsonl");
    vi.spyOn(file, "arrayBuffer").mockRejectedValue(
      new DOMException("읽을 수 없다", "NotReadableError"),
    );

    expect(await readFileText(file)).toEqual({ kind: "unsent", reason: UNREADABLE });
  });

  test("UTF-8 이 아닌 글은 그렇게 알린다", async () => {
    const file = new File([new Uint8Array([0xc7, 0xd1])], "public-docs.jsonl");

    expect(await readFileText(file)).toEqual({ kind: "unsent", reason: NOT_UTF8 });
  });
});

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
