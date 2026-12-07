"use client";

// 위젯 페이지(iframe 방식과 URL 방식). 사이트가 iframe 의 질의나 창의 주소로 준 임베드 설정을 읽고, 문서 뿌리(html)에 테마·모드·보통 밀도를 단 뒤
// 위젯 한 벌(ConnectedWidget)을 그린다(web-widget 명세 "임베드"와 "테마·모드·밀도·글꼴"). 잘못 준 질의는 하나마다 그
// 이름을 든 console.error 로 남는다. 최종 사용자 경로의 기준 주소는 자기 페이지의 출처이고, 토큰은 묻는 상대(다른 문서 안이면 부모 창, 최상위 창이면 자기를 연 창)에
// postMessage 로 묻는다(lib/token.ts). 최상위 창(URL 방식)이면 창 전체가 위젯이라 떠 있지 않은 모양(`window`)으로 서고,
// 문서의 제목을 위젯 설정의 탭 제목(없으면 위젯의 이름)으로 바꾼다. 토큰을 받아 줄 허용 출처와 요청 글자 수 상한은 열릴 때
// 같은 출처의 값 파일로 받고(lib/runtime.ts), 질의 `site` 가 있으면 그 사이트의 위젯 설정도 같은 출처에서 받는다
// (hooks/queries/receiving). 둘을 받기 전에는 토큰을 묻지 않는다.
//
// 질의는 브라우저의 주소에서 읽는다. 페이지는 빌드 때 미리 그려지고 그때는 주소가 없어(서버 스냅숏 null) 빈 몸으로
// 나가며, 하이드레이션 뒤 그린다. 속성은 그림을 칠하기 전(useLayoutEffect)에 달아 기본 테마로 한 번 칠해지지 않게 한다.
//
// 어떤 테마와 처음 밝기로 그릴지는 위젯 한 벌(ConnectedWidget)이 질의와 위젯 설정에서 정해 알려 오고(`onAppearance`),
// 여기서 문서 뿌리에 단다. 보통 밀도는 이 페이지가 열려 있는 동안 늘 달려 있다.
//
// 위젯의 CSS 와 글꼴 CSS 는 여기서 전역으로 싣는다. app/layout.tsx 에서 import 하면 층 경계가 막는다(ADR 0024).
import "@agent-os/ui/fonts.css";
import "../../styles/widget.css";
import { useCallback, useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import type { EmbedConnection } from "../../lib/connection";
import { readEmbed } from "../../lib/embed";
import { isOpenedWindow, requestToken } from "../../lib/token";
import { ConnectedWidget, type Appearance } from "./ConnectedWidget";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
  };
}

export function WidgetPage() {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => null,
  );
  const read = useMemo(() => {
    if (search === null) {
      return null;
    }
    const params = new URLSearchParams(search);
    const { embed, problems } = readEmbed((name) => params.get(name));
    return {
      embed,
      problems: problems.map((problem) => `위젯 질의 ${problem.name}: ${problem.reason}`),
    };
  }, [search]);
  // 주소가 없는 빌드 때의 그림에서는 짓지 않는다.
  const hydrated = search !== null;
  const connection = useMemo<EmbedConnection | null>(
    () =>
      hydrated
        ? {
            baseUrl: new URL(window.location.origin),
            token: (origins, reason) => requestToken(origins, reason),
          }
        : null,
    [hydrated],
  );

  // 최상위 창(URL 방식)이면 창 전체가 위젯이다. 주소가 없는 빌드 때의 그림에서는 창을 알 수 없어 늘 iframe 방식의 모양이다.
  const opened = hydrated && isOpenedWindow();
  const onTitle = useCallback((title: string) => {
    document.title = title;
  }, []);

  const onAppearance = useCallback(({ theme, mode }: Appearance) => {
    const root = document.documentElement;
    root.dataset["theme"] = theme;
    if (mode === null) {
      delete root.dataset["mode"];
    } else {
      root.dataset["mode"] = mode;
    }
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset["density"] = "regular";
    return () => {
      delete root.dataset["theme"];
      delete root.dataset["mode"];
      delete root.dataset["density"];
    };
  }, []);

  if (read === null) {
    return null;
  }
  return (
    <ConnectedWidget
      embed={read.embed}
      problems={read.problems}
      connection={connection}
      onAppearance={onAppearance}
      shape={opened ? "window" : "floating"}
      onTitle={opened ? onTitle : undefined}
    />
  );
}
