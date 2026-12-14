import { describe, expect, it } from "vitest"
import {
  renderText,
  unbalancedConditionals,
  unknownVariables,
} from "./platform-notification.render.js"

describe("renderText", () => {
  it("substitutes variables and leaves missing ones empty", () => {
    expect(renderText("Hi {{name}} {{missing}}", { name: "Sam" })).toBe(
      "Hi Sam"
    )
  })

  it("keeps an optional sentence when its variable has a value", () => {
    const text = "Limit reached. {{#if link}}Review it here: {{link}}{{/if}}"
    expect(renderText(text, { link: "https://x.example" })).toBe(
      "Limit reached. Review it here: https://x.example"
    )
  })

  it("drops the sentence when the variable is empty, with no dangling label", () => {
    const text = "Limit reached. {{#if link}}Review it here: {{link}}{{/if}}"
    expect(renderText(text, { link: "" })).toBe("Limit reached.")
  })

  it("counts a variable inside a block as used, so validation still sees it", () => {
    expect(unknownVariables(["{{#if link}}{{link}}{{/if}}"], ["link"])).toEqual(
      []
    )
    expect(
      unknownVariables(["{{#if link}}{{secret}}{{/if}}"], ["link"])
    ).toEqual(["secret"])
  })
})

describe("unbalancedConditionals", () => {
  it("accepts a closed block", () => {
    expect(unbalancedConditionals(["a {{#if link}}b{{/if}}"])).toBe(false)
  })

  it("rejects an unclosed block", () => {
    expect(unbalancedConditionals(["a {{#if link}}b"])).toBe(true)
  })

  it("rejects a close without an open", () => {
    expect(unbalancedConditionals(["a {{/if}}"])).toBe(true)
  })
})
