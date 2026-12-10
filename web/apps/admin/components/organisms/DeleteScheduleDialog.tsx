// 백업 예약 삭제 확인 창(ops-backup-upgrade 명세 "화면", 그림 bk-delete-schedule). 제목에 지우려는 예약의 주기가 들고, 본문은
// 지워도 그 예약이 만든 백업은 남는다는 것과 되돌릴 수 없다는 것의 두 줄이다. 확인하면 지우고 창을 닫는다. 지운 뒤 화면이 읽는
// 것들을 다시 읽는 것은 쓰는 쪽의 일이다. 서버가 거절하면(이미 지워졌다) 창이 열린 채 그 글이 창 안에 선다.
import { Button } from "@agent-os/ui";
import { useState } from "react";
import { describeFailure } from "../../api/failure";
import { Dialog } from "../molecules/Dialog";
import { FailureAlert } from "../molecules/FailureAlert";

interface DeleteScheduleDialogProps {
  /** 지우려는 예약의 주기 글("매일 03:00"). 표의 그 줄에 적힌 그대로다. */
  readonly cadence: string;
  readonly onConfirm: () => Promise<void>;
  readonly onClose: () => void;
}

export function DeleteScheduleDialog({ cadence, onConfirm, onClose }: DeleteScheduleDialogProps) {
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
    <Dialog title={`${cadence} 예약을 삭제한다`} onClose={onClose} busy={pending}>
      {failureText === null ? null : (
        <FailureAlert
          title="예약을 지우지 못했다"
          message={failureText.message}
          requestId={failureText.requestId}
        />
      )}
      <ul className="m-0 flex flex-col gap-2 pl-5 text-body">
        <li>
          이 예약으로 생성한 백업은 삭제되지 않고 백업 목록에 남는다. 보관 수를 넘은 백업을 삭제하는
          일도 멈춘다.
        </li>
        <li>삭제한 예약은 되돌릴 수 없다. 다시 쓰려면 새로 생성한다.</li>
      </ul>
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
          예약 삭제
        </Button>
      </div>
    </Dialog>
  );
}
