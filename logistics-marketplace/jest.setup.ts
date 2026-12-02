/**
 * Loaded after the test framework for every suite (see jest.config.js).
 * Adds the jest-dom matchers (toBeInTheDocument, toHaveTextContent, ...) to
 * `expect`, and brings their types for `tsc` because this file is in the app's
 * tsconfig `include`.
 */
import '@testing-library/jest-dom'
