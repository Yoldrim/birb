# Birb

A mobile-first portfolio dashboard in Swedish with two fictional portfolios.

## Run locally

Requires Node.js 24, Corepack and Docker Compose. From the repository root:

```sh
corepack enable
yarn install --immutable
yarn build
yarn db:up
yarn db:init
yarn dev:api
```

In a second terminal, run `yarn dev:web` and open [Anna](http://localhost:4200/#anna) or [Erik](http://localhost:4200/#erik).
Use `yarn db:down` to stop the local database.

Pages serves both demo portfolios and the price checkpoint publicly.
