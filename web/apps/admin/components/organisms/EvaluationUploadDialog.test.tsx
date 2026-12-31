// 올리기 창이 저장 요청의 실패와 저장 뒤 처리기의 예외를 가르는지 본다(answer-eval 티켓 17). 화면의 처리기는 던지지 않아, 던지는
// 처리기를 넣은 창으로 잰다. 창의 다른 행동은 페이지 시험(pages/EvalsPage.upload.test)과 스토리가 본다.

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { checkedFile } from "../../testing/evaluationSets";
import { EvaluationUploadDialog } from "./EvaluationUploadDialog";

/**
 * 처리되지 않은 거절을 시험이 받아 둔다. jsdom 에서는 `window` 의 이벤트가 아니라 Node 프로세스로 나온다. 청취자가 하나 더
 * 있으면 vitest 는 그 거절을 실패로 세지 않는다(vitest 5.0.2 설치본의 코드를 읽었다).
 */
async function collectingRejections(run: (rejected: unknown[]) => Promise<void>): Promise<void> {
  const rejected: unknown[] = [];
  const collect = (reason: unknown) => {
    rejected.push(reason);
  };
  process.on("unhandledRejection", collect);
  try {
    await run(rejected);
  } finally {
    process.off("unhandledRejection", collect);
  }
}

test("저장한 뒤의 처리기가 던져도 저장하지 못했다고 알리지 않는다", async () => {
  const broken = new Error("창을 닫지 못했다");
  await collectingRejections(async (rejected) => {
    render(
      <EvaluationUploadDialog
        sets={[]}
        actions={{
          check: () => Promise.resolve(checkedFile()),
          save: () => Promise.resolve(),
        }}
        onSaved={() => {
          throw broken;
        }}
        onClose={() => {}}
        preview={{ fileName: "public-docs.jsonl", checked: checkedFile() }}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: "이름" }), "공개 문서 질문");

    await user.click(screen.getByRole("button", { name: "저장" }));

    await waitFor(() => {
      expect(rejected).toEqual([broken]);
    });
    expect(screen.queryByText("평가 세트를 저장하지 못했다")).toBeNull();
  });
});
