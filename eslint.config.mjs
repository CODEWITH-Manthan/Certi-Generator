import { FlatCompat } from "@eslint/eslintrc";
import { fileURLToPath } from "node:url";

const compat = new FlatCompat({ baseDirectory: fileURLToPath(new URL(".", import.meta.url)),
  resolvePluginsRelativeTo: fileURLToPath(new URL("./node_modules/eslint-config-next/", import.meta.url)), });
export default [
  { ignores: [".next/**", "old_frontend/**", "temp-next-app/**", "dist/**"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];
