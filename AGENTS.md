# Repository Guidelines

## Project Structure & Module Organization

The repository currently has no source files or established directory layout. As the project grows, keep production code in `src/`, automated tests in `tests/` (or beside modules when the chosen language expects that), and static files in `assets/`. Put user-facing setup and workflow notes in `README.md`. Keep modules focused and avoid checking generated output or local environment files into source directories.

## Build, Test, and Development Commands

No build system, package manifest, or test runner is configured yet. When adding one, document its setup and canonical commands in `README.md` and keep those commands reproducible from a clean checkout. Use the project’s declared scripts or task runner for local work; do not assume commands such as `npm test` apply unless the matching tooling is present.

## Coding Style & Naming Conventions

No formatter or language-specific style has been established. Follow the conventions of the language and framework selected for each module, use the repository formatter and linter once configured, and keep names descriptive and consistent within each module. Prefer small changes that match nearby code over introducing a second style.

## Testing Guidelines

There is no test framework or coverage target configured. Add tests with new behavior and bug fixes, name test files clearly (for example, `feature.test.ts` or `test_feature.py`), and document how to run them. Run relevant checks before opening a pull request and report any checks that could not be run.

## Commit & Pull Request Guidelines

No Git history is available to establish a commit convention. Use short, imperative commit subjects; a Conventional Commit prefix is a useful default (for example, `feat: add import flow`). Pull requests should explain the change and its motivation, link related issues when available, list validation performed, and include screenshots for visible UI changes.

## Security & Configuration

Do not commit credentials, tokens, or machine-specific configuration. Provide safe examples in documentation and load secrets from environment variables or an approved local secret store.
