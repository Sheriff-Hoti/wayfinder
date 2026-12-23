# The browser talks directly to OpenRouter, and the key stays in memory

Wayfinder has no server of its own: the browser completes the OpenRouter login, holds the resulting key and calls the model directly. OpenRouter's docs say never to persist a key in browser storage, so the key lives only in page memory, and reloading or opening a new tab means connecting again.

## Considered Options

- **Encrypted cookie with a few server routes**: the safest option and survives reloads, but every model call would pass through our server. This is the upgrade path if reconnecting gets annoying.
- **`localStorage` or `sessionStorage`**: survives reloads without a server, but any malicious script on the site could read the stored key, and OpenRouter's docs forbid it.

## Consequences

- A malicious script on the open page could still misuse the key, so new keys are suggested with a $1 limit and 1-day expiry, and a Content Security Policy restricts which sites the page can connect to.
- Disconnecting only forgets the key. OpenRouter does not let an ordinary key delete itself, so people revoke it on OpenRouter.
