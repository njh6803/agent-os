// 지나간 답은 조각이 와도 다시 그려지지 않는다(answer-streaming 명세 "지나간 답은 다시 그리지 않는다"). 다시 그리면 긴 대화에서
// 조각마다 모든 답을 다시 읽어 느린 기기의 화면이 멈춘다. 마크다운을 읽는 라이브러리를 몇 번 불렀는지로 본다.
import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { Markdown } from "./Markdown";

const read = vi.fn<(text: string) => void>();

vi.mock("react-markdown", async (original) => {
  const actual = await original<typeof import("react-markdown")>();
  return {
    ...actual,
    default: (options: ComponentProps<typeof actual.default>) => {
      read(String(options.children));
      return actual.default(options);
    },
  };
});

function Talk({ past, writing }: { readonly past: string; readonly writing: string }) {
  return (
    <>
      <Markdown text={past} />
      <Markdown text={writing} />
    </>
  );
}

describe("글이 바뀌지 않은 마크다운", () => {
  it("부모가 다시 그려져도 다시 읽지 않고, 글이 바뀐 것만 다시 읽는다", () => {
    const view = render(<Talk past="**지난 답**" writing="쓰고" />);
    read.mockClear();
    view.rerender(<Talk past="**지난 답**" writing="쓰고 있는" />);
    view.rerender(<Talk past="**지난 답**" writing="쓰고 있는 글" />);
    expect(read.mock.calls.map(([text]) => text)).toEqual(["쓰고 있는", "쓰고 있는 글"]);
  });
});
