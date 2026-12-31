// 평가 세트의 고친 것을 저장하지 않은 채 떠나려 할 때의 확인 창(answer-eval 티켓 18, 명세 "고친 것을 저장하지 않고 떠날 때"). 창이
// 열리면 첫 조작 요소인 "머무르기"에 포커스가 가고 Esc 도 머무르기다. 떠나는 일은 쓰는 쪽이 한다.

import { Button } from "@agent-os/ui";
import { Dialog } from "../molecules/Dialog";

interface LeaveDialogProps {
  /** 저장하지 않은 것("고친 항목 3개를", "고친 설정을"). */
  readonly what: string;
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

export function LeaveDialog({ what, onStay, onLeave }: LeaveDialogProps) {
  return (
    <Dialog title="저장하지 않은 바뀜이 있다" onClose={onStay}>
      <p className="text-body">{what} 저장하지 않았다. 떠나면 고친 것이 사라진다.</p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onStay}>
          머무르기
        </Button>
        <Button variant="danger" onClick={onLeave}>
          버리고 떠나기
        </Button>
      </div>
    </Dialog>
  );
}
