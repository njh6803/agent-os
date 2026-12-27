// 회사에 등록할 주소 한 줄(portal-login-admin 티켓 07·09). 주소 안의 이름을 또렷하게 그리고 옆에 복사 단추를 둔다. 주소는 늘 손으로 고를
// 수 있는 글이다. 주소 상자(`RegistrationAddresses`)와 이름 바꾸기 창(`SaveConfirmDialog`)이 쓴다.
import type { RegistrationAddress } from "../../lib/login-server-form/addresses";
import { CopyButton } from "./CopyButton";

export function AddressRow({
  address,
  copyLabel,
}: {
  readonly address: RegistrationAddress;
  /** 복사 단추의 접근 이름에 드는 말. */
  readonly copyLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="min-w-0 font-mono text-mono text-text-muted wrap-anywhere">
        {address.before}
        <b className="font-semibold text-text">{address.name}</b>
        {address.after}
      </span>
      <CopyButton text={address.url} label={copyLabel} />
    </div>
  );
}
