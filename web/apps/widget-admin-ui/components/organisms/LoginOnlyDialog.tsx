// 익명으로 질문하던 사람이 있는 사이트를 로그인만 받게 바꿔 저장할 때의 확인 창(portal-login-admin 티켓 10, 완성 화면
// `mk-dialogs.dc.html`). 창이 열리면 첫 조작 요소인 "취소"에 포커스가 가고, Esc 도 취소다. 저장은 쓰는 쪽이 보낸다. 언제 띄우는지는
// `isSwitchToLoginOnly` 가 정한다.
import { Button } from "@agent-os/ui";
import { Dialog } from "../molecules/Dialog";

interface LoginOnlyDialogProps {
  readonly onCancel: () => void;
  readonly onSave: () => void;
}

export function LoginOnlyDialog({ onCancel, onSave }: LoginOnlyDialogProps) {
  return (
    <Dialog title="로그인한 사람만 질문하게 바꿀까" onClose={onCancel}>
      <p className="text-body">
        익명으로 질문하던 사람은 저장한 뒤에도 최대 약 2분 30초 동안 더 질문할 수 있다. 그 뒤에는
        로그인해야 질문할 수 있다.
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          취소
        </Button>
        <Button variant="primary" onClick={onSave}>
          저장
        </Button>
      </div>
    </Dialog>
  );
}
