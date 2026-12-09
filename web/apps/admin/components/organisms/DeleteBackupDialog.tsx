// 백업 삭제 확인 창(ops-backup-upgrade 명세 "화면", 그림 bk-delete-backup). 제목, 지우려는 백업의 정보 칸(이름 열과 값 열),
// 되돌릴 수 없다는 한 줄, 취소와 "백업 삭제"(위험)다. 확인하면 지우고 창을 닫는다. 지운 뒤 목록을 다시 읽는 것은 쓰는 쪽의
// 일이다. 서버가 거절하면(이미 지워졌거나 만드는 중이다) 창이 열린 채 그 글이 창 안에 선다.
import { Button } from "@agent-os/ui";
import { useState } from "react";
import { describeFailure } from "../../api/failure";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";

interface DeleteBackupDialogProps {
  /** 지우려는 백업의 정보. 목록의 그 행에 적힌 그대로다. 크기가 없으면(실패의 기록) 그 줄이 없다. */
  readonly details: {
    readonly date: string;
    readonly cadence: string;
    readonly size: string | null;
  };
  readonly onConfirm: () => Promise<void>;
  readonly onClose: () => void;
}

/** 정보 칸의 한 줄. 이름 열은 가장 긴 이름에 맞추고 값 열이 나머지를 채운다. */
function Field({
  term,
  mono = false,
  children,
}: {
  readonly term: string;
  readonly mono?: boolean;
  readonly children: string;
}) {
  return (
    <div className="table-row">
      <dt className="table-cell pr-6 pb-2 whitespace-nowrap text-text-muted">{term}</dt>
      <dd className={`m-0 table-cell pb-2 wrap-anywhere ${mono ? "font-mono text-mono" : ""}`}>
        {children}
      </dd>
    </div>
  );
}

export function DeleteBackupDialog({ details, onConfirm, onClose }: DeleteBackupDialogProps) {
  const [failure, setFailure] = useState<unknown>(null);
  const [pending, setPending] = useState(false);

  async function confirm(): Promise<void> {
    if (pending) {
      return;
    }
    setPending(true);
    setFailure(null);
    try {
      await onConfirm();
      onClose();
    } catch (cause) {
      setFailure(cause);
    } finally {
      setPending(false);
    }
  }

  const failureText = failure === null ? null : describeFailure(failure);
  return (
    <Dialog title="백업을 삭제한다" onClose={onClose} busy={pending}>
      {failureText === null ? null : (
        <FailureAlert
          title="백업을 지우지 못했다"
          message={failureText.message}
          requestId={failureText.requestId}
        />
      )}
      <dl className="m-0 table w-full rounded-m border border-border bg-bg px-4 py-3 text-body">
        <Field term="백업 날짜" mono>
          {details.date}
        </Field>
        <Field term="실행 주기">{details.cadence}</Field>
        {details.size === null ? null : (
          <Field term="크기" mono>
            {details.size}
          </Field>
        )}
      </dl>
      <p className="text-body">삭제한 백업은 되돌릴 수 없고, 이 백업으로 복원할 수 없게 된다.</p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={pending} onClick={onClose}>
          취소
        </Button>
        <Button
          variant="danger"
          loading={pending}
          onClick={() => {
            void confirm();
          }}
        >
          백업 삭제
        </Button>
      </div>
    </Dialog>
  );
}
