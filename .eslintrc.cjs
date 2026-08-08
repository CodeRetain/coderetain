module.exports = {
  root: true,
  env: { browser: true, es2022: true },
  parser: "@typescript-eslint/parser",
  parserOptions: { ecmaVersion: "latest", sourceType: "module" },
  plugins: ["@typescript-eslint", "react-hooks"],
  extends: [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended",
    "plugin:react-hooks/recommended",
  ],
  ignorePatterns: ["dist", "public/legacy.html"],
  rules: {
    "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
  },
  overrides: [
    {
      // The store is the application-level answer to "what next?" — it is the
      // only caller that knows the focus track. A view that reaches past it to
      // the engine reconstructs the scheduler's arguments from whatever it
      // happens to have, and the two surfaces drift apart the first time one
      // of those arguments grows. Types are fine; the functions are not.
      files: ["src/components/**/*.ts", "src/components/**/*.tsx"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["**/engine/session"],
                importNames: ["recommendedNext", "planSession"],
                message:
                  "call store.recommendedNext() / store.sessionPlan() — they thread the focus track.",
              },
            ],
          },
        ],
      },
    },
  ],
};
