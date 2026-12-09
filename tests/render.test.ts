import { describe, expect, it } from "vitest";
import { wikilinkDisplayText } from "../src/ui/render";

describe("wikilinkDisplayText", () => {
  it.each([
    ["[[Passkeys]] (Definition)", "Passkeys (Definition)"],
    ["[[Notes/Passkeys.md | Passkeys]] (Definition)", "Passkeys (Definition)"],
    ["see [[Note#Heading]]", "see Note > Heading"],
    ["[[Note#^block-id]]", "Note > block-id"],
    ["![[image.png]] caption", "image.png caption"],
    ["two [[A]] and [[B|bee]]", "two A and bee"],
    ["no links {here}", "no links {here}"],
  ])("%s", (input, expected) => {
    expect(wikilinkDisplayText(input)).toBe(expected);
  });
});
