// 고지 확인 덮개의 안쪽(widget-login-state 명세 "고지", 디자인 mk-02). 사이트가 `notice-required` 로 답하면 덮개(organisms/Overlay)
// 안에 선다. 제목, 고지 전문, "확인하고 질문하기" 순이다. 전문이 길면 전문 칸만 스크롤하고 단추는 늘 보인다. 단추를 누르면
// 부르는 쪽이 까닭 `notice-acknowledged` 를 실어 토큰을 다시 묻고, 그동안 단추는 불러오는 중이다.
//
// 덮개의 이름은 제목과 같은 글이라 부르는 쪽이 `GATE_TITLE` 로 준다. 이 덮개는 닫는 길이 확인뿐이다(Escape 도 닫지 않는다).
import { Button } from "@agent-os/ui";
import { NoticeText } from "../molecules/NoticeText";

/** 덮개의 이름이자 보이는 제목. */
export const GATE_TITLE = "질문하기 전에 읽어 주세요";

export interface NoticeGateProps {
  readonly paragraphs: readonly string[];
  /** "확인하고 질문하기" 뒤 답을 기다리는 중. 단추가 불러오는 중이 되고 누름을 무시한다. */
  readonly acknowledging: boolean;
  readonly onAcknowledge: () => void;
}

export function NoticeGate({ paragraphs, acknowledging, onAcknowledge }: NoticeGateProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <h2 className="text-title font-semibold">{GATE_TITLE}</h2>
      <NoticeText paragraphs={paragraphs} placement="fill" />
      <Button variant="primary" loading={acknowledging} onClick={onAcknowledge}>
        확인하고 질문하기
      </Button>
    </div>
  );
}
