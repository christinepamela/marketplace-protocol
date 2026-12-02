/**
 * Jest config for logistics-marketplace.
 *
 * B51: this app had no test runner, so a frontend fix could only be checked by
 * `tsc`, which does not see behaviour. `next/jest` supplies the SWC transform
 * Next itself uses and reads the `@/*` path alias from tsconfig.json, so a
 * test imports app code the same way the app does.
 *
 * Run with `npm test` in this folder (or `npx jest <path>` from here).
 */

const nextJest = require('next/jest')

const createJestConfig = nextJest({ dir: './' })

/** @type {import('jest').Config} */
const config = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  // `.next` holds build output, never tests.
  testPathIgnorePatterns: ['/node_modules/', '/.next/'],
}

module.exports = createJestConfig(config)
