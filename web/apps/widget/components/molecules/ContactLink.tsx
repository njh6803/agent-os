// 문의 링크(widget-login-state 명세 "문의 링크", 디자인 ch-contact-1). 입력창 아래 줄의 오른쪽 끝에 서는 밑줄 글 링크다.
// 디자인 시스템에 링크 변형이 없어 브라우저 기본 a 에 쓰임새 토큰을 입힌 위젯 앱의 부품이고, 글자 단추(TextButton)와 같은
// 모양이다.
//
// - 보이는 글은 "문의하기"로 고정이다. 운영자가 바꾸지 못한다. 화면 읽기 프로그램에는 글 뒤에 "(새 탭에서 열림)"이 읽힌다
//   (보이는 글에는 넣지 않는다). 링크가 inline-flex 라 글 사이의 공백은 배치에서 사라지므로 처음부터 공백 없이 쓴다. 화면 읽기
//   프로그램이 읽는 이름에는 CSS 가 있느냐에 따라 공백이 끼기도 해서(`sr-only` 가 절대 위치로 바뀌면 둘 사이가 떨어진다)
//   시험은 공백이 있어도 없어도 맞게 본다.
// - 새 탭으로 열고(`target="_blank"`) 연 창과의 연결을 끊는다(`rel="noopener"`).
// - 포인터를 올리면 밑줄이 2px 로 굵어진다. 디자인 시스템에 링크의 포인터 상태가 없고 강조색의 포인터 상태 색도 없어, 색
//   대신 굵기로 보인다.
// - 줄어들지 않고 줄을 바꾸지 않는다. 높이는 24px 이상이다(포인터 목표의 최소 크기).
export interface ContactLinkProps {
  /** 주소의 검사를 지난 주소(lib/address.ts). */
  readonly href: string;
}

export function ContactLink({ href }: ContactLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="inline-flex min-h-6 shrink-0 items-center rounded-s whitespace-nowrap text-accent underline hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      문의하기<span className="sr-only">(새 탭에서 열림)</span>
    </a>
  );
}
