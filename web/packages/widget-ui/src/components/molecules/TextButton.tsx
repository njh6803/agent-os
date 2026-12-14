// 글자 단추. 글 줄 안에 놓는 밑줄 단추이고 고지 줄의 "고지 전문"이 쓴다(widget-login-state 명세 "고지"). 디자인 시스템에
// 변형이 없어 브라우저 기본 button 에 쓰임새 토큰을 입힌 위젯 앱의 부품이다(디자인 ch-notice-1 의 `.textlink`).
//
// - 글자 색은 `accent` 이고 밑줄이 있다. 색만으로 단추를 알리지 않으려는 것이다.
// - 눌러 펼치는 단추면 `expanded` 로 펼침 상태를 알리고, 펼친 자리가 서 있으면 `controls` 로 그 자리의 id 를 건다. 덮개를
//   여는 단추면 `popup` 으로 대화상자를 연다고 알린다. 셋 다 주지 않으면 그냥 단추다.
// - 높이는 24px 이상이다(포인터 목표의 최소 크기).
export interface TextButtonProps {
  /** 글자. 줄 안에서 앞 글과 이어 읽히게 짧게. */
  readonly children: string;
  readonly onClick: () => void;
  /** 펼침 단추의 상태. 펼침 단추가 아니면 주지 않는다. */
  readonly expanded?: boolean;
  /** 펼친 자리의 id. 펼쳐 있을 때만 준다. */
  readonly controls?: string;
  /** 누르면 대화상자(덮개)가 열린다. */
  readonly popup?: boolean;
}

export function TextButton({
  children,
  onClick,
  expanded,
  controls,
  popup = false,
}: TextButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-haspopup={popup ? "dialog" : undefined}
      className="inline min-h-6 cursor-pointer rounded-s text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
    >
      {children}
    </button>
  );
}
