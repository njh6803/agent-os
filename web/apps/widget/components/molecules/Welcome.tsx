// 첫 화면의 대화 자리. 사이트가 준 할 수 있는 일 한 줄(있을 때)과 그 아래 안내 한 줄이다(web-widget 명세 "대화
// 화면"의 첫 화면). 예시 질문이 세로 목록이나 감기는 알약으로 서면 그 아래에 놓인다(widget-login-state 명세 "예시 질문").
import type { ReactNode } from "react";

export interface WelcomeProps {
  /** null 이면 그 줄을 그리지 않는다. */
  readonly intro: string | null;
  /** 안내 아래에 놓일 예시 질문의 묶음. null 이면 없다. */
  readonly examples?: ReactNode;
}

export function Welcome({ intro, examples = null }: WelcomeProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      {intro === null ? null : <p className="text-body">{intro}</p>}
      <p className="text-small text-text-muted">아래 입력창에 적어 보내 주세요.</p>
      {examples === null ? null : <div className="w-full pt-2">{examples}</div>}
    </div>
  );
}
