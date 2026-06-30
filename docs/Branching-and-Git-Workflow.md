# 🌿 Branching & Git Workflow

This document outlines the branching strategy, naming conventions, and commit message standards for the DTI 11 Onboarding project. If you are new to Git, read this document carefully — **following these rules prevents 90% of merge disasters**.

## Branch Overview

| Branch | Purpose | Deployed? | Who merges into it? |
| :--- | :--- | :--- | :--- |
| `main` | Production-ready code | ✅ Production | Team lead only |
| `develop` | Active development, default working branch | ✅ Staging | Anyone (via PR) |
| `[name]-dev` | Individual developer branch | ❌ | You (it's yours!) |

### Default Branch
⚠️ **Always branch off from and merge back into `develop`.** `main` is only updated when releasing to production.

When cloning the repo for the first time, switch to `develop`:

```bash
git clone <your-repo-url>/DTI11OnboardingProject.git
cd DTI11OnboardingProject
git checkout develop
```

## Branch Naming Convention

### Personal Development Branch
Each developer has their own personal development branch. This is your "home base" — it's always there and never gets deleted:

`[name]-dev`

| Developer | Branch |
| :--- | :--- |
| Developer A | `devA-dev` |
| Developer B | `devB-dev` |
| Developer C | `devC-dev` |
| Developer D | `devD-dev` |

### Feature / Fix Branches (Optional)
For feature-specific or short-lived branches, use:

`[name]/[type]/[short-description]`

| Example | What it means |
| :--- | :--- |
| `devA/feat/onboarding-form` | Developer A is building the onboarding form |
| `devB/fix/login-bug` | Developer B is fixing a login bug |
| `devC/style/dashboard-layout` | Developer C is styling the dashboard |
| `devD/refactor/auth-service` | Developer D is refactoring the auth service |

## Workflow

### The Big Picture

```text
develop
   │
   ├──► devA-dev         ← your personal branch
   │         │
   │         ├──► devA/feat/onboarding-form    ← feature branch (optional)
   │         │         │
   │         │         ▼
   │         │    (open PR to develop)
   │         │
   │         ▼
   │    (open PR to develop when done)
   │
   ▼
 main  ← only when releasing to production
```

### Daily Step-by-Step Workflow

#### 🌅 Start of Day — Sync your branch
Before writing any code, always sync your branch with the latest changes from `develop`. This prevents conflicts from piling up.

```bash
# Step 1: Get the latest develop
git checkout develop
git pull origin develop

# Step 2: Switch to your branch and merge develop into it
git checkout [name]-dev
git merge develop
```

> **What does `git merge develop` do?** It takes all the new commits from `develop` (which may include your teammates' merged PRs) and brings them into your branch. This keeps your branch up-to-date.

#### 💻 During the Day — Make changes and commit
```bash
# Stage all changed files
git add .

# Commit with a descriptive message (see Commit Convention below)
git commit -m "feat: add onboarding form validation"
```

> **Tip:** Commit frequently! Small, focused commits are much easier to review and revert than one giant commit at the end of the day.

#### 🚀 End of Day — Push your branch
```bash
git push origin [name]-dev
```

#### 📬 When Ready — Open a Pull Request
Go to GitHub and open a Pull Request from `[name]-dev` → `develop`. Add a clear title and description explaining what changed and why.

### Visual Example: A Full Day for a Developer

```text
09:00 AM  git checkout develop && git pull origin develop
          git checkout devA-dev && git merge develop
          
10:30 AM  git add .
          git commit -m "feat: add task progress bar component"
          
12:00 PM  git add .
          git commit -m "style: update progress bar colors"
          
03:00 PM  git add .
          git commit -m "fix: progress bar not updating on task completion"
          
05:00 PM  git push origin devA-dev
          → Opens PR on GitHub: "devA-dev → develop"
```

## Commit Message Convention

We follow the [Conventional Commits](https://www.conventionalcommits.org/) standard. This isn't just about being neat — some tools can automatically generate changelogs from these messages.

### Format
```
<type>: <short description>
```

### Types

| Type | When to use | Example |
| :--- | :--- | :--- |
| `feat` | Adding a new feature | `feat: add user progress dashboard` |
| `fix` | Fixing a bug | `fix: resolve duplicate submission on form` |
| `style` | UI/CSS changes, no logic change | `style: update sidebar layout` |
| `refactor` | Code restructure, no feature or bug change | `refactor: extract validation logic into lib` |
| `chore` | Config, tooling, dependency updates | `chore: update dependencies` |
| `docs` | Documentation changes | `docs: add setup instructions to README` |
| `test` | Adding or updating tests | `test: add unit tests for auth service` |
| `perf` | Performance improvements | `perf: optimize user list query` |
| `revert` | Reverting a previous commit | `revert: undo task card redesign` |

### Rules
*   ✅ Use **lowercase** for the description
*   ✅ Keep the description short and clear (**under 72 characters**)
*   ❌ **No period** at the end
*   ❌ Don't use vague messages like `fix: fixed stuff` or `feat: updates`

### Good vs. Bad Commit Messages

| ❌ Bad | ✅ Good |
| :--- | :--- |
| `update` | `feat: add email validation to register form` |
| `fix bug` | `fix: prevent double-click submit on login` |
| `changes` | `refactor: move db connection to lib/db.js` |
| `asdfasdf` | Don't. Just don't. |
| `WIP` | `feat: add task list component (incomplete)` |

## Pull Request Guidelines

### Before Opening a PR
- [ ] Your code runs locally without errors
- [ ] You've synced your branch with the latest `develop`
- [ ] You've tested the feature/fix manually
- [ ] Your commit messages follow the convention above

### PR Rules
*   PRs should target `develop`, **never** directly to `main`
*   Keep PRs small and focused — **one feature or fix per PR**
*   Add a clear title and description of what changed
*   Request at least **one review** before merging
*   Delete your feature branch after merging (keep `[name]-dev` branches)

### Writing a Good PR Description
```markdown
## What changed?
Added the onboarding task progress bar component.

## Why?
Users need to see their completion percentage on the dashboard.

## How to test?
1. Log in as a trainee
2. Navigate to the Dashboard
3. You should see a progress bar showing X/Y tasks completed

## Screenshots (if UI change)
[Attach a screenshot here]
```

## Handling Merge Conflicts

Merge conflicts happen when two people edit the **same line** in the **same file**. Git doesn't know which version to keep, so it asks you to decide.

### What a conflict looks like in your code:
```text
<<<<<<< HEAD
const greeting = "Hello from your branch";
=======
const greeting = "Hello from develop";
>>>>>>> develop
```

### How to resolve:
1. **Open the conflicted file** in VS Code — it will highlight the conflict with color coding.
2. **Choose one of three options:**
   - **Accept Current Change** (keep your version)
   - **Accept Incoming Change** (keep develop's version)
   - **Accept Both Changes** (keep both — then manually edit to make sense)
3. **Remove** the `<<<<<<<`, `=======`, and `>>>>>>>` markers.
4. **Test** your code to make sure it still works.
5. **Stage and commit** the resolved file:
   ```bash
   git add .
   git commit -m "chore: resolve merge conflict in TaskCard.jsx"
   ```

### How to Avoid Conflicts
*   **Sync daily** — run `git merge develop` into your branch every morning.
*   **Communicate** — if two people need to edit the same file, coordinate so you don't work on overlapping sections.
*   **Keep PRs small** — the fewer files you change, the lower the chance of conflicts.

## Common Git Mistakes & How to Fix Them

### "I committed to the wrong branch!"
```bash
# Undo the last commit but keep the changes
git reset --soft HEAD~1

# Switch to the correct branch
git checkout [correct-branch]

# Re-commit there
git add .
git commit -m "feat: your message here"
```

### "I need to undo my last commit"
```bash
# Undo commit but keep changes staged
git reset --soft HEAD~1

# Undo commit AND unstage changes (files still exist)
git reset HEAD~1

# ⚠️ NUCLEAR OPTION: Undo commit and DELETE changes permanently
git reset --hard HEAD~1
```

### "I accidentally committed my `.env` file!"
```bash
# Remove it from tracking (keeps the local file)
git rm --cached .env
git commit -m "chore: remove .env from tracking"
git push origin [name]-dev
```
Then immediately **rotate all secrets** (change passwords, regenerate API keys).

### "My branch is way behind develop and I have tons of conflicts"
```bash
# Option 1: Merge develop (may have many conflicts but preserves history)
git checkout [name]-dev
git merge develop
# Resolve conflicts file by file

# Option 2: Rebase (cleaner history but more advanced)
git checkout [name]-dev
git rebase develop
# Resolve conflicts, then: git rebase --continue
```

## Merging to main

Only the team lead merges `develop` into `main` when a release is ready. No developer should push directly to `main`.

```bash
git checkout main
git merge develop
git push origin main
```

## Quick Reference Card

```bash
# ═══════════════════════════════════════════════
# 🌅 START OF DAY — Sync your branch
# ═══════════════════════════════════════════════
git checkout develop && git pull origin develop
git checkout [name]-dev && git merge develop

# ═══════════════════════════════════════════════
# 💻 DURING THE DAY — Commit changes
# ═══════════════════════════════════════════════
git add .
git commit -m "feat: your message here"

# ═══════════════════════════════════════════════
# 🚀 END OF DAY — Push your branch
# ═══════════════════════════════════════════════
git push origin [name]-dev

# ═══════════════════════════════════════════════
# 📬 WHEN READY — Open PR on GitHub
# ═══════════════════════════════════════════════
# Go to GitHub → New Pull Request → [name]-dev → develop
```
