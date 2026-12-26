// The playground sandbox loads SQLite from this origin only.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/vendor", { recursive: true });
for (const file of ["sql-wasm.js", "sql-wasm.wasm"]) cpSync(`node_modules/sql.js/dist/${file}`, `public/vendor/${file}`);
cpSync("brand/logo", "public/brand", { recursive: true });
