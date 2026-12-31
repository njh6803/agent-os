// 마크다운 부품의 "아직 덜 온 글" 방식(answer-streaming 명세 "덜 온 모양을 감추는 규칙", ADR 0075). `stage="arriving"` 이면
// 원문의 뒤를 잘라 두고, 글의 맨 끝에 붙은 주소는 링크로 만들지 않는다. 바깥 행동만 본다. 그린 DOM 의 보이는 글과 누를 수
// 있는 링크의 주소, 굵게나 표 같은 요소의 유무다. 감추는 함수(`markdown/settled.ts`)의 안쪽 상태는 단언하지 않는다.
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markdown, MarkdownText } from "./Markdown";

/** 화면에 보이는 글. 화면 읽기 프로그램만 읽는 글("(새 탭에서 열림)")은 뺀다. 블록 사이는 빈칸 없이 붙는다. */
function shown(input: string): string {
  return read(input).text;
}

function read(input: string): {
  readonly text: string;
  readonly links: readonly string[];
  readonly root: HTMLElement;
} {
  const { container: root } = render(<Markdown text={input} stage="arriving" />);
  return {
    text: root.textContent.replaceAll("(새 탭에서 열림)", "").replaceAll("\n", ""),
    links: [...root.querySelectorAll("a")].map((anchor) => anchor.getAttribute("href") ?? ""),
    root,
  };
}

/** 입력마다 보이는 글을 낸다. 표의 줄 하나를 한 번에 읽게 하려는 것이다. */
function each(inputs: readonly string[]): string[] {
  return inputs.map((input) => shown(input));
}

describe("표의 첫째 줄: 줄 머리의 표시만 있으면 그 줄을 감춘다", () => {
  it("제목, 글머리, 번호, 인용, 문장 끝 번호, 문단 아래의 가로줄의 표시는 내용이 오기 전에는 보이지 않는다", () => {
    expect(each(["앞 문단\n\n## ", "앞 문단\n\n- ", "1.", "> ", "[1]", "앞 문단\n---"])).toEqual([
      "앞 문단",
      "앞 문단",
      "",
      "",
      "",
      "앞 문단",
    ]);
  });

  it("내용이 한 글자 오면 보인다", () => {
    const heading = read("## 제");
    expect([heading.text, heading.root.querySelector("h3")?.textContent]).toEqual(["제", "제"]);
    expect(read("- 가").root.querySelector("li")?.textContent).toBe("가");
  });

  it("목록이나 인용의 첫 글자부터 감추면 빈 글머리표와 빈 인용도 남기지 않는다", () => {
    const empties = ["- *부가세 별도\n", "- **꼭 확인\n", "1. *1인 기준\n", "> *부가세 별도\n"].map(
      (input) => read(input).root.querySelector("li, blockquote")?.outerHTML ?? "없음",
    );
    expect(empties).toEqual(["없음", "없음", "없음", "없음"]);
    expect(read("- 항목\n- *부가세 별도\n").root.querySelectorAll("li")).toHaveLength(1);
  });
});

describe("표의 둘째 줄: 코드 블록을 여는 줄과 닫는 줄", () => {
  it("여는 줄은 안의 첫 글자가 올 때까지 보이지 않는다", () => {
    expect(shown("설치:\n\n```bash")).toBe("설치:");
    expect(read("설치:\n\n```bash").root.querySelector("pre")).toBeNull();
    expect(read("설치:\n\n```bash\nl").root.querySelector("pre")?.textContent).toBe("l\n");
  });

  it("닫는 줄은 줄이 바뀔 때까지 보이지 않고, 블록 안의 글은 온 대로 보인다", () => {
    const writing = read("```\nls **-l\n``");
    expect(writing.root.querySelector("pre")?.textContent).toBe("ls **-l\n");
    expect(writing.text).toBe("ls **-l");
  });
});

