// 로그인 서버의 훅(portal-login-admin 티켓 06·07). 목록을 다시 읽는 때는 화면이 뜰 때, "새로 고침"을 누를 때, 이 화면에서 등록이 된
// 때다. 창에 초점이 돌아오거나 연결이 되살아나는 것으로는 다시 읽지 않는다(사이트 목록 `../sites` 와 같다). 등록 화면도 같은 키로
// 읽어 회사에 등록할 주소의 틀을 얻는다.

import { useCallback } from "react";
import useSWR, { useSWRConfig } from "swr";
import {
  readLoginServers,
  registerLoginServer,
  type LoginServerCreate,
  type LoginServerList,
  type RegisterLoginServerResult,
} from "../../../api/operator";
import type { LoginServerChoices } from "../../../lib/site-form/form";

export const loginServerKeys = {
  list: () => ["operator", "login-servers"] as const,
};

export interface LoginServersRead {
  /** 읽은 목록과 주소의 틀. 아직 읽지 못했으면 없다. */
  readonly data: LoginServerList | undefined;
  /** 마지막 읽기의 실패. 없으면 undefined 다. */
  readonly error: unknown;
  /** 읽는 중이다. 이미 보인 것을 다시 읽는 중도 든다. */
  readonly isValidating: boolean;
  /** 목록을 다시 받아 온다. */
  readonly refresh: () => void;
}

export function useLoginServers(): LoginServersRead {
  const { data, error, isValidating, mutate } = useSWR<LoginServerList, unknown>(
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

/**
 * 사이트 화면의 "로그인 서버" 칸이 고를 수 있는 것(portal-login-admin 티켓 10). 화면이 뜰 때 목록을 받는다. 읽어 둔 목록이 있으면 다시
 * 확인하다 실패해도 그것을 보인다.
 */
export function useLoginServerChoices(): LoginServerChoices {
  const { data, error } = useLoginServers();
  if (data !== undefined) {
    return { kind: "ready", names: data.login_servers.map((server) => server.name) };
  }
  return error === undefined ? { kind: "loading" } : { kind: "failed" };
}

/**
 * 등록을 보내는 처리기. 등록이 되면 새 항목이 든 목록을 다시 읽게 한다. 읽은 값은 비우지 않는다. 등록 화면이 같은 키로 주소의 틀을
 * 그리고 있어, 비우면 다음 화면으로 옮겨 가기 전에 주소 상자가 "불러오는 중"이 된다. 다시 읽기를 기다리지 않아 옮겨 가는 것이
 * 늦지 않는다. 키만 주는 `mutate` 는 SWR 의 중복 요청 표지를 지우므로, 곧 뜬 목록 화면은 등록 전에 보낸 요청에 묶이지 않는다. 새
 * 답이 올 때까지는 읽어 둔 옛 목록이 보인다.
 */
export function useRegisterLoginServer(): (
  body: LoginServerCreate,
) => Promise<RegisterLoginServerResult> {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (body) => {
      const result = await registerLoginServer(body);
      if (result.kind === "saved") {
        void mutate(loginServerKeys.list());
      }
      return result;
    },
    [mutate],
  );
}
