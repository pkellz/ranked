# ranked

Recomputes a season's skill rating from git. The rules live in a markdown contract. Which files count as a ship lives in `ranked.config.json`. Nothing in this package knows about a particular product.

## Why it exists (test)

I built this while launching a project. The launch list was a contract, and it was easy to spend a day on something else and still feel like the project moved. The rank is a referee over git. A match day pays only for a product commit, filled notes, or a slice that gets checked. There is no score file to edit. A match day with no ship costs SR. Commits that only touch the rank system, the session log, or work the contract calls out of scope do not count as a ship. The point was to make the next unchecked slice the thing that moved the number.

Requires Node 22.18 or newer.

## Use it in a project

```bash
npm install --save-dev file:../ranked
```

Add `ranked.config.json` at the project root:

```json
{
  "contractFile": "LAUNCH.md",
  "repos": ["."],
  "finalSlice": 7,
  "notesPlaceholder": "",
  "rankLivePaths": ["^ranked\\.config\\.json$"],
  "rankPaths": ["^ranked\\.config\\.json$", "^docs/session-log\\.md$"],
  "outOfScope": [],
  "productExtensions": [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".css", ".scss"],
  "productFiles": ["package.json"]
}
```

`repos` are extra git roots, relative to the config file. `contractRoot` defaults to the config's directory and must be the git root that contains `contractFile`.

`rankPaths` never count as a ship. `outOfScope` forfeits a match day when those are the only files that changed. `rankLivePaths` mark the preseason day: the first commit that touches one of them does not take a loss.

Point a script at the config:

```json
{
  "scripts": {
    "rank": "ranked --config ranked.config.json"
  }
}
```

`ranked --json` prints the report as JSON.

From code:

```ts
import { loadRank, scoreSeason } from "ranked";

const report = loadRank({ configPath: "ranked.config.json" });
```

`scoreSeason` is the pure function. Pass commits, contract versions, and a `ScorePolicy`. `loadRank` reads git and builds that policy from the config.

## Contract

The contract is markdown. A checked slice is a line like `- [x] **3. Name`. Notes are the body of `## Notes`. An empty notes body, or a body equal to `notesPlaceholder`, does not count as a ship.

```md
## Notes

Filled in.

## Ranked

- Timezone: America/New_York
- Season start: 2026-12-01
- Match days: Mon, Tue, Wed, Thu, Fri
- Skips: none
```

Weekday names are `Sun`, `Mon`, `Tue`, `Wed`, `Thu`, `Fri`, `Sat`. Skips are `YYYY-MM-DD` dates, or `none`.

Scoring, per match day in that timezone:

- Product file, filled notes, or a newly checked slice: +25, plus +40 once per slice.
- A slice checked on a day that is not a match day: +40, with no +25.
- No commits: −20.
- Commits that are only rank paths, the contract, or out-of-scope paths: −10.
- A skip listed in the contract before that day, at most two in any 14 days: 0.
- The current day stays pending until it closes.
- The season stops when `finalSlice` is checked.

There is no rank file to edit. The number comes from git.
