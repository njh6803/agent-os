// 로그인 서버 하나의 화면(portal-login-admin 티켓 08). 항목을 읽어 와 고치는 화면(`LoginServerEditor`)에 넘기고, 저장은 훅이 준
// 처리기로 보낸다. 읽는 동안과 읽지 못했을 때(없는 이름, 서버에 닿지 못함)의 모양도 여기서 정한다(사이트 화면 `SitePage` 와 같다).
//
// 이름을 바꿔 저장하면 새 이름의 주소로 갈아 끼워 옮겨 간다(`replace`, 옛 주소는 이제 없다). 새 이름의 키에는 서버가 답한 값이 이미
// 들어 있어 기다림 없이 선다. 옛 이름의 읽은 값은 이 화면을 떠날 때 비운다. 지금 비우면 화면이 "불러오는 중"으로 바뀐다. 저장하는 중에
// 운영자가 다른 곳으로 갔으면 늦게 온 성공 답이 그 사람을 끌어오지 않는다.
//
// 지워지면 목록으로 옮겨 가고, 지운 이름의 읽은 값도 이 화면을 떠날 때 비운다(티켓 09).

"use client";

import { Button } from "@agent-os/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type {
  DeleteLoginServerResult,
  LoginServerUpdate,
  SaveLoginServerResult,
} from "../../api/operator";
import { RequestFailure } from "../../api/failure";
import {
  useDeleteLoginServer,
  useForgetLoginServer,
  useLoginServer,
  useReloadLoginServer,
  useSaveLoginServer,
} from "../../hooks/queries/loginServers";
import { LOGIN_SERVERS_PATH, loginServerPath } from "../../lib/paths";
import { LoginServerEditor } from "../organisms/LoginServerEditor";

export function LoginServerPage({ name }: { readonly name: string }) {
  // 다른 이름의 화면은 처음부터 새로 선다. 세대 번호와 떠남 표시가 앞 이름의 것을 잇지 않는다.
  return <LoginServerScreen key={name} name={name} />;
}

function LoginServerScreen({ name }: { readonly name: string }) {
  // SWR 은 화면이 읽은 항목이 바뀔 때만 다시 그린다. 캐시에 있던 값으로 섰고 그 값이 그대로인 화면은 값이 비는 것만으로는 다시
  // 그리지 않는다(2.5.1 은 첫 렌더의 값과 견준다). 저장하는 중에 떠났다가 돌아온 화면이 값이 비워진 뒤의 오류를 보이려면 셋을 늘 읽는다.
  const { data, error, isLoading, mutate } = useLoginServer(name);
  const save = useSaveLoginServer(name);
  const reloadServer = useReloadLoginServer(name);
  const remove = useDeleteLoginServer(name);
  const forget = useForgetLoginServer();
  const router = useRouter();
  // 새로 불러올 때마다 올려 양식을 새로 세운다. 양식은 처음 받은 값으로만 서기 때문이다.
  const [generation, setGeneration] = useState(0);
  const left = useRef(false);
  // 이 이름의 항목이 없어졌다(이름을 바꿨거나 지웠다).
  const gone = useRef(false);

  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      if (gone.current) {
        gone.current = false;
        forget(name);
      }
    };
  }, [name, forget]);

  /** 이 이름이 없어진 뒤 `leave` 로 옮겨 간다. 이미 떠난 뒤면 읽은 값만 비우고 끌어오지 않는다. */
  function moveOn(leave: () => void): void {
    if (left.current) {
      forget(name);
    } else {
      gone.current = true;
      leave();
    }
  }

  async function onSave(body: LoginServerUpdate): Promise<SaveLoginServerResult> {
    const result = await save(body);
    if (result.kind === "saved" && result.detail.login_server.name !== name) {
      const to = loginServerPath(result.detail.login_server.name);
      moveOn(() => {
        router.replace(to);
      });
    }
    return result;
  }

  async function onDelete(saveNumber: string): Promise<DeleteLoginServerResult> {
    const result = await remove(saveNumber);
    if (result.kind === "deleted") {
      moveOn(() => {
        router.push(LOGIN_SERVERS_PATH);
      });
    }
    return result;
  }

  async function reload(): Promise<void> {
    // 새로 읽지 못했으면 이 화면의 바뀜을 버리지 않는다. 운영자가 다시 누를 수 있다.
    if (await reloadServer()) {
      setGeneration((count) => count + 1);
    }
  }

  if (data !== undefined) {
    return (
      <LoginServerEditor
        key={`${name}-${String(generation)}`}
        server={data.login_server}
        addresses={{ kind: "ready", addresses: data.addresses }}
        onSave={onSave}
        onReload={reload}
        onDelete={onDelete}
      />
    );
  }
  if (isLoading || error === undefined) {
    return (
      <p role="status" className="text-body text-text-muted">
        로그인 서버를 불러오는 중이다.
      </p>
    );
  }
  const missing = error instanceof RequestFailure && error.status === 404;
  return (
    <div className="flex flex-col items-start gap-4">
      <Link
        href={LOGIN_SERVERS_PATH}
        className="rounded-s text-small text-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
      >
        로그인 서버 목록
      </Link>
      <h1 className="font-mono text-title wrap-anywhere">{name}</h1>
      <p role="alert" className="text-body">
        {missing
          ? "이 이름의 로그인 서버가 없다."
          : "로그인 서버를 불러오지 못했다. 잠시 뒤 다시 불러온다."}
      </p>
      {missing ? null : (
        <Button
          variant="secondary"
          onClick={() => {
            void mutate();
          }}
        >
          다시 불러오기
        </Button>
      )}
    </div>
  );
}
