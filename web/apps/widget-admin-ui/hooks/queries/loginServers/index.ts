// 로그인 서버의 훅(portal-login-admin 티켓 06·07·08·09). 목록을 다시 읽는 때는 화면이 뜰 때, "새로 고침"을 누를 때, 이 화면에서 등록이나
// 고치기나 지우기가 된 때다. 창에 초점이 돌아오거나 연결이 되살아나는 것으로는 다시 읽지 않는다(사이트 목록 `../sites` 와 같다). 등록 화면도
// 같은 키로 읽어 회사에 등록할 주소의 틀을 얻는다. 항목 하나는 이름마다의 키이고, 항목 화면은 처음 받은 값으로 양식을 세운다(사이트
// 화면 `../site` 와 같다). 그래서 다른 계정이 고친 것은 낡은 저장 번호의 저장이 충돌로 거절될 때 알고, "새로 불러오기"(`useReload…`)가
// 새 값으로 양식을 다시 세운다.

import { useCallback } from "react";
import useSWR, { useSWRConfig } from "swr";
import {
  deleteLoginServer,
  readLoginServer,
  readLoginServers,
  registerLoginServer,
  saveLoginServer,
  type DeleteLoginServerResult,
  type LoginServerCreate,
  type LoginServerDetail,
  type LoginServerList,
  type LoginServerUpdate,
  type RegisterLoginServerResult,
  type SaveLoginServerResult,
} from "../../../api/operator";
import type { LoginServerChoices } from "../../../lib/site-form/form";
import { isSiteKey } from "../site";

export const loginServerKeys = {
  list: () => ["operator", "login-servers"] as const,
  one: (name: string) => ["operator", "login-server", name] as const,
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
 * 사이트 화면의 "로그인 서버" 칸이 고를 수 있는 것(portal-login-admin 티켓 10·11). 화면이 뜰 때 목록을 받는다. 읽어 둔 목록이 있으면
 * 다시 확인하다 실패해도 그것을 보인다.
 */
export function useLoginServerChoices(): LoginServerChoices {
  const { data, error } = useLoginServers();
  if (data !== undefined) {
    return {
      kind: "ready",
      servers: data.login_servers.map(({ name, logout }) => ({ name, logout })),
      addresses: data.addresses,
    };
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

/** 항목 하나. 없는 이름은 `error` 의 `status` 가 404 다. 이미 보인 값을 다시 확인하는 동안 그 값을 지우지 않는다. */
export function useLoginServer(name: string) {
  return useSWR<LoginServerDetail, unknown>(
    loginServerKeys.one(name),
    () => readLoginServer(name),
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      shouldRetryOnError: false,
    },
  );
}

/**
 * 항목을 서버에서 새로 읽어 읽은 값으로 넣는 처리기. 새로 읽었으면 true, 읽지 못했으면 false 이고 읽은 값은 그대로다. SWR 의
 * `mutate()` 로는 다시 읽기의 성공과 실패를 가를 수 없어 직접 읽는다(`../site`).
 */
export function useReloadLoginServer(name: string): () => Promise<boolean> {
  const { mutate } = useSWRConfig();
  return useCallback(async () => {
    try {
      const fresh = await readLoginServer(name);
      await mutate(loginServerKeys.one(name), fresh, { revalidate: false });
      return true;
    } catch {
      return false;
    }
  }, [mutate, name]);
}

/**
 * 고치기를 보내는 처리기. 저장이 되면 서버가 답한 항목을 그 항목의 (새) 이름의 키에 넣고, 목록을 다시 읽게 한다. 이름을 바꾼 저장이면
 * 새 이름의 화면이 읽기를 기다리지 않고 선다. 옛 이름의 키는 이 화면이 아직 그리고 있어 여기서 비우지 않는다(`useForgetLoginServer`).
 * 이름을 바꾸면 서버가 그 항목을 쓰는 사이트의 로그인 주소와 저장 번호도 바꾸므로, 읽어 둔 사이트 값을 비운다. 남기면 사이트 화면이
 * 옛 값으로 양식을 세워 운영자가 자기 저장 때문에 충돌을 본다. 답이 늦게 와 사이트 화면이 떠 있으면 그 화면은 다시 읽는다. 읽던 중이던
 * 답은 SWR 이 버리므로, 다시 읽지 않으면 화면이 "불러오는 중"에 남는다(서 있던 양식은 `useSite` 가 지킨다).
 */
export function useSaveLoginServer(
  name: string,
): (body: LoginServerUpdate) => Promise<SaveLoginServerResult> {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (body) => {
      const result = await saveLoginServer(name, body);
      if (result.kind === "saved") {
        await mutate(loginServerKeys.one(result.detail.login_server.name), result.detail, {
          revalidate: false,
        });
        void mutate(loginServerKeys.list());
        if (result.detail.login_server.name !== name) {
          void mutate(isSiteKey, undefined);
        }
      }
      return result;
    },
    [mutate, name],
  );
}

/**
 * 지우기를 보내는 처리기. 지워지면 목록의 읽은 값을 비워 지운 항목이 잠깐도 보이지 않게 한다. 항목의 읽은 값은 화면이 아직 그리고
 * 있어 여기서 비우지 않는다(`useForgetLoginServer`).
 */
export function useDeleteLoginServer(
  name: string,
): (saveNumber: string) => Promise<DeleteLoginServerResult> {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (saveNumber) => {
      const result = await deleteLoginServer(name, saveNumber);
      if (result.kind === "deleted") {
        void mutate(loginServerKeys.list(), undefined);
      }
      return result;
    },
    [mutate, name],
  );
}

/**
 * 항목 하나의 읽은 값을 비우는 처리기. 이름을 바꾼 뒤 옛 이름의 키를, 지운 뒤 지운 이름의 키를 비운다. 남겨 두면 그 이름을 새로 등록하고 열었을 때 옛 항목의
 * 값이 먼저 보인다. 저장하는 중에 떠났다가 옛 이름의 화면으로 돌아와 그 화면이 떠 있으면 다시 읽어 없는 이름이라고 말한다. 그 화면에
 * 적던 값은 버려지는데, 그 이름은 이제 없어 저장할 수 없다. 다시 읽지 않으면 없어진 이름의 옛 양식이 그대로 남거나, 다른 까닭으로 다시
 * 그려질 때 "불러오는 중"에 남는다.
 */
export function useForgetLoginServer(): (name: string) => void {
  const { mutate } = useSWRConfig();
  return useCallback(
    (name) => {
      void mutate(loginServerKeys.one(name), undefined);
    },
    [mutate],
  );
}
