// 화면이 링크로 만들 주소 둘(관리 화면, 위젯 테스트 페이지)을 브라우저에서 받는 훅. 서버가 요청마다 환경에서 읽어 넘긴 시작
// 값(`StartValuesProvider`)이 있으면 그대로 쓰고, 없으면 지금 화면과 같은 이름으로 짓는다(`lib/links.ts`). 지금 화면의 이름은
// 서버가 모르는 브라우저의 값이라, 서버에서 그릴 때는 주소를 짓지 않고 null 을 돌려준다.

"use client";

import { createContext, type ReactNode, use, useMemo, useSyncExternalStore } from "react";
import { adminLink, portalLink } from "../../lib/links";
import type { StartValues } from "../../lib/start-values";

export interface Links {
  readonly adminLink: string;
  readonly portalLink: string;
}

const StartValuesContext = createContext<StartValues>({ adminAddress: null, portalAddress: null });

export function StartValuesProvider({
  values,
  children,
}: {
  readonly values: StartValues;
  readonly children: ReactNode;
}) {
  return <StartValuesContext value={values}>{children}</StartValuesContext>;
}

function subscribe(): () => void {
  // 지금 화면의 출처는 이 문서가 사는 동안 바뀌지 않는다.
  return () => undefined;
}

function currentOrigin(): string {
  return location.origin;
}

function serverOrigin(): null {
  return null;
}

/** 주소 둘. 지금 화면의 출처를 모르는 서버 렌더에서는 null 이다. */
export function useLinks(): Links | null {
  const values = use(StartValuesContext);
  const origin = useSyncExternalStore(subscribe, currentOrigin, serverOrigin);
  return useMemo(() => {
    if (origin === null) {
      return null;
    }
    const place = new URL(origin);
    return {
      adminLink: adminLink(values.adminAddress, place),
      portalLink: portalLink(values.portalAddress, place),
    };
  }, [origin, values]);
}
