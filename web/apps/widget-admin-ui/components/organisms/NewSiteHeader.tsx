// 사이트 등록 화면의 머리(portal-admin 티켓 09, 완성 화면 `mk-site-new.dc.html`). 돌아가기 링크 "사이트 목록", 제목 "사이트 등록", 그 아래
// 흐린 한 줄(이름은 등록한 뒤에 바꾸지 못한다)이 서고, 좁은 폭에서는 오른쪽 위에 "미리보기" 단추가 선다(사이트 화면의 머리와 같다. 양식
// 옆의 미리보기 칸이 없는 폭에서 같은 미리보기를 창으로 연다). 등록하기 전의 사이트라 열기 링크도 더 보기 메뉴도 없다.
import { Button } from "@agent-os/ui";
import Link from "next/link";

interface NewSiteHeaderProps {
  /** 좁은 폭의 "미리보기" 단추를 눌렀다. 넓은 폭에서는 양식 옆에 칸이 있어 그 단추가 보이지 않는다. */
  readonly onPreview: () => void;
}

export function NewSiteHeader({ onPreview }: NewSiteHeaderProps) {
  return (
    <header className="flex flex-col gap-2">
      <Link
        href="/sites"
        className="w-fit rounded-s text-small text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        사이트 목록
      </Link>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-title wrap-anywhere">사이트 등록</h1>
          <p className="text-small text-text-muted">사이트 이름은 등록한 뒤에 바꾸지 못한다.</p>
        </div>
        <div className="shrink-0 @split:hidden">
          <Button variant="secondary" onClick={onPreview}>
            미리보기
          </Button>
        </div>
      </div>
    </header>
  );
}
