// 올리기 창(`EvaluationUploadDialog`)의 표시 부품: 요청 실패 알림, 미리 보기, 틀린 줄 표. 상태를 들지 않고 받은 것만 그린다.
import { Alert } from "@agent-os/ui";
import type { SetFileCheck, SetFileProblem } from "../../api/evaluations";
import { describeFailure, RequestFailure } from "../../api/failure";
import { FailureAlert } from "../molecules/FailureAlert";
import { fieldLabel } from "./setFile";

/** 미리 보기가 보이는 항목의 수. */
const SHOWN_ITEMS = 3;

// 창은 좁아 열 폭을 못 박지 않고 글의 폭을 따르게 한다. 번호와 유형은 꺾지 않고, 긴 질문은 남은 폭에서 한 줄로 줄인다.
const HEAD_CELL =
  "h-row border-b border-border px-2 text-left text-small font-medium whitespace-nowrap text-text-muted";
const CELL = "h-row border-b border-border px-2 py-1 align-middle";

/** 검사나 저장이 실패한 알림. 앞단이 본문이 크다고 거절하면(413) 봉투가 없어 따로 적는다. 422 는 까닭을 함께 적는다. */
export function RequestAlert({
  title,
  cause,
}: {
  readonly title: string;
  readonly cause: unknown;
}) {
  if (cause instanceof RequestFailure && cause.status === 413) {
    return (
      <Alert tone="danger" title="파일을 보내지 못했다">
        파일이 너무 커 앞단이 받지 않았다. 제어 문자가 많이 든 깨진 파일은 아닌지 본다.
      </Alert>
    );
  }
  const { message, requestId } = describeFailure(cause);
  const violations = cause instanceof RequestFailure ? (cause.envelope?.violations ?? []) : [];
  return (
    <FailureAlert title={title} message={message} requestId={requestId}>
      {violations.length === 0 ? null : (
        <ul className="m-0 list-disc pl-6">
          {violations.map((violation, index) => (
            <li key={`${violation.field} ${String(index)}`} className="wrap-anywhere">
              {violation.message}
            </li>
          ))}
        </ul>
      )}
    </FailureAlert>
  );
}

/** 설정이 어느 쪽 것인지(명세 "그린 화면과 달라지는 것"의 `set-upload` 줄). */
function settingsNote(source: SetFileCheck["settings_from"], baseVersion: number | null): string {
  switch (source) {
    case "file":
      return "읽는 법과 판정 지시문은 파일에 적힌 것을 쓴다.";
    case "none":
      return "읽는 법과 판정 지시문이 비어 있다. 저장한 뒤 설정에서 적는다.";
    case "previous":
      return baseVersion === null
        ? "읽는 법과 판정 지시문은 앞 판의 것을 그대로 쓴다."
        : `읽는 법과 판정 지시문은 판 ${String(baseVersion)}의 것을 그대로 쓴다.`;
  }
}

export function Preview({
  checked,
  baseVersion,
}: {
  readonly checked: SetFileCheck;
  readonly baseVersion: number | null;
}) {
  const shown = checked.items.slice(0, SHOWN_ITEMS);
  const rest = checked.item_count > shown.length;
  return (
    <section aria-label="미리 보기" className="flex flex-col gap-2">
      <h3 className="text-body font-semibold">미리 보기</h3>
      <p className="text-body text-text-muted">
        {`항목 ${String(checked.item_count)}개, 판정 기준 ${String(checked.criterion_count)}개.`}
        {rest ? ` 앞의 ${String(shown.length)}개만 보인다.` : ""}
      </p>
      {shown.length === 0 ? null : (
        <table className="w-full border-collapse text-table">
          <caption className="sr-only">파일의 앞 항목</caption>
          <thead>
            <tr>
              <th scope="col" className={HEAD_CELL}>
                항목
              </th>
              <th scope="col" className={HEAD_CELL}>
                질문
              </th>
              <th scope="col" className={HEAD_CELL}>
                유형
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id}>
                <th scope="row" className={`${CELL} text-left font-regular whitespace-nowrap`}>
                  <span className="font-mono text-mono">{item.id}</span>
                </th>
                <td className={`${CELL} w-full max-w-0`}>
                  <span title={item.request} className="block truncate">
                    {item.request}
                  </span>
                </td>
                <td className={`${CELL} whitespace-nowrap`}>
                  {item.type ?? <span className="text-text-muted">없음</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-body text-text-muted">
        {settingsNote(checked.settings_from, baseVersion)}
      </p>
    </section>
  );
}

export function Problems({
  problems,
  count,
}: {
  readonly problems: readonly SetFileProblem[];
  readonly count: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <table className="w-full border-collapse text-table">
        <caption className="sr-only">틀린 줄</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD_CELL}>
              줄
            </th>
            <th scope="col" className={HEAD_CELL}>
              칸
            </th>
            <th scope="col" className={HEAD_CELL}>
              까닭
            </th>
          </tr>
        </thead>
        <tbody>
          {problems.map((problem, index) => (
            <tr key={`${String(problem.line)} ${problem.field ?? ""} ${String(index)}`}>
              <th scope="row" className={`${CELL} text-left font-regular whitespace-nowrap`}>
                {problem.line === null ? (
                  "전체"
                ) : (
                  <span className="font-mono text-mono">{problem.line}</span>
                )}
              </th>
              <td className={`${CELL} break-keep`}>{fieldLabel(problem.field)}</td>
              <td className={`${CELL} break-keep wrap-anywhere`}>{problem.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {count > problems.length ? (
        <p className="text-small text-text-muted">{`앞의 ${String(problems.length)}개만 보인다.`}</p>
      ) : null}
    </div>
  );
}
