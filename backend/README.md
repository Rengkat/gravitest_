<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).


## Payment gateways (Paystack + OPay)

Both gateways run side by side. Which ones customers are offered is decided by
**three independent gates** — all must be open for a gateway to appear at checkout:

1. **Environment** — every required variable is set (non-blank). Missing names are
   logged at boot and shown in *Admin → Billing → Payment methods*.
2. **Admin switch** — `payment_gateway_configs.enabled`. A new gateway is seeded
   **OFF**; setting credentials never turns it on by itself.
3. **Frontend** — the payment-method picker only renders when 2+ gateways are
   offered; with one it is hidden and that gateway is used.

| Gateway  | Required variables |
| -------- | ------------------ |
| Paystack | `PAYSTACK_SECRET_KEY`, `PAYSTACK_CALLBACK_URL` |
| OPay     | `OPAY_MERCHANT_ID`, `OPAY_PUBLIC_KEY`, `OPAY_SECRET_KEY`, `OPAY_CALLBACK_URL`, `OPAY_RETURN_URL` |

Optional OPay: `OPAY_ENV` (`sandbox` default | `live`), `OPAY_CANCEL_URL`
(defaults to the return URL), `OPAY_EXPIRE_MINUTES` (default 30), `OPAY_BASE_URL`.
Blank values behave like unset.

- `OPAY_CALLBACK_URL` = `https://<api-host>/api/v1/webhooks/opay` (also paste it into the OPay dashboard's webhook field).
- `OPAY_RETURN_URL` = `https://<app-host>/dashboard/billing/result` (same page Paystack's `PAYSTACK_CALLBACK_URL` uses).
- Paystack webhook: `https://<api-host>/api/v1/webhooks/paystack`.

**To start offering OPay:** set the variables, restart, then *Admin → Billing →
Payment methods* → switch OPay **On** (optionally *Make default*). Check the boot
log line `opay: configured, enabled` to confirm.

Payment access is only ever granted after **server-side verification** with the
provider (Status/Verify API), never from the browser's return or a webhook body alone.

### Payment end-to-end tests

```bash
TEST_DATABASE_URL=postgres://user:pass@localhost:5432/scratch npx jest payments.e2e billing.integration
```
Uses fake provider servers; the scratch database schema is dropped and recreated.


## Troubleshooting: payments and AI

Two commands tell you what is wrong without reading logs. Neither prints secrets.

```bash
npm run gateways                    # which payment methods customers are offered, and why not
npm run gateways -- enable opay     # switch OPay on (after its OPAY_* variables are set)
npm run check:ai                    # does each AI key work, and do the models the app uses exist?
npm run check:ai -- --ping          # also send one tiny real request per active model
```

- Env files: `.env.<NODE_ENV>` is read **first** and `.env` is the fallback; the first file that
  defines a variable wins. `npm run start:dev` runs as `development`, so `.env.development`
  overrides `.env`. The server port variable is `PORT` (not `APP_PORT`).
- Google AI Studio's newer `AQ.…` keys go in `GOOGLE_AI_API_KEY` exactly like the old `AIza…` keys.
- If the AI replies "temporarily unavailable", the cause is in the backend log:
  `Primary model "…" failed: …` followed by `Fallback model "…" failed: …`.

## Redis

Redis is an accelerator, never the source of truth: every use fails open to Postgres, so the API keeps working if Redis is down.

| Use | Where |
| --- | --- |
| Rate-limit counters shared by all instances | `src/redis/redis-throttler.storage.ts` |
| Socket.IO rooms across instances | `src/redis/redis-io.adapter.ts` (needs `npm i @socket.io/redis-adapter`; the app boots without it) |
| Job queues | BullMQ |
| Cache-aside, locks, pub/sub (games overview, Heist config, notification fan-out) | `src/redis/cache.service.ts` (keys prefixed `gt:`) |

`GET /health` reports `db` and `redis` (`degraded` when only Redis is down; `503` when the database is).
