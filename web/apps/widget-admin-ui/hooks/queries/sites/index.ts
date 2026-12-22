// 사이트 목록의 훅(portal-admin 티켓 06). 읽은 것은 SWR 이 들고, 이 훅은 화면이 쓰는 모양으로 내놓는다. 다시 읽는 때는 화면이 뜰
// 때와 "새로 고침"을 누를 때뿐이다. 창 포커스나 시간 흐름이나 실패로는 다시 읽지 않는다. 운영자가 다른 운영자의 바뀜을 보려고
// 누르는 단추가 있으므로, 알아서 다시 읽어 줄이 움직이게 두지 않는다.

import { useCallback } from "react";
import useSWR from "swr";
import { readSites, type SiteSummary } from "../../../api/operator";

export const siteKeys = {
  list: () => ["operator", "sites"] as const,
};

export interface SitesRead {
  /** 읽은 줄들. 아직 읽지 못했으면 없다. */
  readonly data: readonly SiteSummary[] | undefined;
  /** 마지막 읽기의 실패. 없으면 undefined 다. */
  readonly error: unknown;
  /** 읽는 중이다. 이미 보인 것을 다시 읽는 중도 든다. */
  readonly isValidating: boolean;
  /** 목록을 다시 받아 온다. */
  readonly refresh: () => void;
}

export function useSites(): SitesRead {
  const { data, error, isValidating, mutate } = useSWR<readonly SiteSummary[], unknown>(
    siteKeys.list(),
    readSites,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      refreshInterval: 0,
      shouldRetryOnError: false,
    },
  );
  const refresh = useCallback(() => {
    void mutate();
  }, [mutate]);
  return { data, error, isValidating, refresh };
}
