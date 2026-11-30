export const TRANSFORM_ISSUE_CODES = [
    "IMPORT_NUMBER_INVALID",
    "IMPORT_DATE_INVALID",
    "IMPORT_DATE_AMBIGUOUS",
    "IMPORT_BOOL_INVALID",
    "IMPORT_VALUE_UNMAPPED",
    "IMPORT_STEP_TYPE",
    "IMPORT_STEP_ARGS",
];
export const okStep = (value) => ({ ok: true, value });
export const failStep = (code) => ({ ok: false, code });
