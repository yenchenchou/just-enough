export class LedgerError extends Error {
  constructor(code, message, line) {
    super(message);
    this.name = "LedgerError";
    this.code = code;
    this.line = line;
  }
}
