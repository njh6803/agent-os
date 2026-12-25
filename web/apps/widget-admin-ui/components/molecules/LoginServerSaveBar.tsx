// 로그인 서버 등록 화면의 저장 띠(portal-login-admin 티켓 07, 완성 화면 `mk-new.dc.html`, `mk-save-failed.dc.html`). 처음부터 서고 왼쪽에
// "새 로그인 서버", 오른쪽에 "취소"(목록으로 가는 링크)와 "등록"이 선다. 저장하지 못했으면 왼쪽이 위험 아이콘과 까닭의 글로 바뀐다. 비밀
// 값을 암호화할 위젯 테스트 페이지의 서버가 답하지 않은 것은 두 줄이다.
//
// 저장을 보내는 동안 "등록"은 불러오는 중이라 포커스가 그대로 남는다.
import { Button, Icon } from "@agent-os/ui";
import type { LoginServerNotice } from "../../lib/login-server-form/state";
import { LOGIN_SERVERS_PATH } from "../../lib/paths";
import { SaveBarFrame } from "./SaveBarFrame";
import { SecondaryLink } from "./SecondaryLink";

interface LoginServerSaveBarProps {
  /** 거절된 칸이 몇 개 남았는지. */
  readonly errorCount: number;
  readonly notice: LoginServerNotice | null;
  readonly saving: boolean;
  readonly onSave: () => void;
}

/** 첫 줄은 굵게, 둘째 줄이 있으면 흐린 설명이다. */
function noticeText(
  notice: LoginServerNotice,
  errorCount: number,
): { readonly title: string; readonly detail: string | null } {
  switch (notice) {
    case "rejected":
      return { title: `저장하지 못했다. 칸 ${String(errorCount)}개를 고친다.`, detail: null };
    case "failed":
      return { title: "저장하지 못했다. 잠시 뒤 다시 저장한다.", detail: null };
    case "signed-out":
      return { title: "로그인이 끝났다. 관리 화면에서 다시 로그인한 뒤 저장한다.", detail: null };
    case "portal-unavailable":
      return {
        title: "저장하지 못했다. 위젯 테스트 페이지의 서버가 답하지 않는다.",
        detail:
          "비밀 값은 그 서버가 암호화해야 저장된다. 그 서버가 켜져 있는지, 위젯 관리 서버에 그 서버의 주소(WIDGET_ADMIN_PORTAL_URL)를 적었는지 본 뒤 다시 저장한다. 넣은 값은 이 화면에 남아 있다.",
      };
  }
}

export function LoginServerSaveBar({
  errorCount,
  notice,
  saving,
  onSave,
}: LoginServerSaveBarProps) {
  const text = notice === null ? null : noticeText(notice, errorCount);
  return (
    <SaveBarFrame
      message={
        text === null ? (
          <p className="min-w-0 text-body font-medium">새 로그인 서버</p>
        ) : (
          <div role="alert" className="flex min-w-0 flex-1 items-start gap-2 text-body text-danger">
            <Icon name="circle-x" size="16" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-medium">{text.title}</p>
              {text.detail === null ? null : <p className="text-text-muted">{text.detail}</p>}
            </div>
          </div>
        )
      }
    >
      <SecondaryLink href={LOGIN_SERVERS_PATH}>취소</SecondaryLink>
      <Button loading={saving} onClick={onSave}>
        등록
      </Button>
    </SaveBarFrame>
  );
}
