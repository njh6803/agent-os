// 사이트 하나를 읽고 저장하는 훅(portal-admin 티켓 07·08). 읽은 것은 SWR 이 든다. 저장이 되면 서버가 돌려준 사이트를 같은 키에 넣어,
// 목록에서 돌아왔다가 다시 열 때 저장하기 전의 값이 잠깐 보이지 않게 한다. 다만 화면은 처음 받은 값으로 양식을 세우고 다시 확인해
// 온 값으로는 다시 세우지 않는다. 그 사이 다른 계정이 저장했다면 낡은 저장 번호로 저장하게 되어 충돌로 거절되고, 화면이 "새로 불러오기"로
// 읽은 값을 새로 받아(`useReloadSite`) 양식을 다시 세운다(`SitePage`). SWR 의 `mutate()` 는 다시 읽기가 실패해도 낡은 값을 돌려주어
// (swr 2.5.1 의 `internalMutate` 가 재검증 뒤에 `get().data` 를 돌려주는 것을 소스에서 읽었다) 성공과 실패를 가를 수 없으므로 직접 읽는다.

import { useCallback } from "react";
import useSWR, { useSWRConfig } from "swr";
import {
  deleteSite,
  readSite,
  registerSite,
  saveSite,
  type DeleteResult,
  type SaveResult,
  type Site,
  type SiteCreate,
  type SiteUpdate,
} from "../../../api/site";
import { siteKeys as listKeys } from "../sites";

export const siteKeys = {
  one: (name: string) => ["operator", "site", name] as const,
};

/** 어느 사이트든 사이트 하나를 읽은 키인가. */
export function isSiteKey(key: unknown): boolean {
  return Array.isArray(key) && key[0] === "operator" && key[1] === "site";
}

/**
 * 사이트 하나. 없는 사이트는 `error` 의 `status` 가 404 다. 이미 보인 값을 다시 확인하는 동안 그 값을 지우지 않는다. 읽은 값이 뒤에서
 * 비워져도(로그인 서버의 이름 바꾸기, `useSaveLoginServer`) 직전 값을 계속 보인다(`keepPreviousData`). 그래서 서 있는 양식과 저장하지
 * 않은 바뀜이 남는다. 이름을 바꾼 로그인 서버를 쓰던 사이트면 서버가 저장 번호를 올렸으므로, 저장은 충돌로 거절되고 "새로 불러오기"로 새
 * 값을 받는다. 다른 이름의 값이 보이지 않게 쓰는 쪽(`SitePage`)은 이름마다 새로 선다.
 */
export function useSite(name: string) {
  return useSWR<Site>(siteKeys.one(name), () => readSite(name), {
    keepPreviousData: true,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
}

/**
 * 사이트를 서버에서 새로 읽어 읽은 값으로 넣는 처리기. 새로 읽었으면 true, 읽지 못했으면 false 이고 읽은 값은 그대로다.
 * 읽지 못했을 때 화면이 바뀜을 버리지 않으려고 성공 여부를 이 값으로 가른다.
 */
export function useReloadSite(name: string): () => Promise<boolean> {
  const { mutate } = useSWRConfig();
  return useCallback(async () => {
    try {
      const fresh = await readSite(name);
      await mutate(siteKeys.one(name), fresh, { revalidate: false });
      return true;
    } catch {
      return false;
    }
  }, [mutate, name]);
}

/**
 * 등록을 보내는 처리기. 등록이 되면 서버가 돌려준 사이트를 그 이름의 키에 넣어, 곧바로 그 사이트의 화면을 열 때 읽기를 기다리지
 * 않게 하고, 사이트 목록의 읽은 값은 비워 새 사이트가 든 목록을 다시 읽게 한다. 목록은 이 화면이 그리지 않으므로 다시 읽기를
 * 막지 않는다. 막으면 SWR 의 중복 요청 표지가 남아, 목록을 막 읽은 직후 돌아온 화면이 다시 읽지 않는다.
 */
export function useRegisterSite(): (body: SiteCreate) => Promise<SaveResult> {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (body) => {
      const result = await registerSite(body);
      if (result.kind === "saved") {
        await mutate(siteKeys.one(result.site.name), result.site, { revalidate: false });
        await mutate(listKeys.list(), undefined);
      }
      return result;
    },
    [mutate],
  );
}

/**
 * 지우기를 보내는 처리기. 받은 저장 번호를 그대로 싣는다. 지워지면 읽은 값과 사이트 목록의 읽은 값을 비워, 지운 사이트가 목록이나
 * 같은 이름의 화면에 낡은 값으로 남지 않게 한다. 지운 사이트의 키는 이 화면이 아직 그리고 있어 다시 읽으면 없는 사이트(404)를
 * 읽게 되므로 다시 읽기를 막고, 목록의 키는 그리지 않으므로 막지 않는다(등록과 같은 까닭).
 */
export function useDeleteSite(name: string): (saveNumber: string) => Promise<DeleteResult> {
  const { mutate } = useSWRConfig();
  return useCallback(
    async (saveNumber) => {
      const result = await deleteSite(name, saveNumber);
      if (result.kind === "deleted") {
        await mutate(siteKeys.one(name), undefined, { revalidate: false });
        await mutate(listKeys.list(), undefined);
      }
      return result;
    },
    [mutate, name],
  );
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
