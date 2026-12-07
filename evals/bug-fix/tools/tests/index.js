// Lets `node --test evals/bug-fix/tools/tests/` run the test files: Node 24 treats a
// directory argument as a module, and a directory module resolves to its index.js.
import("./fixtures.test.mjs");
import("./graders.test.mjs");
import("./jsc.test.mjs");
