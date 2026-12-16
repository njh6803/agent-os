// 저장 띠(portal-admin 티켓 07, 완성 화면 `mk-site.dc.html`). 바뀐 칸이 하나라도 있을 때 화면 아래에 붙는다. 왼쪽에 "바뀐 칸 N개"와
// 흐린 "저장하면 다음에 위젯을 여는 사람부터 바뀐다."가, 오른쪽에 "되돌리기"와 "저장"이 선다. 좁은 폭에서는 흐린 문장을 뺀다.
//
// 이 띠는 나타날 때 포커스를 옮기지 않는다(그리기만 하고 `autoFocus` 도 `focus()` 도 부르지 않는다). 저장을 보내는 동안 "저장"은 불러오는
// 중이라 포커스가 그대로 남고, "되돌리기"는 쓸 수 없는 상태다. 눌러서 포커스를 가진 쪽이 "저장"이라 포커스를 잃지 않는다.
import { Button } from "@agent-os/ui";

interface SaveBarProps {
  readonly changedCount: number;
  readonly saving: boolean;
  readonly onRevert: () => void;
  readonly onSave: () => void;
}

export function SaveBar({ changedCount, saving, onRevert, onSave }: SaveBarProps) {
  return (
    <div
      role="group"
      aria-label="저장"
      className="sticky bottom-0 z-10 -mx-4 mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-bg-raised px-4 py-3 wide:-mx-8 wide:px-8"
    >
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-3 text-body">
        <span className="font-medium">바뀐 칸 {changedCount}개</span>
        <span className="hidden text-small text-text-muted @split:inline">
          저장하면 다음에 위젯을 여는 사람부터 바뀐다.
        </span>
      </p>
      <div className="ml-auto flex items-center gap-2">
        <Button variant="secondary" disabled={saving} onClick={onRevert}>
          되돌리기
        </Button>
        <Button loading={saving} onClick={onSave}>
          저장
        </Button>
      </div>
    </div>
  );
}
