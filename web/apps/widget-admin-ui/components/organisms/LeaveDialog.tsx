// 저장하지 않은 채 떠나려 할 때의 확인 창(portal-admin 티켓 08, 완성 화면 `mk-leave.dc.html`). 바뀐 칸 수를 알리고 "머무르기"와
// "버리고 떠나기"를 묻는다. 창이 열리면 첫 조작 요소인 "머무르기"에 포커스가 가고, Esc 도 머무르기다. 떠나는 일은 쓰는 쪽이 한다.
import { Button } from "@agent-os/ui";
import { Dialog } from "../molecules/Dialog";

interface LeaveDialogProps {
  readonly changedCount: number;
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

export function LeaveDialog({ changedCount, onStay, onLeave }: LeaveDialogProps) {
  return (
    <Dialog title="저장하지 않은 바뀜이 있다" onClose={onStay}>
      <p className="text-body">
        바뀐 칸 {changedCount}개를 저장하지 않았다. 떠나면 바뀜이 사라진다.
      </p>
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
