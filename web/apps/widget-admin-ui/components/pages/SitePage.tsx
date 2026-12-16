// 사이트 하나의 화면(portal-admin 티켓 07). 사이트를 읽어 와 고치는 화면(`SiteEditor`)에 넘기고, 저장은 훅이 준 처리기로 보낸다.
// 읽는 동안과 읽지 못했을 때(없는 사이트, 서버에 닿지 못함)의 모양도 여기서 정한다. 저장하지 못했을 때의 안내는 티켓 08 이다.
//
// 이미 보인 사이트를 다시 확인하는 동안(`isValidating`)에는 보인 것을 지우지 않는다. 처음 가져오는 동안(`isLoading`)만 기다리는 글을 둔다.

"use client";

import { Button } from "@agent-os/ui";
import Link from "next/link";
import { RequestFailure } from "../../api/failure";
import { useLinks } from "../../hooks/links";
import { useSaveSite, useSite } from "../../hooks/queries/site";
import { SiteEditor } from "../organisms/SiteEditor";

export function SitePage({ name }: { readonly name: string }) {
  const site = useSite(name);
  const save = useSaveSite(name);
  const links = useLinks();

  if (site.data !== undefined) {
    return (
      <SiteEditor
        key={name}
        site={site.data}
        portalLink={links?.portalLink ?? null}
        onSave={save}
      />
    );
  }
  if (site.isLoading || site.error === undefined) {
    return (
      <p role="status" className="text-body text-text-muted">
        사이트를 불러오는 중이다.
      </p>
    );
  }
  const missing = site.error instanceof RequestFailure && site.error.status === 404;
  return (
    <div className="flex flex-col items-start gap-4">
      <Link
        href="/sites"
        className="rounded-s text-small text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        사이트 목록
      </Link>
      <h1 className="font-mono text-title wrap-anywhere">{name}</h1>
      <p role="alert" className="text-body">
        {missing ? "이 이름의 사이트가 없다." : "사이트를 불러오지 못했다. 잠시 뒤 다시 불러온다."}
      </p>
      {missing ? null : (
        <Button
          variant="secondary"
          onClick={() => {
            void site.mutate();
          }}
        >
          다시 불러오기
        </Button>
      )}
    </div>
  );
}
