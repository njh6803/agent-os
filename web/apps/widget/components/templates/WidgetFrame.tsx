// 위젯 창. 위쪽 띠, 대화 자리, 입력 자리를 위에서 아래로 쌓고 자기 자리(iframe 의 크기)를 채운다. 슬롯만 받는다.
// 창이 컨테이너다. 안쪽 부품이 폭으로 모양을 가를 때는 `@wide:`(360px)를 쓴다(web-widget 명세 "테마·모드·밀도·글꼴").
// 첫 화면의 부품은 아직 폭으로 가르지 않는다.
//
// 덮개 슬롯(`overlay`)은 위쪽 띠 아래의 대화 자리와 입력 자리를 덮는다(widget-login-state 명세 "화면의 뼈대와 덮개"). 덮개가
// 선 동안 덮인 두 자리는 `inert` 라 누르거나 포커스할 수 없다. 위쪽 띠는 덮이지 않는다. 로그인 상태 줄은 위쪽 띠 슬롯
// (`topBar`)에 서서 덮이지 않는다.
import type { PointerEvent, ReactElement, ReactNode } from "react";

export interface WidgetFrameProps {
  readonly topBar: ReactNode;
  /** 남는 높이를 채우고, 넘치면 이 자리 안에서 스크롤한다. */
  readonly conversation: ReactNode;
  readonly composer: ReactNode;
  /** 대화 자리와 입력 자리를 덮는 덮개. null 이면 덮지 않는다. */
  readonly overlay: ReactElement | null;
  /**
   * 위젯 안 어디든 눌렀을 때(손가락 닿음 포함) 부른다. 자식이 이벤트를 멈춰도 닿도록 캡처 단계에서 듣는다. 질문을 보낼 수
   * 없는 화면이 토큰을 다시 묻는 계기다(widget-login-state 명세 "돌아온 신호").
   */
  readonly onTouch?: (event: PointerEvent<HTMLDivElement>) => void;
}

export function WidgetFrame({
  topBar,
  conversation,
  composer,
  overlay,
  onTouch,
}: WidgetFrameProps) {
  return (
    <div
      onPointerDownCapture={onTouch}
      className="@container flex h-full flex-col overflow-hidden rounded-l border border-border bg-bg-raised text-text shadow-float"
    >
      {topBar}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div inert={overlay !== null} className="flex min-h-0 flex-1 flex-col">
          <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">{conversation}</main>
          {composer}
        </div>
        {overlay}
      </div>
    </div>
  );
}
