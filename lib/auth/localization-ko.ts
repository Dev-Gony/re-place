/**
 * Korean labels for the sign-in, sign-up and password screens (Neon Auth UI).
 * Only keys used by the views this service shows are listed; others fall back to English.
 */
export const AUTH_LOCALIZATION_KO = {
  SIGN_IN: "로그인",
  SIGN_IN_ACTION: "로그인",
  SIGN_IN_DESCRIPTION: "이메일로 로그인하세요.",
  SIGN_IN_WITH: "",
  SIGN_UP: "회원가입",
  SIGN_UP_ACTION: "계정 만들기",
  SIGN_UP_DESCRIPTION: "이름과 이메일을 입력해 계정을 만드세요. 모든 기능은 무료예요.",
  SIGN_UP_EMAIL: "이메일로 보낸 인증 링크를 확인해 주세요.",
  SIGN_OUT: "로그아웃",
  DONT_HAVE_AN_ACCOUNT: "아직 계정이 없나요?",
  ALREADY_HAVE_AN_ACCOUNT: "이미 계정이 있나요?",
  OR_CONTINUE_WITH: "또는",
  EMAIL: "이메일",
  EMAIL_PLACEHOLDER: "name@example.com",
  EMAIL_REQUIRED: "이메일을 입력해 주세요.",
  PASSWORD: "비밀번호",
  PASSWORD_PLACEHOLDER: "비밀번호",
  PASSWORD_REQUIRED: "비밀번호를 입력해 주세요.",
  CONFIRM_PASSWORD: "비밀번호 확인",
  CONFIRM_PASSWORD_PLACEHOLDER: "비밀번호 다시 입력",
  PASSWORDS_DO_NOT_MATCH: "비밀번호가 서로 다릅니다.",
  NAME: "이름",
  NAME_PLACEHOLDER: "이름 또는 닉네임",
  REMEMBER_ME: "로그인 유지",
  FORGOT_PASSWORD_LINK: "비밀번호를 잊으셨나요?",
  FORGOT_PASSWORD: "비밀번호 찾기",
  FORGOT_PASSWORD_ACTION: "재설정 링크 보내기",
  FORGOT_PASSWORD_DESCRIPTION: "가입한 이메일을 입력하면 비밀번호 재설정 링크를 보내 드려요.",
  FORGOT_PASSWORD_EMAIL: "이메일로 보낸 재설정 링크를 확인해 주세요.",
  RESET_PASSWORD: "비밀번호 재설정",
  RESET_PASSWORD_ACTION: "새 비밀번호 저장",
  RESET_PASSWORD_DESCRIPTION: "새 비밀번호를 입력하세요.",
  RESET_PASSWORD_SUCCESS: "비밀번호를 바꿨습니다.",
  NEW_PASSWORD: "새 비밀번호",
  NEW_PASSWORD_PLACEHOLDER: "새 비밀번호",
  NEW_PASSWORD_REQUIRED: "새 비밀번호를 입력해 주세요.",
  EMAIL_OTP: "이메일 인증번호로 로그인",
  EMAIL_OTP_SEND_ACTION: "인증번호 보내기",
  EMAIL_OTP_VERIFY_ACTION: "인증번호 확인",
  EMAIL_OTP_DESCRIPTION: "이메일을 입력하면 로그인 인증번호를 보내 드려요.",
  EMAIL_OTP_VERIFICATION_SENT: "이메일로 보낸 인증번호를 확인해 주세요.",
  ONE_TIME_PASSWORD: "인증번호",
  RESEND_CODE: "인증번호 다시 보내기",
  MAGIC_LINK_ACTION: "로그인 링크 보내기",
  VERIFY_YOUR_EMAIL: "이메일을 인증해 주세요",
  VERIFY_YOUR_EMAIL_DESCRIPTION: "받은편지함의 인증 메일을 확인해 주세요. 메일이 없다면 아래 버튼으로 다시 보낼 수 있어요.",
  EMAIL_VERIFICATION: "이메일 인증",
  EMAIL_VERIFICATION_DESCRIPTION: "가입을 마치려면 이메일로 보낸 인증번호를 입력해 주세요.",
  EMAIL_VERIFICATION_SUCCESS: "이메일 인증을 마쳤습니다.",
  RESEND_VERIFICATION_EMAIL: "인증 메일 다시 보내기",
  REQUEST_FAILED: "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  IS_INVALID: "형식이 올바르지 않습니다.",
  IS_REQUIRED: "을(를) 입력해 주세요.",
  GO_BACK: "뒤로",
  CONTINUE: "계속",
  CANCEL: "취소",
  OPTIONAL_BRACKETS: "(선택)",
  BY_CONTINUING_YOU_AGREE: "계속하면 다음에 동의하는 것으로 봅니다:",
  PRIVACY_POLICY: "개인정보처리방침",
  TERMS_OF_SERVICE: "이용약관",
};

/** Only same-site paths are allowed as a post-login destination. */
export function safeRedirectPath(value: unknown, fallback = "/my") {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (raw.startsWith("/auth")) return fallback;
  return raw.slice(0, 200);
}
