// Seeded demo accounts all use reserved example addresses (example.com etc., RFC 2606).
// Those inboxes don't exist, so we never send to them: it only wastes the free sending quota.
// Real people (including anyone an admin creates with a real address) still get every email.
const RESERVED_DOMAIN = /@(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|example|test|invalid|localhost)$/i

export function isDemoAddress(address: string): boolean {
  return RESERVED_DOMAIN.test(address.trim())
}

export function realRecipients(to: string | string[]): string[] {
  return (Array.isArray(to) ? to : [to]).filter(address => !isDemoAddress(address))
}
