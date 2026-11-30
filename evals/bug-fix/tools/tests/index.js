// Lets `node --test evals/bug-fix/tools/tests/` run both test files: Node 24 treats a
// directory argument as a module, and a directory module resolves to its index.js.
import("./fixtures.test.mjs");
import("./graders.test.mjs");
