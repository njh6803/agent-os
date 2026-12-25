// 로그인 서버 목록의 훅(portal-login-admin 티켓 06). 다시 읽는 때는 사이트 목록과 같다(`../sites`): 화면이 뜰 때와 "새로 고침"을
// 누를 때뿐이다.

import { useCallback } from "react";
import useSWR from "swr";
import { readLoginServers, type LoginServer } from "../../../api/operator";

export const loginServerKeys = {
  list: () => ["operator", "login-servers"] as const,
};

export interface LoginServersRead {
  /** 읽은 항목들. 아직 읽지 못했으면 없다. */
  readonly data: readonly LoginServer[] | undefined;
  /** 마지막 읽기의 실패. 없으면 undefined 다. */
  readonly error: unknown;
  /** 읽는 중이다. 이미 보인 것을 다시 읽는 중도 든다. */
  readonly isValidating: boolean;
  /** 목록을 다시 받아 온다. */
  readonly refresh: () => void;
}

export function useLoginServers(): LoginServersRead {
  const { data, error, isValidating, mutate } = useSWR<readonly LoginServer[], unknown>(
    loginServerKeys.list(),
    readLoginServers,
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
