// 사이트 양식의 글 칸 하나(portal-admin 티켓 07). 디자인 시스템의 글 입력(`TextField`)에 "바뀜" 표시와 막는 규칙을 더한다.
//
// 디자인 시스템의 라벨은 글자 하나라 그 뒤에 흐린 "바뀜"을 둘 수 없다. 그래서 칸 위에 보이는 라벨을 여기서 따로 그리고, 글 입력의
// 라벨은 화면에서 숨겨(`hideLabel`) 둔다. 칸의 이름은 보이는 라벨이 정한다(`aria-labelledby`). 그래서 바뀐 칸은 화면 읽기 프로그램에도
// "<라벨> 바뀜"으로 읽힌다.
//
// 저장을 보내는 동안에는 값을 바꾸지 못하게 읽기 전용으로 둔다(`readOnly`). `disabled` 로 막으면 포커스가 있던 칸이 포커스를 잃는다.
//
// 로그인 서버 양식(portal-login-admin 티켓 07)도 이 칸을 쓴다. 비밀 값처럼 가리는 입력(`type="password"`)과 브라우저의 자동 채움을
// 막는 `autoComplete` 는 한 줄 칸에만 있다.
import { TextField } from "@agent-os/ui";
import { useId } from "react";
import { ChangedMark } from "../atoms/ChangedMark";

interface SiteTextFieldProps {
  /** 칸의 이름(`login_url` 등). 거절된 칸에 포커스를 줄 때 찾는 표지다. */
  readonly field: string;
  readonly label: string;
  readonly value: string;
  readonly changed: boolean;
  /** 값을 바꾸지 못한다. 저장을 보내는 동안이다. */
  readonly locked: boolean;
  readonly onChange: (value: string) => void;
  readonly help?: string | null;
  /** 있으면 오류 상태이고 이 글이 도움말의 자리에 보인다. */
  readonly error?: string | null;
  /** 칸을 떠났다. 주소인 칸이 형식을 보는 때다. */
  readonly onBlur?: () => void;
  /** 있으면 여러 줄 칸이고 처음 줄 수다. */
  readonly rows?: number;
  /** `"password"` 면 넣은 글을 가린다. 한 줄 칸에만 있다. */
  readonly type?: "password";
  readonly placeholder?: string;
  /** 브라우저의 자동 채움. 한 줄 칸에만 있다. */
  readonly autoComplete?: string;
}

export function SiteTextField({
  field,
  label,
  value,
  changed,
  locked,
  onChange,
  help = null,
  error = null,
  onBlur,
  rows,
  type,
  placeholder,
  autoComplete,
}: SiteTextFieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const common = {
    id,
    label,
    hideLabel: true,
    value,
    help,
    error,
    readOnly: locked,
    "aria-labelledby": labelId,
    "data-field": field,
    onChange,
    onBlur,
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label id={labelId} htmlFor={id} className="text-small font-medium text-text">
        {label}
        {changed ? <ChangedMark /> : null}
      </label>
      {rows === undefined ? (
        <TextField {...common} type={type} placeholder={placeholder} autoComplete={autoComplete} />
      ) : (
        <TextField {...common} variant="multi" rows={rows} />
      )}
    </div>
  );
}
