// Mock for expo-speech — used in tests that exercise pure TS logic.
// The real module is not available in Node.js test environment.
module.exports = {
  speak: jest.fn((_text, opts) => { if (opts && opts.onDone) opts.onDone(); }),
  stop: jest.fn(),
};
