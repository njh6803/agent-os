// 판정 화면의 가운데 열(answer-eval 티켓 22, 그림 judge-b). 질문, 답, 판정 기준, 검색한 조각, 다른 도구의 결과다. 실행 기록이
// 없는 답은 답과 조각 대신 그렇게 적는다(명세 "지우기와 백업"). 모델이 지은 답은 디자인 시스템의 마크다운 부품으로, 도구가 준
// 글은 글자 그대로 보인다.
import { Markdown } from "@agent-os/ui";
import { type ReactNode, useId } from "react";
import type { EvaluationAnswer } from "../../api/evaluations";
import { formatDuration } from "./evaluationText";

type AnswerRecord = NonNullable<EvaluationAnswer["record"]>;
type Piece = AnswerRecord["pieces"][number];

const HEADING = "text-body font-semibold";
const NOTE = "text-small text-text-muted";
const TOOL_TEXT = "mt-1 whitespace-pre-wrap text-body wrap-anywhere";
const SUMMARY =
  "min-h-6 cursor-pointer wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

function Block({
  title,
  note,
  children,
}: {
  readonly title: string;
  readonly note?: string | null;
  readonly children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className={HEADING}>
          {title}
        </h2>
        {note === null || note === undefined ? null : <span className={NOTE}>{note}</span>}
      </div>
      {children}
    </section>
  );
}

/** "첫 검색에서 5개". 검색이 여럿이면 조각마다 몇 번째 검색인지 따로 적는다. */
function searchNote(pieces: readonly Piece[]): string | null {
  if (pieces.length === 0) {
    return null;
  }
  const searches = new Set(pieces.map((piece) => piece.search));
  const count = `${String(pieces.length)}개`;
  if (searches.size > 1) {
    return `검색 ${String(searches.size)}번에서 ${count}`;
  }
  const [only = 1] = searches;
  return only === 1 ? `첫 검색에서 ${count}` : `${String(only)}번째 검색에서 ${count}`;
}

function Pieces({
  pieces,
  expected,
}: {
  readonly pieces: readonly Piece[];
  readonly expected: readonly string[];
}) {
  const several = new Set(pieces.map((piece) => piece.search)).size > 1;
  return (
    <Block title="검색한 조각" note={searchNote(pieces)}>
      {pieces.length === 0 ? (
        <p className="text-body text-text-muted">검색한 조각이 없다.</p>
      ) : (
        <div className="flex flex-col">
          {pieces.map((piece, index) => (
            <details
              key={`${String(piece.search)}-${String(index)}`}
              open={index === 0}
              className="border-t border-border py-2 first:border-t-0 first:pt-0"
            >
              <summary className={`${SUMMARY} text-body ${index === 0 ? "font-medium" : ""}`}>
                {piece.title === "" ? piece.document : piece.title}
                {expected.includes(piece.document) ? (
                  <>
                    {" "}
                    <span className="font-regular text-text-muted">기대한 문서</span>
                  </>
                ) : null}
                {several ? (
                  <>
                    {" "}
                    <span className="font-regular text-text-muted">{piece.search}번째 검색</span>
                  </>
                ) : null}
              </summary>
              <p className={TOOL_TEXT}>{piece.text}</p>
            </details>
          ))}
        </div>
      )}
    </Block>
  );
}

function OtherResults({ results }: { readonly results: AnswerRecord["other_results"] }) {
  return (
    <Block title="다른 도구의 결과">
      {results.length === 0 ? (
        <p className="text-body text-text-muted">다른 도구의 결과가 없다.</p>
      ) : (
        <div className="flex flex-col">
          {results.map((result, index) => (
            <details
              key={`${result.tool}-${String(index)}`}
              className="border-t border-border py-2 first:border-t-0 first:pt-0"
            >
              <summary className={`${SUMMARY} font-mono text-mono`}>{result.tool}</summary>
              <p className={TOOL_TEXT}>{result.content}</p>
            </details>
          ))}
        </div>
      )}
    </Block>
  );
}

export function JudgeAnswer({
  answer,
  rounds,
}: {
  readonly answer: EvaluationAnswer;
  readonly rounds: number;
}) {
  const { record, duration_ms: duration } = answer;
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2 text-text-muted">
          <span className="font-mono text-mono wrap-anywhere">{answer.item_id}</span>
          {answer.type === null ? null : <span className="text-table">{answer.type}</span>}
          {rounds > 1 ? <span className="text-table">{answer.round}회차</span> : null}
        </div>
        <h2 className="max-w-content text-body font-medium wrap-anywhere">{answer.request}</h2>
      </div>
      {record === null ? (
        <p className="text-body text-text-muted">이 실행의 기록이 없다</p>
      ) : (
        <Block
          title="답"
          note={duration === null ? answer.model : `${answer.model}, ${formatDuration(duration)}`}
        >
          <Markdown text={record.answer} />
        </Block>
      )}
      <Block title="판정 기준" note="기대하는 답의 요지">
        <p className="text-body wrap-anywhere">{answer.criterion}</p>
      </Block>
      {record === null ? null : (
        <>
          <Pieces pieces={record.pieces} expected={answer.expected_documents} />
          <OtherResults results={record.other_results} />
        </>
      )}
    </div>
  );
}
