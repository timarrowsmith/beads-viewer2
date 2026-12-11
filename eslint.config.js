import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default [
	{
		ignores: ["dist", "dist-ssr", "node_modules", "newrelic.js", "docs/*"]
	},
	{
		files: ["**/*.{js,jsx}"],
		languageOptions: {
			ecmaVersion: 2022,
			globals: {
				...globals.browser,
				...globals.node,
				Atomics: "readonly",
				SharedArrayBuffer: "readonly"
			},
			parserOptions: {
				ecmaVersion: "latest",
				ecmaFeatures: { jsx: true },
				sourceType: "module"
			}
		},
		plugins: {
			"react-hooks": reactHooks,
			"react-refresh": reactRefresh
		},
		rules: {
			...js.configs.recommended.rules,
			...reactHooks.configs.recommended.rules,
			"indent": [
				"error",
				"tab",
				{
					"SwitchCase": 0
				}
			],
			"quotes": [
				"error",
				"double",
				{
					"avoidEscape": true,
					"allowTemplateLiterals": true
				}
			],
			"semi": [
				"error",
				"always"
			],
			"curly": [
				"error",
				"all"
			],
			"consistent-return": "off",
			"default-case-last": "warn",
			"guard-for-in": "warn",
			"no-eval": "error",
			"no-undef": "warn",
			"no-unused-vars": [
				"warn",
				{
					"ignoreRestSiblings": true,
					"argsIgnorePattern": "^_",
					"varsIgnorePattern": "res|^err|^[A-Z_]"
				}
			],
			"no-implicit-coercion": "warn",
			"no-magic-numbers": [
				"warn",
				{ "ignore": [-1, 0, 1, 2, 3, 4, 5] }
			],
			"prefer-const": "warn",
			"max-len": [
				"warn",
				{
					"code": 120,
					"ignoreComments": true,
					"ignoreUrls": true
				}
			],
			"max-statements-per-line": [
				"warn",
				{ "max": 2 }
			],
			"react-refresh/only-export-components": [
				"warn",
				{ "allowConstantExport": true }
			]
		}
	}
];
