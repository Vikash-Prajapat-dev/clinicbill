import { expect, it } from "vitest";
import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

const keys = (value: object, prefix = ""): string[] =>
  Object.entries(value).flatMap(([key, child]) =>
    typeof child === "object" ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

it("has every English message in Hindi and vice versa", () => {
  expect(keys(hi).sort()).toEqual(keys(en).sort());
});
