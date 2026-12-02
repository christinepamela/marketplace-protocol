/**
 * B51 smoke test: proves the runner is wired up by rendering a real component.
 *
 * ProviderHeader reads the current path and the provider session, so the two
 * things it expects from its surroundings are mocked: next/navigation (there is
 * no Next router in a test) and a signed-out provider session (the real
 * provider context reads localStorage, which is empty here). The component and
 * the provider context are the app's own code.
 *
 * The SDK singleton is mocked because this app imports `@rangkai/sdk` without
 * declaring it, and that package only resolves once `packages/sdk` is built; a
 * test should not need a build of another package to render a header.
 *
 * The mock uses a relative specifier: the `@/` alias is applied to imports,
 * but jest did not apply it to a jest.mock module name (it failed with
 * "Cannot find module '@/lib/sdk'"), so the relative path is deliberate.
 */

import { render, screen } from '@testing-library/react'
import ProviderHeader from '@/components/layout/ProviderHeader'
import { ProviderProvider } from '@/lib/contexts/ProviderContext'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
  usePathname: () => '/dashboard',
}))

jest.mock('../lib/sdk', () => ({
  sdk: { setToken: jest.fn(), clearToken: jest.fn() },
  default: {},
}))

describe('logistics-marketplace test runner', () => {
  it('renders the provider header', async () => {
    render(
      <ProviderProvider>
        <ProviderHeader />
      </ProviderProvider>
    )

    expect(await screen.findByText('Logistics Pool')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Dashboard/i })).toBeInTheDocument()
  })
})
