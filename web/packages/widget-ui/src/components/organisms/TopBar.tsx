// 위쪽 띠(화면 디자인의 고른 A). 이름, 설정 단추, "새 대화" 글자 버튼이다. 새 대화는 응답이 결말 전이면 막히고, 쉬고 있거나
// 멈춘 실행을 기다릴 때는 열린다(web-widget 명세 "대화 화면"의 새 대화). 누르면 묻지 않는다. 설정 단추는 다크 모드 스위치를
// 든 메뉴를 연다(organisms/SettingsMenu). 스위치를 숨긴 위젯은 메뉴가 비므로 단추를 그리지 않는다(`modeSwitch` 가 null).
import { Button } from "@agent-os/ui";
import { SettingsMenu, type ModeSwitch } from "./SettingsMenu";

export interface TopBarProps {
  /** 사이트가 준 이름. 길면 줄 끝에서 줄인다. 비면(설정이 잘못돼 이름이 없을 때) 제목을 그리지 않는다. 빈 제목은 axe 위반이다. */
  readonly heading: string;
  /**
   * 이름이 비었을 때 그 자리에 흐리게 보일 안내 글. 실제 위젯은 주지 않는다(이름이 없으면 제목을 그리지 않는다). 위젯 관리 화면의
   * 미리보기가 이름과 에이전트를 아직 정하지 않은 사이트에 머리가 비어 보이지 않게 쓴다. 안내 글도 빈 문자열이면 없는 것과 같다.
   */
  readonly headingPlaceholder?: string;
  /** 다크 모드 스위치. null 이면 설정 단추를 그리지 않는다. */
  readonly modeSwitch: ModeSwitch | null;
  readonly onNewConversation: () => void;
  readonly newConversationDisabled: boolean;
}

export function TopBar({
  heading,
  headingPlaceholder,
  modeSwitch,
  onNewConversation,
  newConversationDisabled,
}: TopBarProps) {
  return (
    <header className="flex shrink-0 items-center justify-end gap-2 border-b border-border py-2 pr-2 pl-4">
      {heading !== "" ? (
        <h1 className="min-w-0 flex-1 truncate text-body font-semibold">{heading}</h1>
      ) : headingPlaceholder === undefined || headingPlaceholder === "" ? null : (
        <h1 className="min-w-0 flex-1 truncate text-body font-semibold text-text-muted">
          {headingPlaceholder}
        </h1>
      )}
      {modeSwitch === null ? null : <SettingsMenu {...modeSwitch} />}
      <Button variant="secondary" disabled={newConversationDisabled} onClick={onNewConversation}>
        새 대화
      </Button>
    </header>
  );
}
