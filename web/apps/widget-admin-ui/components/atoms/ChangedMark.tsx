// 바뀐 칸의 라벨 뒤에 붙는 흐린 "바뀜"(portal-admin 티켓 07). 바뀐 칸은 지금 값이 마지막으로 저장한 값과 다른 칸이다. 글자로 알리므로
// 색만으로 보이지 않고, 화면 읽기 프로그램도 칸의 이름 뒤에 읽는다.
export function ChangedMark() {
  return (
    <>
      {" "}
      <span className="inline-block font-regular text-text-muted">바뀜</span>
    </>
  );
}
