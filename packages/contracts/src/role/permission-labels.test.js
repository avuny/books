import { describe, expect, it } from "vitest";
import { PERMISSION_RESOURCES } from "./permission-catalog.js";
import { roleTranslationsAr as ar, roleTranslationsEn as en } from "./locales/index.js";
describe("permission resource labels (audit B12)", () => {
    for (const [name, locale] of [
        ["en", en],
        ["ar", ar],
    ]) {
        it(`${name} has a label for every permission resource`, () => {
            const labels = locale.labels.resources;
            const missing = PERMISSION_RESOURCES.filter((r) => !labels[r]);
            expect(missing).toEqual([]);
        });
    }
});
