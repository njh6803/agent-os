import { expect, test } from "vitest";
import { assertColumns } from "./widget-admin.ts";

test("표의 칸 이름으로 쓸 수 있는 열쇠는 지난다", () => {
  expect(() => {
    assertColumns({ agent: "echo", example_questions: ["질문"], hide_mode_switch: true });
  }).not.toThrow();
});

test("SQL 글을 깨는 칸 이름은 거부한다", () => {
  for (const column of ["agent) VALUES (1); --", "Agent", "agent-name", "1agent", "", "agent "]) {
    expect(() => {
      assertColumns({ [column]: "x" });
    }).toThrow("칸 이름이 올바르지 않다");
  }
});
