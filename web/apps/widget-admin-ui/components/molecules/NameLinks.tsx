// 이름을 ", " 로 이어 적고 이름마다 그 화면으로 가는 링크를 건다(portal-login-admin 티켓 06·08). 목록의 쓰는 사이트와 다시 넣어야 하는
// 로그인 서버의 알림, 항목 화면의 머리가 쓴다.
import { Fragment } from "react";
import { sitePath } from "../../lib/paths";
import { TextLink } from "./TextLink";

export function NameLinks({
  names,
  hrefOf,
}: {
  readonly names: readonly string[];
  readonly hrefOf: (name: string) => string;
}) {
  return (
    <>
      {names.map((name, index) => (
        <Fragment key={name}>
          {index === 0 ? null : ", "}
          <span className="font-mono text-mono">
            <TextLink href={hrefOf(name)}>{name}</TextLink>
          </span>
        </Fragment>
      ))}
    </>
  );
}

/** 쓰는 사이트의 이름들. 없으면 흐린 "없음"이다. */
export function UsedBySites({ sites }: { readonly sites: readonly string[] }) {
  if (sites.length === 0) {
    return <span className="text-text-muted">없음</span>;
  }
  return <NameLinks names={sites} hrefOf={sitePath} />;
}
