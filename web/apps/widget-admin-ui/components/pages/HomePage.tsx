// 첫 화면(portal-admin 티켓 03). 같은 출처의 중계로 "지금 누구인지"를 묻고 계정 이름 한 줄이나 로그인하지 않았다는 한 줄을
// 보인다. 틀과 "로그인이 필요하다" 화면은 티켓 04 가 짓는다. 서버가 로그인을 확인하지 못한 것은 로그인하지 않은 것과 다르게
// 말한다. 로그인한 사람에게 로그인하지 않았다고 하면 안 되기 때문이다.

"use client";

import { useWhoAmI } from "../../hooks/queries/operator";

export function HomePage() {
  const { data, error, isLoading } = useWhoAmI();
  return (
    <main className="p-4">
      <p className="text-body text-text">{lineOf({ data, error, isLoading })}</p>
    </main>
  );
}

function lineOf(state: Pick<ReturnType<typeof useWhoAmI>, "data" | "error" | "isLoading">): string {
  if (state.isLoading) {
    return "로그인을 확인하는 중";
  }
  if (state.error !== undefined || state.data === undefined) {
    return "로그인을 확인하지 못했다";
  }
  return state.data.kind === "signed-in" ? state.data.name : "로그인하지 않았다";
}
