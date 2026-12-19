// ESLint flat config — pragmatic rules for a zero-build vanilla JS app.
// Classic scripts share a global lexical scope, so cross-file identifiers
// (icon, QUESTIONS, SIGNS, …) are declared as globals instead of imports.
import js from "@eslint/js";

const ignores = { ignores: ["test-results/**", "node_modules/**"] };

const browserGlobals = {
  window: "readonly", document: "readonly", localStorage: "readonly", sessionStorage: "readonly", navigator: "readonly",
  location: "readonly", fetch: "readonly", URL: "readonly", Event: "readonly",
  Blob: "readonly", FileReader: "readonly", confirm: "readonly", alert: "readonly",
  setTimeout: "readonly", clearTimeout: "readonly", setInterval: "readonly", clearInterval: "readonly",
  speechSynthesis: "readonly", SpeechSynthesisUtterance: "readonly", Notification: "readonly",
  performance: "readonly", console: "readonly",
};

// identifiers defined across our own classic scripts (loaded in order)
const sharedScriptGlobals = {
  QUESTIONS: "readonly", CATEGORIES: "readonly", SIGNS: "readonly",
  STATE_PACKS: "readonly", SOURCE_REGISTRY: "readonly", UNIVERSAL_DEFAULTS: "readonly", UK_PACK: "readonly", ROADREADY_UK_PACK: "readonly", require: "readonly",
  CONCEPT_FACT_KEYS: "readonly", VERIFICATION_MAX_AGE_DAYS: "readonly",
  EXAM_BLUEPRINTS: "readonly", JURISDICTIONS: "readonly", ACTIVE_COUNTRY: "readonly",
  RoadReadyCore: "readonly", RoadReadyPacks: "readonly", RoadReadyBlueprints: "readonly", RoadReadyJurisdictions: "readonly",
  RoadReadyAccount: "readonly", URLSearchParams: "readonly", history: "readonly",
  module: "readonly",
  icon: "writable", signSVG: "readonly", hydrateIcons: "readonly",
};

export default [
  ignores,
  js.configs.recommended,
  {
    files: ["js/**/*.js"],
    // These are classic <script> files sharing one global lexical scope (no
    // build step, no bundler). Declaring sourceType "script" makes the lint
    // model match the runtime, so the cross-file identifiers listed in
    // sharedScriptGlobals and the /* exported */ markers in the defining
    // files are honoured instead of being reported as dead code.
    languageOptions: { sourceType: "script", globals: { ...browserGlobals, ...sharedScriptGlobals } },
    rules: {
      "no-unused-vars": ["warn", { args: "none" }],
      "no-empty": ["warn", { allowEmptyCatch: true }],
      // Every file here is loaded as a classic <script> into ONE global scope,
      // so a name defined in signs.js and *used* in app.js is declared in both
      // the globals list above and the defining file. That is the intended
      // architecture, not a redeclaration bug — ESLint cannot check collisions
      // across files, and there is no build step that would surface them.
      "no-redeclare": "off",
    },
  },
  {
    files: ["sw.js"],
    languageOptions: { globals: { ...browserGlobals, self: "writable", caches: "readonly", clients: "readonly", skipWaiting: "readonly" } },
    rules: { "no-unused-vars": ["warn", { args: "none" }], "no-empty": "off" },
  },
  {
    files: ["serve.js"],
    languageOptions: { globals: { require: "readonly", __dirname: "readonly", http: "writable", fs: "writable", path: "writable", console: "readonly" } },
  },
  {
    files: ["api/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        process: "readonly", Buffer: "readonly", console: "readonly",
        fetch: "readonly", URL: "readonly", URLSearchParams: "readonly",
        AbortSignal: "readonly", TextEncoder: "readonly", TextDecoder: "readonly",
      },
    },
    rules: { "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] },
  },
  {
    files: ["scripts/**/*.mjs", "tests/**/*.{js,mjs}", "e2e/**/*.js", "*.config.mjs"],
    languageOptions: {
      globals: {
        console: "readonly", process: "readonly", URL: "readonly", Buffer: "readonly",
        setTimeout: "readonly", clearTimeout: "readonly", setInterval: "readonly", clearInterval: "readonly",
        localStorage: "readonly", navigator: "readonly", document: "readonly", window: "readonly",
        fetch: "readonly", QUESTIONS: "readonly", CATEGORIES: "readonly", RoadReadyCore: "readonly", requestAnimationFrame: "readonly",
        // app.js top-level session (the running quiz), read by journey specs
        session: "readonly",
      },
    },
    rules: { "no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] },
  },
];
