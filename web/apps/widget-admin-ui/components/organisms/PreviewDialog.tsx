// 좁은 폭의 미리보기(portal-admin 티켓 11, 완성 화면 `mk-site-m.dc.html`). 좁은 폭에서는 양식 옆의 칸이 없고, 화면 머리의 "미리보기"
// 단추가 이 창을 화면 가득 연다. 창 안은 넓은 폭의 칸과 같은 미리보기이고 보는 상태와 밝기는 같은 값을 본다(쓰는 쪽이 쥔다). 창의 제목이
// "미리보기"라 칸의 제목은 그리지 않는다. 창이 열리면 첫 조작 요소("보는 상태")에 포커스가 가고 Esc 로 닫는다.
import { Button } from "@agent-os/ui";
import { Dialog } from "../molecules/Dialog";
import { PreviewPanel, type PreviewPanelProps } from "./PreviewPanel";

interface PreviewDialogProps extends Omit<PreviewPanelProps, "placement"> {
  readonly onClose: () => void;
}

export function PreviewDialog({ form, view, onState, onBrightness, onClose }: PreviewDialogProps) {
  return (
    <Dialog title="미리보기" onClose={onClose} width="fill">
      <PreviewPanel
        form={form}
        view={view}
        onState={onState}
        onBrightness={onBrightness}
        placement="dialog"
      />
      <div className="flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          닫기
        </Button>
      </div>
    </Dialog>
  );
}
