import reactHooks from "eslint-plugin-react-hooks";
import { builtinRules } from "eslint/use-at-your-own-risk";
import tseslint from "typescript-eslint";

const FOLDERS = ["schemas", "storage", "runtime", "server", "ui", "tests"];

/** What each folder may import from, besides itself. Tests may import anything. */
const ALLOWED = {
  schemas: [],
  storage: ["schemas"],
  runtime: ["schemas"],
  server: ["schemas", "storage", "runtime"],
  ui: ["schemas"],
};

const boundaries = Object.entries(ALLOWED).map(([folder, allowed]) => {
  const banned = FOLDERS.filter((name) => name !== folder && !allowed.includes(name));
  const patterns = [
    {
      regex: `^\\.\\./(.*/)?(${banned.join("|")})/`,
      message: `${folder}/ may only import from: ${[folder, ...allowed].join(", ")}.`,
    },
  ];
  if (folder === "ui") {
    patterns.push({ regex: "^node:", message: "ui/ runs in the browser." });
  }
  return {
    files: [`${folder}/**/*.{ts,tsx}`],
    ignores: ["runtime/agent-sdk.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns,
          paths: [
            {
              name: "@anthropic-ai/claude-agent-sdk",
              message: "Only runtime/agent-sdk.ts may import the Agent SDK.",
            },
          ],
        },
      ],
    },
  };
});

const lineLimit = (max) => ({ max, skipBlankLines: true, skipComments: true });

export default tseslint.config(
  { ignores: ["dist/", "node_modules/"] },
  ...tseslint.configs.recommended,
  {
    // The same rule twice, so files warn at 200 lines and fail at 300.
    plugins: { size: { rules: { "getting-long": builtinRules.get("max-lines") } } },
    rules: {
      "size/getting-long": ["warn", lineLimit(200)],
      "max-lines": ["error", lineLimit(300)],
    },
  },
  { files: ["ui/**/*.{ts,tsx}"], ...reactHooks.configs.flat.recommended },
  ...boundaries,
);
