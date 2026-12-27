// 로그인 서버 화면의 저장 띠(portal-login-admin 티켓 07·08, 완성 화면 `mk-new.dc.html`, `mk-item-more.dc.html`, `mk-save-failed.dc.html`).
// 등록 화면은 처음부터 서고 왼쪽에 "새 로그인 서버", 오른쪽에 "취소"(목록으로 가는 링크)와 "등록"이 선다. 저장해 둔 항목을 고치는
// 화면(`edit`)은 바뀐 칸이 있을 때만 서고(쓰는 쪽이 정한다) 왼쪽에 "바뀐 칸 N개"와 저장하면 무엇이 달라지는지, 오른쪽에 "되돌리기"와
// "저장"이 선다. 저장 번호가 낡았으면 "새로 불러오기"가 더해진다.
//
// 저장하지 못했으면 왼쪽이 위험 아이콘과 까닭의 글로 바뀐다. 비밀 값을 암호화할 위젯 테스트 페이지의 서버가 답하지 않은 것은 두 줄이고,
// 이름만 바꾼 저장은 둘째 줄이 다르다.
//
// 저장을 보내는 동안 "저장"·"등록"은 불러오는 중이라 포커스가 그대로 남는다.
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
  /** 있으면 저장해 둔 항목을 고치는 띠다. 없으면 등록이다. */
  readonly edit?: {
    readonly changedCount: number;
    /** 저장하면 로그인해 있던 사람의 로그인이 풀리는 칸을 고쳤다. */
    readonly endsLogins: boolean;
    /** 새로 읽는 중. 그동안 저장과 되돌리기는 막고 "새로 불러오기"는 불러오는 중으로 보여 읽기가 겹치지 않는다. */
    readonly reloading: boolean;
    readonly onRevert: () => void;
    readonly onReload: () => void;
  };
}

const UNAVAILABLE = "저장하지 못했다. 위젯 테스트 페이지의 서버가 답하지 않는다.";
const ASK_AGAIN =
  "그 서버가 켜져 있는지, 위젯 관리 서버에 그 서버의 주소(WIDGET_ADMIN_PORTAL_URL)를 적었는지 본 뒤 다시 저장한다.";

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
    case "conflict":
      return {
        title: "다른 계정이 이 로그인 서버를 먼저 고쳤다. 새로 불러온 뒤 다시 고친다.",
        detail: null,
      };
    case "portal-unavailable":
      return {
        title: UNAVAILABLE,
        detail: `비밀 값은 그 서버가 암호화해야 저장된다. ${ASK_AGAIN} 넣은 값은 이 화면에 남아 있다.`,
      };
    case "portal-unavailable-rename":
      return {
        title: UNAVAILABLE,
        detail: `이름을 바꾸려면 그 서버에서 새 주소를 받아야 한다. ${ASK_AGAIN} 고친 값은 이 화면에 남아 있다.`,
      };
  }
}

export function LoginServerSaveBar({
  errorCount,
  notice,
  saving,
  onSave,
  edit,
}: LoginServerSaveBarProps) {
  const text = notice === null ? null : noticeText(notice, errorCount);
  return (
    <SaveBarFrame
      message={
        text !== null ? (
          <div role="alert" className="flex min-w-0 flex-1 items-start gap-2 text-body text-danger">
            <Icon name="circle-x" size="16" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-medium">{text.title}</p>
              {text.detail === null ? null : <p className="text-text-muted">{text.detail}</p>}
            </div>
          </div>
        ) : edit === undefined ? (
          <p className="min-w-0 text-body font-medium">새 로그인 서버</p>
        ) : (
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-3 text-body">
            <span className="font-medium">바뀐 칸 {edit.changedCount}개</span>
            <span className="text-text-muted">
              {edit.endsLogins
                ? "저장하면 로그인해 있던 사람의 로그인이 풀린다."
                : "저장하면 다음 로그인과 로그아웃부터 바뀐다."}
            </span>
          </p>
        )
      }
    >
      {edit === undefined ? (
        <>
          <SecondaryLink href={LOGIN_SERVERS_PATH}>취소</SecondaryLink>
          <Button loading={saving} onClick={onSave}>
            등록
          </Button>
        </>
      ) : (
        <>
          {notice === "conflict" ? (
            <Button
              variant="secondary"
              loading={edit.reloading}
              disabled={saving}
              onClick={edit.onReload}
            >
              새로 불러오기
            </Button>
          ) : null}
          <Button variant="secondary" disabled={saving || edit.reloading} onClick={edit.onRevert}>
            되돌리기
          </Button>
          <Button loading={saving} disabled={edit.reloading} onClick={onSave}>
            저장
          </Button>
        </>
      )}
    </SaveBarFrame>
  );
}
