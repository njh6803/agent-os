// 평가와 평가 세트를 지우는 확인 창(answer-eval 티켓 16, 그림 delete). 제목, 지우려는 것의 정보 칸(이름 열과 값 열), 되돌릴 수
// 없다는 글, 취소와 위험 단추다. 확인하면 지우고 창을 닫는다. 지운 뒤 목록을 다시 읽는 것은 쓰는 쪽의 일이다. 서버가
// 거절하면(이미 지워졌거나, 평가가 끝나거나 중단되지 않았거나, 세트로 돌린 평가가 남았다) 창이 열린 채 그 글이 창 안에 선다.
import { Button } from "@agent-os/ui";
import { useState } from "react";
import { describeFailure } from "../../api/failure";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";

export interface DeleteField {
  readonly term: string;
  readonly value: string;
  /** "mono" 면 고정폭 글자다(시각, 모델 이름). */
  readonly face?: "mono";
}

interface ConfirmDeleteDialogProps {
  readonly title: string;
  readonly fields: readonly DeleteField[];
  /** 무엇이 함께 지워지는지. */
  readonly message: string;
  readonly confirmLabel: string;
  /** 거절당했을 때 알림의 제목. */
  readonly failureTitle: string;
  readonly onConfirm: () => Promise<void>;
  readonly onClose: () => void;
}

export function ConfirmDeleteDialog({
  title,
  fields,
  message,
  confirmLabel,
  failureTitle,
  onConfirm,
  onClose,
}: ConfirmDeleteDialogProps) {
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
    } catch (cause) {
      setFailure(cause);
      return;
    } finally {
      setPending(false);
    }
    onClose();
  }

  const failureText = failure === null ? null : describeFailure(failure);
  return (
    <Dialog title={title} onClose={onClose} busy={pending}>
      {failureText === null ? null : (
        <FailureAlert
          title={failureTitle}
          message={failureText.message}
          requestId={failureText.requestId}
        />
      )}
      <dl className="m-0 table w-full rounded-m border border-border bg-bg px-4 py-3 text-body">
        {fields.map((field) => (
          <div key={field.term} className="table-row">
            <dt className="table-cell pr-6 pb-2 whitespace-nowrap text-text-muted">{field.term}</dt>
            <dd
              className={`m-0 table-cell pb-2 wrap-anywhere ${field.face === "mono" ? "font-mono text-mono" : ""}`}
            >
              {field.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-body">{message}</p>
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
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}
