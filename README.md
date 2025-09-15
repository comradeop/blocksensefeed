# Blocksense Oracle dApp (Aurora Testnet)

Run dev server:
yarn
yarn dev

Build:
yarn build
yarn preview

Check feeds:
node scripts/checkFeedsBatch.js
node scripts/testAddr.js <address>
node scripts/findLiveFeeds.js

Put logos in public/logos/ (logos.svg, sol.svg, near.svg, bnb.svg).
Optional: set VITE_AURORA_RPC in .env.local for a faster node.
# blocksensefeed
