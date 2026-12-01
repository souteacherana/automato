// Inicia o servidor a partir de qualquer pasta.
process.chdir(__dirname);
process.env.PATH = require("node:path").dirname(process.execPath) + require("node:path").delimiter + process.env.PATH;
process.argv.push("dev", "-H", "127.0.0.1", "-p", "3210");
require("./node_modules/next/dist/bin/next");
