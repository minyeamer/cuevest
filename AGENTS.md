# Cuevest contributor instructions

Read [the architecture guide](docs/architecture.md) before changing package boundaries or moving files. Follow the user's explicit scope.

## Language

- Write agent instructions, code comments, and commit messages in English. Comment on intent or constraints when the code alone cannot explain them.
- Use Korean for user communication, UI copy, and human-facing documentation unless requested otherwise. Preserve API identifiers and externally defined values.

## Commit messages

- Use `type(scope): summary` for every commit, including documentation and maintenance. The scope is required. Reuse an existing lowercase scope for the owning feature or package where possible.
- Choose a lowercase type such as `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, or `chore`. Start the English summary with a lowercase imperative verb and omit the trailing period.
- Example: `perf(portfolio): reuse cached valuations across page visits`. Check the subject against this format before committing.

## Ownership and dependencies

- Keep application source out of the repository root. Reserve it for project metadata, build and runtime configuration, and repository guidance.
- Start the Go process in `cmd/cuevest`. Wire dependencies in `internal/app`. Keep behavior in the owning feature package. Pass database and router dependencies explicitly. Avoid global connections and route registration in `init()`.
- Put React components, hooks, and feature styles in `web/src/features/<feature>`. Compose features and order CSS imports in `web/src/app`. Features must not import one another or the app. Move reusable code to `web/src/shared` without introducing feature dependencies.
- Keep unit tests beside the implementation and database-backed HTTP integration tests in `internal/app`.
- Append numbered migrations in `internal/platform/store/sql`. Preserve existing migration contents, filenames, and database keys (`sql/NN.sql`).
- Keep public documentation in `docs/`, private plans in the ignored `docs/draft/`, and operational tools in `scripts/`. Exclude secrets, local data, logs, and local build output from Git and the Docker build context.

## Verification

- Review `docs/architecture.md`, `scripts/check-architecture.mjs`, and the Docker build allowlist when changing boundaries or build inputs. Fix violations at their source.
- Run `npm run check:architecture`, `npm run build`, `npm test`, `go test ./...`, and `go vet ./...`. Build the web assets before compiling the Go binary. Set `CUEVEST_TEST_DATABASE` only to an isolated, empty PostgreSQL database.
- Commit each independently verified stage. Preserve Git author and email settings.
