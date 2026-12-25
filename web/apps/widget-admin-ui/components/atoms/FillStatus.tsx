// 화면이 주소를 채우거나 비우며 한 일을 알리는 자리(portal-login-admin 티켓 11). 화면 읽기 프로그램이 바뀜을 읽도록 글이 없을 때도
// 그려 둔다. 빈 자리는 높이가 없어 놓인 칸의 모양이 그대로다(간격 없는 `flex-col` 안에 놓는다). 글이 앞의 것과 같으면 DOM 이 바뀌지
// 않아 읽히지 않으므로, 자리는 두고 차례(`turn`)가 바뀔 때마다 안의 글자 노드를 새로 넣는다(키를 둔 `Fragment`).
import { Fragment } from "react";

export function FillStatus({
  note,
}: {
  readonly note: { readonly text: string; readonly turn: number } | null;
}) {
  return (
    <p role="status" className={note === null ? undefined : "mt-2 text-small text-text"}>
      {note === null ? null : <Fragment key={note.turn}>{note.text}</Fragment>}
    </p>
  );
}
