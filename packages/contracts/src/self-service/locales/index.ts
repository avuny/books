// Arabic labels in ./ar.json are proposals written by the builders,
// NOT native-reviewed copy (NAV.md §5: Arabic labels are proposals
// until a native speaker reviews them). Do not claim review; the
// module PROGRESS tracks the review as an open item.
export { default as selfServiceTranslationsEn } from "./en.json" with { type: "json" }
export { default as selfServiceTranslationsAr } from "./ar.json" with { type: "json" }
