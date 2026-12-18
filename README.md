# Birb

A mobile-first portfolio dashboard in Swedish. Explore net worth, asset allocation and daily changes using fictional data.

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

In a second terminal, run `yarn dev:web` and open [localhost:4200](http://localhost:4200).
Use `yarn db:down` to stop the local database.
