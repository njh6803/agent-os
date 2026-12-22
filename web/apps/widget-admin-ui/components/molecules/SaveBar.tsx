// 저장 띠(portal-admin 티켓 07·08·09, 완성 화면 `mk-site.dc.html`, `mk-site-error.dc.html`). 바뀐 칸이 하나라도 있을 때 화면 아래에 붙는다.
// 왼쪽에 "바뀐 칸 N개"와 흐린 "저장하면 다음에 위젯을 여는 사람부터 바뀐다."가, 오른쪽에 "되돌리기"와 "저장"이 선다. 좁은 폭에서는 흐린
// 문장을 뺀다.
//
// 새 사이트를 등록하는 화면(`kind="register"`)에서는 띠가 처음부터 서고, 왼쪽이 "새 사이트", 오른쪽이 "취소"(사이트 목록으로 가는
// 링크)와 "등록"이다. 되돌릴 바뀜이 없어 "되돌리기"와 흐린 문장은 없다.
//
// 저장하지 못했으면 왼쪽이 위험 아이콘과 까닭의 글로 바뀐다(`notice`). 칸이 거절됐으면 "저장하지 못했다. 칸 N개를 고친다."이고,
// 저장 번호가 다르면 "새로 불러오기"가 더해진다. 글은 `role="alert"` 라 화면 읽기 프로그램이 곧바로 읽는다.
//
// 이 띠는 나타날 때 포커스를 옮기지 않는다(그리기만 하고 `autoFocus` 도 `focus()` 도 부르지 않는다). 저장을 보내는 동안 "저장"은 불러오는
// 중이라 포커스가 그대로 남고, "되돌리기"는 쓸 수 없는 상태다. 눌러서 포커스를 가진 쪽이 "저장"이라 포커스를 잃지 않는다.
import { Button, Icon } from "@agent-os/ui";
import type { EditorKind, SaveNotice } from "../../lib/site-form/state";
import { SecondaryLink } from "./SecondaryLink";

interface SaveBarProps {
  /**
   * `register`면 사이트를 등록하는 중이다. 띠가 처음부터 서고(바뀐 칸이 없어도) 왼쪽에 "새 사이트", 오른쪽에 "취소"(사이트 목록으로
   * 가는 링크)와 "등록"이 선다. 저장하지 못한 까닭은 같은 글로 알린다.
   */
  readonly kind: EditorKind;
  readonly changedCount: number;
  /** 거절된 칸이 몇 개 남았는지. 저장하지 못한 까닭이 거절일 때의 글에 든다. */
  readonly errorCount: number;
  readonly notice: SaveNotice | null;
  readonly saving: boolean;
  /** 새로 읽는 중. 그동안 저장과 되돌리기는 막고 "새로 불러오기"는 불러오는 중으로 보여 한 번 더 눌려도 읽기가 겹치지 않는다. */
  readonly reloading: boolean;
  readonly onRevert: () => void;
  readonly onSave: () => void;
  /** 저장 번호가 달라 새로 불러오는 단추. */
  readonly onReload: () => void;
}

function noticeText(notice: SaveNotice, errorCount: number): string {
  switch (notice) {
    case "rejected":
      return `저장하지 못했다. 칸 ${String(errorCount)}개를 고친다.`;
    case "conflict":
      return "다른 계정이 이 사이트를 먼저 고쳤다. 새로 불러온 뒤 다시 고친다.";
    case "failed":
      return "저장하지 못했다. 잠시 뒤 다시 저장한다.";
    case "signed-out":
      return "로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 저장한다.";
  }
}

export function SaveBar({
  kind,
  changedCount,
  errorCount,
  notice,
  saving,
  reloading,
  onRevert,
  onSave,
  onReload,
}: SaveBarProps) {
  const registering = kind === "register";
  return (
    <div
      role="group"
      aria-label="저장"
      className="sticky bottom-0 z-10 -mx-4 mt-8 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border bg-bg-raised px-4 py-3 wide:-mx-8 wide:px-8"
    >
      {notice === null ? (
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-3 text-body">
          <span className="font-medium">
            {registering ? "새 사이트" : `바뀐 칸 ${String(changedCount)}개`}
          </span>
          {registering ? null : (
            <span className="hidden text-small text-text-muted @split:inline">
              저장하면 다음에 위젯을 여는 사람부터 바뀐다.
            </span>
          )}
        </p>
      ) : (
        <p role="alert" className="flex min-w-0 items-center gap-2 text-body text-danger">
          <Icon name="circle-x" size="16" />
          <span className="font-medium">{noticeText(notice, errorCount)}</span>
        </p>
      )}
      <div className="ml-auto flex items-center gap-2">
        {notice === "conflict" ? (
          <Button variant="secondary" loading={reloading} disabled={saving} onClick={onReload}>
            새로 불러오기
          </Button>
        ) : null}
        {registering ? (
          <SecondaryLink href="/sites">취소</SecondaryLink>
        ) : (
          <Button variant="secondary" disabled={saving || reloading} onClick={onRevert}>
            되돌리기
          </Button>
        )}
        <Button loading={saving} disabled={reloading} onClick={onSave}>
          {registering ? "등록" : "저장"}
        </Button>
      </div>
    </div>
  );
}
