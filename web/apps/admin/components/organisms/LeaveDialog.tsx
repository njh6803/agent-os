// 평가 세트의 고친 것을 저장하지 않은 채 떠나려 할 때의 확인 창(answer-eval 티켓 18, 명세 "고친 것을 저장하지 않고 떠날 때"). 창이
// 열리면 첫 조작 요소인 "머무르기"에 포커스가 가고 Esc 도 머무르기다. 떠나는 일은 쓰는 쪽이 한다. 저장이 가는 중이면 그렇게 알린다.

import { Button } from "@agent-os/ui";
import { Dialog } from "../molecules/Dialog";

interface LeaveDialogProps {
  /** 저장하지 않은 것("고친 항목 3개를", "고친 설정을"). */
  readonly what: string;
  /** 저장이 가는 중이다. 보낸 저장은 거두지 않으므로 "버리고"라고 하지 않는다. */
  readonly saving: boolean;
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

export function LeaveDialog({ what, saving, onStay, onLeave }: LeaveDialogProps) {
  return (
    <Dialog
      title={saving ? "저장이 아직 끝나지 않았다" : "저장하지 않은 바뀜이 있다"}
      onClose={onStay}
    >
      <p className="text-body">
        {saving
          ? "떠나면 저장됐는지 이 화면에서 알 수 없다. 저장되지 않았으면 고친 것이 사라진다."
          : `${what} 저장하지 않았다. 떠나면 고친 것이 사라진다.`}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onStay}>
          머무르기
        </Button>
        <Button variant="danger" onClick={onLeave}>
          {saving ? "떠나기" : "버리고 떠나기"}
        </Button>
      </div>
    </Dialog>
  );
}
