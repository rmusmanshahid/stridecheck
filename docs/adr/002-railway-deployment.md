# ADR-002: Deploy on Railway behind a same-origin proxy

Status: Accepted, 2026-11-16

## Context

StrideCheck is a demo of a rehabilitation check-in pathway with synthetic data only, built by one person in days. It needs Postgres 16, a private API and a public web app, deployed from `main` only after CI passes, with no deploy job in GitHub Actions (SPEC §9). AWS is used only for SNS alert emails.

## Alternatives considered

AWS was the first choice for hosting. It was not used for this build because the AWS account is on the Free plan, pinned to `eu-north-1` with restricted services, and one person had days, not weeks, to set up networking, a database and two services.

## Decision

**Railway hosts all three parts:** its managed Postgres, and `api` and `web` built from the repo's Dockerfiles at the workspace root. Both services deploy from `main` with Wait for CI, so a commit deploys only after `checks` and `e2e` pass; PR environments are off. Railway gives private networking between services, a generated HTTPS domain for `web` and a health check on `api` (`/api/v1/health`), with no infrastructure code to write.

**Same-origin proxy.** The browser talks only to `web`. Next.js rewrites `/api/:path*` to `API_INTERNAL_URL` (`http://api.railway.internal:3001`), and `api` has no public domain. The browser never makes a cross-origin call, so there is no CORS in production and the session cookie (httpOnly, Secure, SameSite=Lax) is first-party. The same layout runs locally against `localhost:3001` and in CI.

## Data location

The Railway services run in the EU region they are deployed to. The SNS topic is in `eu-north-1` because of the Free-plan region limit; alert messages will carry only `patientRef`, the rule code and the total. This is acceptable only because all data is synthetic. A real NHS product would keep everything, including the database, the services and notifications, in a UK region (`eu-west-2`).

## Consequences

- Every API call passes through the Next.js server: one more hop, and Next's proxy times out after 30 seconds by default.
- The rewrite target is fixed when `web` is built (a Docker build argument), so changing the API's address means rebuilding `web`, not just changing a variable.
- Railway's edge adds a proxy hop of its own in front of `web`, so `TRUST_PROXY_HOPS=2`. This was measured on the live service in S1.8, not taken from Railway's documentation; repeat the check after any networking change.
- Postgres is reached only over Railway's private network. SSL is required by parameters on `DATABASE_URL` (`sslmode=require&uselibpqcompat=true`), not by code, and the server's certificate is not verified: traffic is encrypted, but the API does not prove it is talking to the real database. Follow-up (S7.1): verify the certificate and enforce SSL in code.
- The Postgres TCP proxy is opened only while seeding and removed afterwards.
- SNS is reached with a long-lived IAM access key limited to `sns:Publish` on one topic, stored as a Railway variable.
- Lock-in is low: the images are plain Dockerfiles, and the Railway-specific values are variables (`API_INTERNAL_URL`, `TRUST_PROXY_HOPS`, the `DATABASE_URL` parameters), not code.

## Migration to AWS

**When:** before any real patient data, as part of meeting UK data residency and NHS assurance requirements. A condition, not a date.

**What it would look like,** in `eu-west-2` and defined as infrastructure as code:

- **ECS (Fargate)** runs the same two images, pushed to ECR.
- **RDS for PostgreSQL** in private subnets, with SSL verified against the RDS certificate bundle, which closes the certificate follow-up above.
- **Secrets Manager** holds `DATABASE_URL` and `JWT_SECRET`, injected into the tasks when they start.
- **One Application Load Balancer with an ACM certificate** in front of `web` only. `api` stays private, reached through service discovery, so the same-origin design carries over unchanged; `TRUST_PROXY_HOPS` is recounted for the load balancer.
- **An IAM task role** grants `sns:Publish` in place of the access key, and the SNS topic moves to `eu-west-2`.
