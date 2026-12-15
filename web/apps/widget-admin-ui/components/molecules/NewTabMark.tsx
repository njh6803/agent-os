// "새 탭에서 열린다"는 표시(portal-admin 명세 "새 아이콘 셋"). 글자 뒤에 붙는 external-link 아이콘은 눈으로 보는 표시라 화면 읽기
// 프로그램에서 숨기고, 같은 뜻을 "(새 탭에서 열림)"이라는 읽히는 글로 이름에 잇는다. 링크 글자 바로 뒤에 놓는다.
import { Icon } from "@agent-os/ui";

export function NewTabMark() {
  return (
    <>
      <span aria-hidden="true" className="inline-flex">
        <Icon name="external-link" size="14" />
      </span>
      {/* 공백은 읽히는 글 밖에 둔다. 안에 두면 이름을 셀 때 앞뒤 공백이 잘려 글자가 붙는다. */}{" "}
      <span className="sr-only">(새 탭에서 열림)</span>
    </>
  );
}
