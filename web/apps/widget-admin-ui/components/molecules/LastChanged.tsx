// 목록의 "마지막으로 바꾼 때"와 계정. 바꾼 기록이 없는 줄은 비어 보인다.
import { formatMinute } from "../../lib/clock";

export function LastChanged({
  at,
  by,
}: {
  readonly at: string | null;
  readonly by: string | null;
}) {
  if (at === null) {
    return null;
  }
  return (
    <>
      {formatMinute(at)}
      {by === null ? null : (
        <>
          {" "}
          <span className="text-text-muted">{by}</span>
        </>
      )}
    </>
  );
}
