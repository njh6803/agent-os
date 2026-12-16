// 예시 질문 거르기(widget-login-state 명세 "예시 질문"). 위젯 설정의 예시 질문은 앞의 넷까지 그린다. 글이 비었거나, 100자를
// 넘거나, 요청 글자 수 상한(값 파일의 `requestChars`. 위젯이 보내기 전에 거는 상한과 같다)을 넘는 질문은 그리지 않고 항목의
// 이름을 든 글을 남긴다. 잘라서 그리지 않는다. 잘린 글이 질문으로 보내지기 때문이다. 질문의 글은 그 글에 싣지 않는다.
//
// - 앞의 넷은 목록의 앞 네 칸이다. 그 가운데 거른 것이 있어도 다섯째 이후로 채우지 않는다. 다섯째 이후의 질문에도 글 하나씩 남긴다.
// - 글자 수는 입력창과 같은 셈(`charCount`, 코드 포인트)이다.

import { charCount } from "./chars";

/** 한 번에 그리는 예시 질문의 수. */
export const MAX_EXAMPLES = 4;

/** 예시 질문 하나의 글자 수 상한(코드 포인트). */
export const MAX_EXAMPLE_CHARS = 100;

/** 예시 질문을 보이는 모양. 위젯 설정의 답(`example_questions_style`)이 고르고, 없으면 기본값(세로 목록)이다. */
export const EXAMPLE_STYLES = ["list", "pills", "band"] as const;

export type ExampleStyle = (typeof EXAMPLE_STYLES)[number];

/** 세로 목록(첫 화면 안내 아래), 감기는 알약(첫 화면 안내 아래), 입력창 위 띠. */
export const DEFAULT_EXAMPLE_STYLE: ExampleStyle = "list";

export interface SelectedExamples {
  /** 그릴 질문. 목록의 차례 그대로다. */
  readonly shown: readonly string[];
  /** 그리지 않은 질문마다 글 하나. 받는 쪽이 console.error 로 남긴다. */
  readonly problems: readonly string[];
}

export function selectExamples(
  questions: readonly string[],
  requestChars: number,
): SelectedExamples {
  const shown: string[] = [];
  const problems: string[] = [];
  const limit = Math.min(MAX_EXAMPLE_CHARS, requestChars);
  questions.forEach((question, index) => {
    const place = `${String(index + 1)}번째 질문`;
    if (index >= MAX_EXAMPLES) {
      problems.push(
        `위젯 설정 example_questions: ${place}은 앞의 ${String(MAX_EXAMPLES)}개를 넘어 그리지 않는다`,
      );
    } else if (question.trim() === "") {
      problems.push(`위젯 설정 example_questions: ${place}의 글이 비어 그리지 않는다`);
    } else if (charCount(question) > limit) {
      problems.push(
        `위젯 설정 example_questions: ${place}이 ${String(limit)}자를 넘어 그리지 않는다`,
      );
    } else {
      shown.push(question);
    }
  });
  return { shown, problems };
}
