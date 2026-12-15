// 사이트 하나의 화면의 자리(portal-admin 티켓 04). 본문은 티켓 07 과 09 가 채운다. 지금은 사이트 이름을 제목으로만 보인다.

export function SitePage({ name }: { readonly name: string }) {
  return <h1 className="text-title wrap-anywhere">{name}</h1>;
}
