# AgentBrain

A self-hosted command center for Claude agents, used from a PC or phone.

**Status: step 2 of Phase 1.** A Claude lead answers chat messages and sends read-only
workers into the project. Without an API key, a free demo agent takes Claude's place.

To run it on an always-on server, see [deploy/README.md](deploy/README.md).

## Run it

Needs [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm install
npm start
```

Open the pairing link it prints, then save an API key in Settings. While developing, use `npm run dev` and open the address
Vite prints. `npm run check` runs everything CI runs.

Your data is stored in `~/.agentbrain/`, outside this repo. Set `AGENTBRAIN_HOME` to
move it and `AGENTBRAIN_PORT` to change the port. The server only accepts connections
from the same machine; Tailscale forwards your other devices to it.

## Where things go

| Folder | Job | May import |
|---|---|---|
| `schemas/` | Contracts shared by everything | nothing |
| `storage/` | SQLite now; Markdown and git later | `schemas` |
| `runtime/` | Orchestrating, routing and running nodes | `schemas` |
| `server/` | HTTP, live events, wiring the parts together | `schemas`, `storage`, `runtime` |
| `ui/` | Screens; one folder per pane, shared parts in `ui/shared/` | `schemas` |
| `deploy/` | Server setup | nothing |
| `tests/` | Mirrors the folders above | anything |

- `npm run lint` enforces the import column. Files warn at 200 lines and fail at 300.
- No `utils`, `helpers`, `lib`, `db` or `agents`: name a file after what it does.
- Only `runtime/agent-sdk.ts` may import the Claude Agent SDK.
- Before adding a file, check which folder's job it belongs to. If none fits, raise it
  instead of stretching one.
