// 로그인 서버 하나의 화면의 머리(portal-login-admin 티켓 08, 완성 화면 `mk-item.dc.html`). 돌아가기 링크 "로그인 서버 목록", 저장해 둔
// 이름(고정폭), 그 아래 흐린 한 줄(쓰는 사이트와 마지막으로 바꾼 때와 계정)이 선다. 이름은 저장한 것이라 이름 칸을 고치는 동안에는
// 바뀌지 않는다. 제목은 저장 띠가 사라질 때 포커스를 받을 수 있게 `tabIndex` 를 든다.
import Link from "next/link";
import { LOGIN_SERVERS_PATH } from "../../lib/paths";
import { formatChangedAt } from "../../lib/site-form/header";
import { UsedBySites } from "../molecules/NameLinks";

interface LoginServerHeaderProps {
  readonly name: string;
  readonly sites: readonly string[];
  readonly changedAt: string | null;
  readonly changedBy: string | null;
}

export function LoginServerHeader({ name, sites, changedAt, changedBy }: LoginServerHeaderProps) {
  return (
    <header className="flex flex-col gap-3">
      <Link
        href={LOGIN_SERVERS_PATH}
        className="w-fit rounded-s text-small text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        로그인 서버 목록
      </Link>
      <div className="flex min-w-0 flex-col gap-1">
        <h1
          tabIndex={-1}
          className="rounded-s font-mono text-title wrap-anywhere focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          {name}
        </h1>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-body text-text-muted wrap-anywhere">
          <span>
            쓰는 사이트 <UsedBySites sites={sites} />
          </span>
          {changedAt === null ? null : (
            <span>
              마지막으로 바꾼 때{" "}
              <span className="font-mono text-mono">{formatChangedAt(changedAt)}</span>
              {changedBy === null ? null : (
                <>
                  {" "}
                  <span className="font-mono text-mono">{changedBy}</span>
                </>
              )}
            </span>
          )}
        </p>
      </div>
    </header>
  );
}
