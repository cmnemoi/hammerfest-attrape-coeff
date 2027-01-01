# TDD / XP
- Work in small batches.
- Find the tiniest commit you can push in production ASAP.
- Commit atomically, with [Conventional Commits](https://www.conventionalcommits.org). Each commit on `main` goes online: see `docs/put-online.md`.
- For new behaviour, write the failing test before production code.
- For refactoring, stay green and preserve behaviour.
- Run the relevant tests and static analysis before and after each batch, and fix anything you broke before continuing.

# Clean code
Whenever you write or refactor code, load the `micro-design` skill.

# Checks
- `mise run install` puts the git hooks of prek in the clone. Do it before your first commit.
- `mise run check` runs the checks of the CI, except the two that need more than this clone: the lab and the image.
- Each time `lab/` changes, run `mise run test:lab`.

# The real game
Each time a rule of the dice changes, run `mise run prove` with a few numbers: a robot plays the real game and checks the promises of the tool.

# Documentation
The pages of `docs/` follow [Diátaxis](https://diataxis.fr): a page teaches, guides, describes or explains, and does only one of them. Use short sentences and plain words.
