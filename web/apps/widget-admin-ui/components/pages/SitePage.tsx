// 사이트 하나의 화면(portal-admin 티켓 07·08). 사이트를 읽어 와 고치는 화면(`SiteEditor`)에 넘기고, 저장은 훅이 준 처리기로 보낸다.
// 읽는 동안과 읽지 못했을 때(없는 사이트, 서버에 닿지 못함)의 모양도 여기서 정한다. 저장하지 못했을 때의 안내는 `SiteEditor` 가 한다.
//
// 이미 보인 사이트를 다시 확인하는 동안(`isValidating`)에는 보인 것을 지우지 않는다. 처음 가져오는 동안(`isLoading`)만 기다리는 글을 둔다.

"use client";

import { Button } from "@agent-os/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DeleteResult } from "../../api/site";
import { RequestFailure } from "../../api/failure";
import { useLinks } from "../../hooks/links";
import { useLoginServerChoices } from "../../hooks/queries/loginServers";
import { useDeleteSite, useReloadSite, useSaveSite, useSite } from "../../hooks/queries/site";
import { SiteEditor } from "../organisms/SiteEditor";

export function SitePage({ name }: { readonly name: string }) {
  // 다른 이름의 화면은 처음부터 새로 선다. `useSite` 가 보이는 직전 값이 앞 사이트의 것이 되지 않는다.
  return <SiteScreen key={name} name={name} />;
}

function SiteScreen({ name }: { readonly name: string }) {
  const site = useSite(name);
  const save = useSaveSite(name);
  const reloadSite = useReloadSite(name);
  const deleteSite = useDeleteSite(name);
  const router = useRouter();
  const links = useLinks();
  const loginServers = useLoginServerChoices();
  // 새로 불러올 때마다 올려 양식을 새로 세운다. 양식은 처음 받은 값으로만 서기 때문이다.
  const [generation, setGeneration] = useState(0);

  async function reload(): Promise<void> {
    // 새로 읽지 못했으면 이 화면의 바뀜을 버리지 않는다. 운영자가 다시 누를 수 있다.
    if (await reloadSite()) {
      setGeneration((count) => count + 1);
    }
  }

  async function remove(saveNumber: string): Promise<DeleteResult> {
    const result = await deleteSite(saveNumber);
    if (result.kind === "deleted") {
      router.push("/sites");
    }
    return result;
  }

  if (site.data !== undefined) {
    return (
      <SiteEditor
        key={`${name}-${String(generation)}`}
        site={site.data}
        portalLink={links?.portalLink ?? null}
        onSave={save}
        onReload={reload}
        onDelete={remove}
        loginServers={loginServers}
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
