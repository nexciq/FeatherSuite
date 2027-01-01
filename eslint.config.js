import ts from "typescript-eslint";
export default [
  ...ts.configs.recommended,
  { rules: { "no-control-regex": "off" } },
];
