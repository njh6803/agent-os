// 목록을 읽지 못했을 때의 위험 알림. 제목은 목록마다 다르고, 본문은 서버의 메시지와 있으면 추적 식별자다.
import { Alert } from "@agent-os/ui";
import { describeFailure } from "../../api/failure";

export function ReadFailure({ title, cause }: { readonly title: string; readonly cause: unknown }) {
  const { message, requestId } = describeFailure(cause);
  return (
    <Alert tone="danger" title={title}>
      <div className="flex flex-col gap-1">
        <span className="whitespace-pre-wrap">{message}</span>
        {requestId === null ? null : (
          <span>
            추적 식별자: <code className="font-mono text-mono wrap-anywhere">{requestId}</code>
          </span>
        )}
      </div>
    </Alert>
  );
}
