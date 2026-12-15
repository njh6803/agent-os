// 운영자 로그인 상태의 훅(portal-admin 티켓 03). 쿠키는 HttpOnly 라 화면은 로그인했는지를 "지금 누구인지"를 읽어서만 안다.

import useSWR, { type SWRResponse } from "swr";
import { readWhoAmI, type WhoAmI } from "../../../api/operator";

export const operatorKeys = {
  whoAmI: () => ["operator", "me"] as const,
};

/**
 * 지금 누구인지. 화면이 뜰 때 한 번 읽는다. 창 포커스나 시간 흐름으로 다시 읽지 않고 실패해도 다시 시도하지 않는다. 다시
 * 확인하는 때는 로그인 틀을 짓는 티켓 04 가 정한다.
 */
export function useWhoAmI(): SWRResponse<WhoAmI, unknown> {
  return useSWR(operatorKeys.whoAmI(), readWhoAmI, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    refreshInterval: 0,
    shouldRetryOnError: false,
  });
}
