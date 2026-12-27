// 위젯 테스트 페이지가 사이트를 열지 않는 까닭의 문장(portal-admin 티켓 16, 명세 "닫힌 사이트를 알리는 길"의 표. 넷째
// `login_server_missing` 의 문장은 portal-login-admin 명세의 "문구"). 까닭마다 문장이 하나이고
// 까닭이 여럿이면 문장을 이어 보인다. 사이트 목록의 알림과 사이트 화면의 알림이 함께 쓴다. 두 알림은 같은 말을 하되, 발급자를 고치라는
// 곳이 목록에서는 "이 사이트의 발급자"이고 사이트 화면에서는 같은 화면 아래의 "아래 발급자"다.
import type { ClosedReason } from "../../lib/openness";

const MONO = "font-mono text-mono";

type Place = "list" | "site";

interface ClosedReasonsProps {
  readonly reasons: readonly ClosedReason[];
  /** 발급자가 사이트 파일에 없다는 까닭에 적는 그 발급자. 담은 사이트는 늘 발급자가 있고, 없으면 값을 적지 않는다. */
  readonly issuer: string | null;
  /** 문장이 서는 화면. 발급자를 고치라는 말이 그 화면의 사정에 맞는다. */
  readonly place: Place;
}

function IssuerSubject({ issuer }: { readonly issuer: string | null }) {
  if (issuer === null) {
    return <>이 사이트의 발급자가</>;
  }
  return (
    <>
      발급자 <span className={`${MONO} wrap-anywhere`}>{issuer}</span>이
    </>
  );
}

function Sentence({
  reason,
  issuer,
  place,
}: {
  readonly reason: ClosedReason;
  readonly issuer: string | null;
  readonly place: Place;
}) {
  switch (reason) {
    case "issuer_not_in_site_file":
      return (
        <span>
          <IssuerSubject issuer={issuer} /> 사이트 파일에 없다. 사이트 파일에 그 발급자를 더하고
          위젯 테스트 페이지를 다시 띄우거나, {place === "list" ? "이 사이트의" : "아래"} 발급자를
          고친다.
        </span>
      );
    case "origin_not_allowed":
      return (
        <span>
          사이트 파일이 이 사이트에 허용한 출처에 위젯 테스트 페이지의 주소가 없다. 사이트 파일에 그
          주소를 더하고 위젯 테스트 페이지를 다시 띄운다.
        </span>
      );
    case "key_mismatch":
      return (
        <span>
          사이트 파일의 이 사이트 공개 키에 위젯 테스트 페이지의 키가 없다. 사이트 파일에 그 공개
          키를 더하고 위젯 테스트 페이지를 다시 띄운다.
        </span>
      );
    case "login_server_missing":
      return (
        <span>
          이 사이트는 로그인을 받는데 로그인 서버를 고르지 않았다. &quot;위젯 테스트 페이지&quot;
          탭의 &quot;로그인 서버&quot;에서 하나를 고른다.
        </span>
      );
  }
}

export function ClosedReasons({ reasons, issuer, place }: ClosedReasonsProps) {
  return (
    <>
      {reasons.map((reason, index) => (
        <span key={reason}>
          {index === 0 ? null : " "}
          <Sentence reason={reason} issuer={issuer} place={place} />
        </span>
      ))}
    </>
  );
}
