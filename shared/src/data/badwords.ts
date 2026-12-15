/**
 * 31단계: 나쁜 말 필터 (장터 배치도 이름 · 만든 사람 닉네임)
 * - 기본 목록이에요. 필요하면 여기에 더 넣으면 됩니다 (소문자로).
 * - 띄어쓰기·특수문자를 빼고 비교해서 "시 발", "f.u.c.k" 같은 것도 잡아요.
 * - 흔한 낱말 속에 들어 있는 경우를 피하려고 너무 짧거나 겹치기 쉬운 말은 넣지 않았어요
 *   (예: "새끼 고양이", "시바견", "dickens").
 */
export const BAD_WORDS_KO = [
  "시발", "씨발", "씨빨", "씨팔", "시팔", "ㅅㅂ", "ㅆㅂ", "ㅅ1ㅂ",
  "병신", "븅신", "빙신", "ㅂㅅ",
  "개새끼", "개새기", "개쉐이", "개색기", "개색끼",
  "좆", "존나", "졸라", "ㅈㄴ", "지랄", "ㅈㄹ",
  "미친놈", "미친년", "미친새", "엠창", "느금마", "니애미", "니미럴",
  "섹스", "보지", "자지", "꼴리", "걸레년",
  "닥쳐", "꺼져", "등신", "찐따", "애자", "한남충", "김치녀",
];

export const BAD_WORDS_EN = [
  "fuck", "fck", "shit", "bitch", "asshole", "bastard", "cunt", "nigger", "nigga",
  "faggot", "slut", "whore", "porn", "pussy", "motherfucker", "retard", "dickhead",
];

const ALL = [...BAD_WORDS_KO, ...BAD_WORDS_EN].map((w) => w.toLowerCase());

/** 비교용으로 다듬기: 소문자 · 띄어쓰기/특수문자 빼기 · 흔한 숫자 바꿔치기 */
export function normalizeForFilter(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s._\-*!@#$%^&()~`'",:;/\\|+=?<>[\]{}·ㆍ]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/\$/g, "s");
}

/** 나쁜 말이 들어 있으면 true */
export function hasBadWord(text: string): boolean {
  if (!text) return false;
  const raw = text.normalize("NFC").toLowerCase().replace(/\s+/g, "");
  const n = normalizeForFilter(text);
  return ALL.some((w) => n.includes(w) || raw.includes(w));
}
