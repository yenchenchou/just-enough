// Lets `node --test evals/brainstorm-atoms/tools/tests/` run every test file: Node 24
// treats a directory argument as a module, and a directory module resolves to its index.js.
import("./check.test.mjs");
import("./generate.test.mjs");
import("./repo.test.mjs");