describe("표의 셋째 줄: 세로줄로 시작하는 줄", () => {
  it("다음 줄이 칸 수가 같은 구분 줄로 다 오기 전에는 보이지 않는다", () => {
    expect(each(["| 기간 | 급여", "| 기간 | 급여 |\n| --- |"])).toEqual(["", ""]);
  });

  it("구분 줄이 다 오면 표로 보인다", () => {
    const table = read("| 기간 | 급여 |\n| --- | --- |\n");
    expect(table.root.querySelectorAll("th")).toHaveLength(2);
  });

  it("표가 아닌 것이 분명해지면 글자로 보인다", () => {
    expect(shown("| 그냥 쓴 줄\n다음 줄")).toBe("| 그냥 쓴 줄다음 줄");
  });
});

describe('표의 넷째 줄: "출처" 표지', () => {
  it("다음 줄에 내용이 한 글자 올 때까지 보이지 않는다", () => {
    expect(each(["답입니다.\n\n출처", "답입니다.\n\n출처\n1."])).toEqual([
      "답입니다.",
      "답입니다.",
    ]);
    expect(shown("답입니다.\n\n출처\n1. 규")).toBe("답입니다.출처규");
  });
});

describe("표의 다섯째 줄: 주소를 뒤에 적는 링크의 정의", () => {
  it("줄이 바뀔 때까지 보이지 않는다", () => {
    expect(shown("본문\n\n[r]: https://www.example.co")).toBe("본문");
  });

  it("주소가 다음 줄에 오는 정의와 이름에 대괄호가 든 정의도 덜 온 주소가 눌리지 않는다", () => {
    const writing = [
      "[공식][r]\n\n[r]:\nhttps://www.example.co",
      "[공식][r]\n\n> [r]:\n> https://www.example.co",
      "[공식][a\\]b]\n\n[a\\]b]: https://www.example.co",
    ];
    expect(writing.map((input) => read(input).links)).toEqual([[], [], []]);
    expect(shown("본문\n\n[r]:\n")).toBe("본문");
  });

  it("줄이 바뀌면 다음 줄에 온 주소로 링크가 된다", () => {
    expect(read("[공식][r]\n\n[r]:\nhttps://www.example.co.kr\n").links).toEqual([
      "https://www.example.co.kr/",
    ]);
  });
});

describe("표의 여섯째 줄: 여는 별표, 취소선의 물결표 둘, 역따옴표", () => {
  it("짝이 오기 전에는 그 기호부터 끝까지 감춘다", () => {
    expect(
      each(["이것은 **중요", "이것은 *기울", "정가 ~~189,0", "명령 `npm ins", "**닫는 별표 하나*"]),
    ).toEqual(["이것은", "이것은", "정가", "명령", ""]);
  });

  it("짝이 오면 꾸밈이 보인다", () => {
    expect(read("이것은 **중요**").root.querySelector("strong")?.textContent).toBe("중요");
    expect(read("명령 `npm`").root.querySelector("code")?.textContent).toBe("npm");
  });

  it("짝이 오지 않은 채 문단이 끝나면 감췄던 글을 글자 그대로 보인다", () => {
    expect(shown("**미완성\n\n다음 문단")).toBe("**미완성다음 문단");
  });

  it("표의 칸과 제목에서도 그 안에서만 기다린다", () => {
    expect(shown("| a | b |\n| - | - |\n| **다 | 온")).toBe("ab**다온");
    expect(shown("## 제목 **하나")).toBe("제목");
  });
});

describe("표의 일곱째 줄: 여는 대괄호", () => {
  it("닫는 대괄호 다음의 글자가 오기 전에는 감춘다", () => {
    expect(each(["절차는 [안내", "절차는 [안내]", "번호 [1]"])).toEqual([
      "절차는",
      "절차는",
      "번호",
    ]);
    expect(shown("절차는 [안내] 뒤")).toBe("절차는 [안내] 뒤");
  });

  it("뒤에 여는 괄호가 오면 주소를 닫는 괄호까지 기다리고, 다 오면 링크가 된다", () => {
    const writing = read("절차는 [안내](https://www.ei.go");
    expect([writing.text, writing.links]).toEqual(["절차는", []]);
    const done = read("절차는 [안내](https://www.ei.go.kr/a)");
    expect([done.text, done.links]).toEqual(["절차는 안내", ["https://www.ei.go.kr/a"]]);
  });
});

