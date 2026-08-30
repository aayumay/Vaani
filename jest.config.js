/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  testMatch: ['**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: {
          // Relax for testing — no DOM types needed
          types: ['jest', 'node'],
        },
      },
    ],
  },
  // Ignore React Native and Expo modules — only pure TS logic is tested
  transformIgnorePatterns: [
    'node_modules/(?!(expo|@expo|react-native|@react-native)/)',
  ],
  // Map module aliases if any
  moduleNameMapper: {
    '^expo-speech$': '<rootDir>/__mocks__/expo-speech.js',
    '^expo-router$': '<rootDir>/__mocks__/expo-router.js',
  },
  verbose: true,
};
