// 사이트 하나를 읽고 저장하는 훅(portal-admin 티켓 07). 읽은 것은 SWR 이 든다. 저장이 되면 서버가 돌려준 사이트를 같은 키에 넣어,
// 목록에서 돌아왔다가 다시 열 때 저장하기 전의 값이 잠깐 보이지 않게 한다. 다만 화면은 처음 받은 값으로 양식을 세우고 다시 확인해
// 온 값으로는 다시 세우지 않는다. 그 사이 다른 계정이 저장했다면 낡은 저장 번호로 저장하게 되어 충돌로 거절되고, 그 길은 티켓 08이 맡는다.

import { useCallback } from "react";
import useSWR, { useSWRConfig } from "swr";
import { readSite, saveSite, type SaveResult, type Site, type SiteUpdate } from "../../../api/site";

export const siteKeys = {
  one: (name: string) => ["operator", "site", name] as const,
};

/** 사이트 하나. 없는 사이트는 `error` 의 `status` 가 404 다. 이미 보인 값을 다시 확인하는 동안 그 값을 지우지 않는다. */
export function useSite(name: string) {
  return useSWR<Site>(siteKeys.one(name), () => readSite(name), {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
}

/** 저장을 보내는 처리기. 저장이 되면 읽은 값을 서버가 돌려준 사이트로 바꾼다. */
export function useSaveSite(name: string): (body: SiteUpdate) => Promise<SaveResult> {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (body) => {
      const result = await saveSite(name, body);
      if (result.kind === "saved") {
        await mutate(siteKeys.one(name), result.site, { revalidate: false });
      }
      return result;
    },
    [mutate, name],
  );
}
