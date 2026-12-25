// "회사 로그인 서버에 등록할 주소" 상자(portal-login-admin 티켓 07, 완성 화면 `mk-new.dc.html`, `mk-item-more.dc.html`). 지금 이름 칸에
// 적힌 이름으로 주소를 지어 적는 대로 바뀐다. 주소는 늘 손으로 고를 수 있는 글이고, 옆에 복사 단추가 선다. 주소의 틀을 받는 일은
// 쓰는 쪽이 하고 여기에는 그 읽기의 지금 상태를 넘긴다.
import { useId } from "react";
import type { components } from "@agent-os/widget-admin-client";
import {
  registrationAddresses,
  type RegistrationAddress,
} from "../../lib/login-server-form/addresses";
import { CopyButton } from "../molecules/CopyButton";

type Addresses = components["schemas"]["LoginServerAddresses"];
type Logout = components["schemas"]["LoginServerLogout"];

/** 주소의 틀을 읽는 일의 지금 상태. 서버가 틀을 답하지 못했으면 `ready` 의 `addresses` 가 null 이다. */
export type AddressesRead =
  | { readonly kind: "loading" }
  | { readonly kind: "failed" }
  | { readonly kind: "ready"; readonly addresses: Addresses | null };

interface RegistrationAddressesProps {
  readonly read: AddressesRead;
  readonly name: string;
  readonly logout: Logout;
}

const LOADING = "등록할 주소를 불러오는 중이다.";
const READ_FAILED = "등록할 주소를 불러오지 못했다. 잠시 뒤 이 화면을 다시 연다.";
const NO_TEMPLATE =
  "위젯 테스트 페이지의 서버가 답하지 않아 등록할 주소를 보이지 못한다. 그 서버가 켜진 뒤 이 화면을 다시 연다.";
const NO_NAME = "아래에 이름을 적으면 등록할 주소가 여기에 나온다.";
const NOT_ACCEPTED =
  "위젯 테스트 페이지의 주소가 https://로 시작하지 않아 사이트의 로그인 주소로 저장되지 않는다. 위젯 테스트 페이지의 설정 파일에서 공개 주소(public_origin)를 고친다.";

function Address({ address }: { readonly address: RegistrationAddress }) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1">
      <span id={labelId} className="text-small font-medium">
        {address.label}
      </span>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 font-mono text-mono text-text-muted wrap-anywhere">
          {address.before}
          <b className="font-semibold text-text">{address.name}</b>
          {address.after}
        </span>
        <CopyButton text={address.url} label={address.label} />
      </div>
    </div>
  );
}

function Note({ text }: { readonly text: string }) {
  return <p className="text-small text-text-muted">{text}</p>;
}

function body({ read, name, logout }: RegistrationAddressesProps) {
  if (read.kind === "loading") {
    return <Note text={LOADING} />;
  }
  if (read.kind === "failed") {
    return <Note text={READ_FAILED} />;
  }
  if (read.addresses === null) {
    return <Note text={NO_TEMPLATE} />;
  }
  const list = registrationAddresses(read.addresses, name, logout);
  if (list === null) {
    return <Note text={NO_NAME} />;
  }
  return (
    <>
      {list.map((address) => (
        <Address key={address.label} address={address} />
      ))}
      {read.addresses.accepted_by_sites ? null : <Note text={NOT_ACCEPTED} />}
    </>
  );
}

export function RegistrationAddresses(props: RegistrationAddressesProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex max-w-content flex-col gap-4 rounded-l border border-border bg-bg-raised p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-body font-semibold">
          회사 로그인 서버에 등록할 주소
        </h2>
        <Note text="회사의 로그인 서버 담당자에게 전해 등록해 달라고 한다. 글자 하나까지 같아야 로그인된다." />
      </div>
      {body(props)}
    </section>
  );
}
