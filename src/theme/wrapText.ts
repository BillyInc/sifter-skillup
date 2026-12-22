/**
 * Lets a long unbroken word (a 40-character interest, a long domain name) wrap
 * inside its chip instead of running past the container. react-native-web
 * honours these web-only properties; native Text already breaks long words.
 */
export const WRAP_LONG_WORDS = { overflowWrap: "anywhere", wordBreak: "break-word" } as object;
