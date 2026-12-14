// 예시 질문의 묶음(widget-login-state 명세 "예시 질문", 디자인 ch-examples-1·2·3). 위젯 설정에 운영자가 등록한 질문이 단추로
// 서고, 누르면 그 글이 질문으로 보내진다. 디자인 시스템의 버튼은 높이가 정해져 줄을 바꾸지 못해 쓰지 못하고, 브라우저 기본
// button 에 쓰임새 토큰을 입힌 위젯 앱의 부품이다.
//
// - 이름 "예시 질문"의 묶음(`role="group"`)이다. 보이는 제목은 없다.
// - 단추는 글을 줄이지 않고 단추 안에서 줄을 바꾼다. 강조색으로 칠하지 않고 포인터를 올리면 `bg-bg-hover` 를 겹친다.
// - 모양이 셋이다. 세로 목록(`list`)은 대화 자리 폭을 채우는 테두리 단추가 세로로 쌓인다. 감기는 알약(`pills`)은 작은 글자의
//   둥근 단추가 가운데부터 감겨 선다. 입력창 위 띠(`band`)는 같은 알약이 입력창 위의 띠 안에 왼쪽부터 감겨 서고 위 테두리를
//   둔다. 어느 모양이 어디에 서는지는 부르는 쪽이 정한다(pages/WidgetScreen).
import type { ExampleStyle } from "../../lib/examples";

export interface ExampleQuestionsProps {
  readonly questions: readonly string[];
  readonly style: ExampleStyle;
  /** 눌린 질문의 글. */
  readonly onAsk: (question: string) => void;
}

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

const BUTTON = {
  list: `block w-full cursor-pointer rounded-m border border-border bg-transparent px-3 py-2 text-left text-body text-text wrap-anywhere hover:bg-bg-hover ${FOCUS}`,
  pills: `inline-block min-h-6 max-w-full cursor-pointer rounded-full border border-border bg-transparent px-3 py-1 text-center text-small text-text wrap-anywhere hover:bg-bg-hover ${FOCUS}`,
  band: `inline-block min-h-6 max-w-full cursor-pointer rounded-full border border-border bg-transparent px-3 py-1 text-center text-small text-text wrap-anywhere hover:bg-bg-hover ${FOCUS}`,
} satisfies Record<ExampleStyle, string>;

const GROUP = {
  list: "flex flex-col gap-2",
  pills: "flex flex-wrap justify-center gap-2",
  band: "flex shrink-0 flex-wrap gap-2 border-t border-border px-4 py-2",
} satisfies Record<ExampleStyle, string>;

export function ExampleQuestions({ questions, style, onAsk }: ExampleQuestionsProps) {
  return (
    <div role="group" aria-label="예시 질문" className={GROUP[style]}>
      {questions.map((question, index) => (
        // 질문은 목록이 바뀌면 통째로 바뀌고 자리가 곧 이름이다.
        <button
          key={index}
          type="button"
          className={BUTTON[style]}
          onClick={() => {
            onAsk(question);
          }}
        >
          {question}
        </button>
      ))}
    </div>
  );
}
