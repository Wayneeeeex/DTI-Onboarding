import process from 'process';

const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  blue: "\x1b[34m",
  cyan: "\x1b[36m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
};

export class TestSuite {
  constructor(name) {
    this.name = name;
    this.tests = [];
    this.beforeAllHooks = [];
    this.afterAllHooks = [];
    this.passed = 0;
    this.failed = 0;
  }

  beforeAll(fn) {
    this.beforeAllHooks.push(fn);
  }

  afterAll(fn) {
    this.afterAllHooks.push(fn);
  }

  test(description, fn) {
    this.tests.push({ description, fn });
  }

  async run() {
    console.log(`\n${colors.bold}${colors.cyan}▶ Suite: ${this.name}${colors.reset}`);
    const suiteStart = Date.now();

    for (const hook of this.beforeAllHooks) {
      await hook();
    }

    for (const { description, fn } of this.tests) {
      const start = Date.now();
      try {
        await fn();
        const duration = Date.now() - start;
        console.log(`  ${colors.green}✔ PASS${colors.reset} ${description} ${colors.dim}(${duration}ms)${colors.reset}`);
        this.passed++;
      } catch (err) {
        const duration = Date.now() - start;
        console.log(`  ${colors.red}✖ FAIL${colors.reset} ${description} ${colors.dim}(${duration}ms)${colors.reset}`);
        console.error(`    ${colors.red}Error:${colors.reset}`, err.message || err);
        if (err.stack) {
          const firstLine = err.stack.split('\n')[1];
          if (firstLine) console.error(`    ${colors.dim}${firstLine.trim()}${colors.reset}`);
        }
        this.failed++;
      }
    }

    for (const hook of this.afterAllHooks) {
      await hook();
    }

    const totalDuration = Date.now() - suiteStart;
    console.log(`  ${colors.dim}Summary: ${this.passed} passed, ${this.failed} failed in ${totalDuration}ms${colors.reset}`);
    return { passed: this.passed, failed: this.failed };
  }
}

export function assert(condition, message = "Assertion failed") {
  if (!condition) {
    throw new Error(message);
  }
}

export function assertEqual(actual, expected, message = "") {
  if (actual !== expected) {
    throw new Error(`${message ? message + " - " : ""}Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function assertDeepEqual(actual, expected, message = "") {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message ? message + " - " : ""}Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}
