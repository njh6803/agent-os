// 로그인 서버를 저장하기 앞의 확인 창(portal-login-admin 티켓 09, 완성 화면 `mk-rename.dc.html`, `mk-dialogs.dc.html`). 창이 열리면 첫
// 조작 요소에 포커스가 가고 Esc 도 취소다. 저장은 쓰는 쪽이 보낸다. 어느 창을 띄우는지는 `saveConfirmationOf` 가 정한다.
//
// - 로그인이 풀리는 창은 고친 칸의 이름을 들고 다시 로그인해야 한다고 말한다.
// - 이름 바꾸기 창은 셋을 말한다. 로그인이 풀린다(함께 고친 칸이 있으면 첫 줄이 그 이름을 든다), 회사에 새 주소를 등록할 때까지
//   로그인하지 못한다(새 주소와 복사 단추), 쓰는 사이트의 주소를 함께 고친다(쓰는 사이트가 있을 때만). 저장할 로그아웃 방식이
//   "로그인 서버에서도 함께"면 새 주소가 둘이고, 주소의 틀을 얻지 못했으면 주소 없이 말한다.
import { Button } from "@agent-os/ui";
import { Fragment } from "react";
import { registrationAddresses } from "../../lib/login-server-form/addresses";
import type { SaveConfirmation } from "../../lib/login-server-form/confirmation";
import type { LoginServerForm } from "../../lib/login-server-form/form";
import { AddressRow } from "../molecules/AddressRow";
import { Dialog } from "../molecules/Dialog";
import type { AddressesRead } from "./RegistrationAddresses";

const LOGINS_END = "이 로그인 서버로 로그인해 있던 사람은 모두 로그인이 풀린다.";
const REGISTER_ONE = "회사의 로그인 서버에 새 주소를 등록할 때까지 아무도 로그인하지 못한다.";
const REGISTER_TWO =
  "회사의 로그인 서버에 새 주소 둘을 등록할 때까지 아무도 로그인하지 못하고, 로그아웃한 뒤 돌아오지 못할 수 있다.";

interface SaveConfirmDialogProps {
  readonly confirmation: SaveConfirmation;
  /** 지금 양식. 새 주소와 저장할 로그아웃 방식을 여기서 읽는다. */
  readonly form: LoginServerForm;
  /** 이 로그인 서버를 쓰는 사이트. */
  readonly sites: readonly string[];
  readonly addresses: AddressesRead;
  readonly onCancel: () => void;
  readonly onSave: () => void;
}

function Actions({
  saveLabel,
  onCancel,
  onSave,
}: {
  readonly saveLabel: string;
  readonly onCancel: () => void;
  readonly onSave: () => void;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button variant="secondary" onClick={onCancel}>
        취소
      </Button>
      <Button variant="primary" onClick={onSave}>
        {saveLabel}
      </Button>
    </div>
  );
}

/** 창의 둘째 줄. 주소가 둘이면 어느 것인지 알게 이름을 위에 적고 복사 단추의 이름에도 싣는다. */
function RegisterItem({ form, addresses }: Pick<SaveConfirmDialogProps, "form" | "addresses">) {
  const list =
    addresses.kind === "ready" && addresses.addresses !== null
      ? registrationAddresses(addresses.addresses, form.name, form.logout)
      : null;
  if (list === null) {
    return <li>{REGISTER_ONE}</li>;
  }
  const two = list.length > 1;
  return (
    <li>
      <div className="flex flex-col gap-2">
        <span>{two ? REGISTER_TWO : REGISTER_ONE}</span>
        {list.map((address) => (
          <div key={address.label} className="flex flex-col gap-1">
            {two ? <span className="text-small font-medium">{address.label}</span> : null}
            <AddressRow
              address={address}
              copyLabel={two ? `새로 등록할 ${address.label}` : "새로 등록할 주소"}
            />
          </div>
        ))}
      </div>
    </li>
  );
}

export function SaveConfirmDialog({
  confirmation,
  form,
  sites,
  addresses,
  onCancel,
  onSave,
}: SaveConfirmDialogProps) {
  if (confirmation.kind === "logins-end") {
    return (
      <Dialog title="저장하면 로그인이 풀린다" onClose={onCancel}>
        <p className="text-body">
          {confirmation.edited} 고쳤다. 이 로그인 서버로 로그인해 있던 사람은 모두 로그인이 풀리고
          다시 로그인해야 한다.
        </p>
        <Actions saveLabel="저장" onCancel={onCancel} onSave={onSave} />
      </Dialog>
    );
  }
  return (
    <Dialog
      title={
        <>
          이름을 <span className="font-mono">{confirmation.from}</span>에서{" "}
          <span className="font-mono">{confirmation.to}</span>로 바꿀까
        </>
      }
      onClose={onCancel}
    >
      <ul className="flex list-disc flex-col gap-3 pl-4 text-body">
        <li>
          {confirmation.edited === null ? "" : `${confirmation.edited} 고쳤다. `}
          {LOGINS_END}
        </li>
        <RegisterItem form={form} addresses={addresses} />
        {sites.length === 0 ? null : (
          <li>
            사이트{" "}
            {sites.map((site, index) => (
              <Fragment key={site}>
                {index === 0 ? null : ", "}
                <span className="font-mono text-mono">{site}</span>
              </Fragment>
            ))}
            의 로그인 주소와 로그아웃 주소도 새 이름으로 함께 고친다. 직접 적어 둔 주소는 그대로
            둔다.
          </li>
        )}
      </ul>
      <Actions saveLabel="이름 바꾸고 저장" onCancel={onCancel} onSave={onSave} />
    </Dialog>
  );
}
