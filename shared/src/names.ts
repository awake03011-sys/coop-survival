/** 닉네임 최대 길이 (글자 수) */
export const NAME_MAX_LENGTH = 10;

/**
 * 닉네임 정리: 앞뒤 공백 제거, 제어문자/줄바꿈 제거, 연속 공백은 하나로, 최대 길이로 자르기.
 * 비었거나 문자열이 아니면 "" (서버가 P1 같은 기본 이름을 붙인다).
 */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "")
    .trim();
  return Array.from(cleaned).slice(0, NAME_MAX_LENGTH).join("").trim();
}
