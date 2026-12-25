// 화면이 주소를 채우거나 비우며 한 일을 알리는 자리(portal-login-admin 티켓 11). 화면 읽기 프로그램이 바뀜을 읽도록 글이 없을 때도
// 그려 둔다. 빈 자리는 높이가 없어 놓인 칸의 모양이 그대로다(간격 없는 `flex-col` 안에 놓는다).
export function FillStatus({ text }: { readonly text: string | null }) {
  return (
    <p role="status" className={text === null ? undefined : "mt-2 text-small text-text"}>
      {text}
    </p>
  );
}