describe("표의 여덟째 줄: 여는 꺾쇠", () => {
  it("닫는 꺾쇠가 올 때까지 감춘다", () => {
    expect(shown("주소 <https://www.example")).toBe("주소");
    expect(read("주소 <https://www.example.co.kr>").links).toEqual(["https://www.example.co.kr/"]);
  });

  it("주소도 태그도 될 수 없는 글자가 오면 바로 글자로 보인다", () => {
    expect(shown("a < b")).toBe("a < b");
  });
});

describe("표의 아홉째 줄: 맨 끝의 역슬래시, 느낌표, `&` 로 시작한 문자 참조", () => {
  it("다음 글자가 와서 무엇인지 정해질 때까지 감춘다", () => {
    expect(each(["끝\\", "느낌표!", "회사 A &am"])).toEqual(["끝", "느낌표", "회사 A"]);
    expect(each(["끝\\!", "느낌표! 뒤", "A &amp; B"])).toEqual(["끝!", "느낌표! 뒤", "A & B"]);
  });
});

describe("기다리지 않는 기호", () => {
  it.each([
    ["밑줄", "a_b 는 _밑"],
    ["물결표 하나", "1~3개월"],
    ["글자나 숫자 바로 뒤의 별표 하나", "2*3 은 가*나"],
    ["숫자 사이의 별표 둘", "2**3"],
    ["바로 뒤가 공백인 별표", "5 * "],
    ["바로 뒤가 닫는 괄호인 별표", "(*)"],
    ["바로 뒤가 마침표인 별표", "파일은 *.txt"],
  ])("%s는 온 대로 보인다", (_, input) => {
    expect(shown(input)).toBe(input.trimEnd());
  });

  it("맨 끝의 별표 하나와 물결표 하나는 둘이 될 수 있어 다음 글자까지 기다린다", () => {
    expect(each(["가*", "가*나", "약 3~", "약 3~4"])).toEqual(["가", "가*나", "약 3", "약 3~4"]);
  });
});

describe("대괄호나 꺾쇠 없이 쓴 주소는 감추지 않고 글자로 보인다", () => {
  it("글의 맨 끝에 붙어 있으면 누를 수 없다", () => {
    const writing = read("신청은 https://www.example.co");
    expect([writing.text, writing.links]).toEqual(["신청은 https://www.example.co", []]);
    expect(read("신청은 www.example.co").links).toEqual([]);
    expect(read("**굵게** 신청은 https://www.example.co").links).toEqual([]);
  });

  it("뒤에 공백이나 줄바꿈이 오면 누를 수 있다", () => {
    expect(read("신청은 https://www.example.co.kr 에서").links).toEqual([
      "https://www.example.co.kr/",
    ]);
    expect(read("https://www.example.co.kr\n다음").links).toEqual(["https://www.example.co.kr/"]);
  });

  it("닫는 괄호는 끝으로 보지 않는다", () => {
    expect(read("안내(https://www.example.co.kr/refund)").links).toEqual([]);
    expect(read("안내(https://www.example.co.kr/refund) 에서").links).toEqual([
      "https://www.example.co.kr/refund",
    ]);
  });

  it("문자 참조나 이스케이프가 든 덜 온 주소도 누를 수 없다", () => {
    expect(read("https&#58;//www.example.co").links).toEqual([]);
    expect(read("https://www.example.co/a\\_b").links).toEqual([]);
  });

  it("덜 온 글이 아니면 지금처럼 맨 끝의 주소도 링크다", () => {
    const { container } = render(<Markdown text="신청은 https://www.example.co.kr" />);
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://www.example.co.kr/");
  });
});

describe("고르지 않으면 지금과 똑같이 그린다", () => {
  it("닫히지 않은 기호와 맨 끝의 느낌표가 그대로 보인다", () => {
    const { container } = render(<Markdown text="**환불! &am" />);
    expect(container.textContent).toBe("**환불! &am");
  });
});

describe("글자만 내는 갈래(MarkdownText)", () => {
  it("같은 방식으로 덜 온 끝을 감춘다", () => {
    const { container } = render(<MarkdownText text="**환불**은 **결제" stage="arriving" />);
    expect(container.textContent).toBe("환불은");
  });
});
