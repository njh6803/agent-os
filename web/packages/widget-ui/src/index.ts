// `@agent-os/widget-ui` 의 진입점. 위젯 화면(`WidgetScreen`)과, 위젯 앱의 대화를 돌리는 쪽이 같은 모듈에서 쓰던 규칙을 낸다
// (portal-admin 티켓 10). 모듈은 쪼개지 않고 통째로 옮겼고, 여기서는 위젯 앱과 위젯 관리 화면의 미리보기(티켓 11)가 쓰는 이름만
// 낸다. 쓰는 앱은 이 파일과 `./source.css` 를 패키지 이름으로 import 한다.
export {
  WidgetScreen,
  type LoginView,
  type Received,
  type Restore,
  type WidgetScreenProps,
} from "./components/pages/WidgetScreen";
export { type WidgetShape } from "./components/templates/WidgetFrame";
export {
  readTokenAnswer,
  receiveMessageAnswer,
  receiveTokenAnswer,
  type TokenAnswer,
  type TokenReason,
} from "./lib/answer";
export {
  endedForLogin,
  INITIAL,
  pendingQuestionOf,
  phaseOf,
  reduce,
  waitingApproval,
  type Action,
  type Conversation,
  type Decision,
  type DecisionNotice,
  type Exchange,
  type Wire,
} from "./lib/conversation";
export {
  DEFAULT_EXAMPLE_STYLE,
  selectExamples,
  type ExampleStyle,
  type SelectedExamples,
} from "./lib/examples";
export { remainingAt, startWait, untilNextTick, type LimitWait } from "./lib/limit";
export {
  asksAgainOnTouch,
  DEFAULT_DENIAL,
  DEFAULT_LOGIN_LABEL,
  EXPIRED_LOGIN_LABEL,
  isSignedInAnswer,
  loginBranchOf,
  MISSING_LOGIN_MARK,
  screenOf,
  type LoginBranch,
} from "./lib/login";
export { judgeLogout, LOGOUT_TIMEOUT_MS, requestLogout, type LogoutAlert } from "./lib/logout";
export { WATCH_MS, type NewWindow } from "./lib/newWindow";
export { noticeGateProblem } from "./lib/notice";
export {
  carriesPending,
  lacksLoginMark,
  meet,
  judgeOthers,
  takenOverSaved,
  tokenIdentity,
  type ConversationChange,
  type Identity,
} from "./lib/owner";
export { payloadOf } from "./lib/payload";
export { endingOf, reconnectDelay, SILENCE_MS, type Reconnect } from "./lib/reconnect";
export {
  bundleOf,
  conversationOf,
  load,
  remove,
  sameBundle,
  save,
  saveVerified,
  sessionStore,
  snapshotOf,
  storageKey,
  textOf,
  withConversationsSetAside,
  type Bundle,
  type Owner,
  type Saved,
} from "./lib/storage";
export {
  DEFAULT_NOTICE_FULL_STYLE,
  DEFAULT_PLACEHOLDER,
  readWidgetSettings,
  type ExpiryNoticeStyle,
  type LoginPromptStyle,
  type LogoutMethod,
  type NoticeFullStyle,
  type WidgetSettings,
} from "./lib/widgetSettings";
