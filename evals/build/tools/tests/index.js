// Lets `node --test evals/build/tools/tests/` run the test file: Node 24 treats a
// directory argument as a module, and a directory module resolves to its index.js.
import("./build-sonnet.test.mjs");
