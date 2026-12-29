# PaperTrail

PaperTrail gives an operations team a single view of document orders and lets customers check their own order progress. It uses React, TypeScript, Express, and SQLite.

## Run locally

Use Node.js 24.4+ and run these three commands from the cloned repository.

```sh
npm ci
npm test
npm run dev
```

Open [Order overview](http://127.0.0.1:5173), [Priority queue](http://127.0.0.1:5173/priority), or [Customer tracking](http://127.0.0.1:5173/track). The app seeds its SQLite file from [orders.json](orders.json) on first start. Sample customer lookup: `PT-1003` and `mei.tanaka@example.com`. To see a held order, use `PT-1004` and `lucas.pereira@example.com`.

Run `npm run build` then `npm start` to serve the production build locally. `PAPERTRAIL_DB` can point the server at a different SQLite file for a fresh demo. The default server binds to the loopback interface.

## Business rules and sample data

- The fixed business date is January 11, 2027. Set `PAPERTRAIL_TODAY` to a different ISO date or edit [server/config.ts](server/config.ts). Dates use UTC calendar arithmetic. The receipt date is day zero, and Monday through Friday count even on holidays.
- Delivery closes the deadline status. On-hold orders still count as open and continue accruing lateness. The risk window includes today and runs through the second following working day. The customer’s requested date affects the priority queue only.
- Customer lookups trim and normalize the email and reference. PT-1007 and PT-1008 share customer and service details, but their distinct references keep them separate. The imported hold for PT-1009 keeps its missing reason. New holds require one.
- Resuming sets the stage date to the business date and restores the previous stage. Audit timestamps use the actual time of each change. The history starts empty for imports because the source only supplies the current state. Each successful change and its history entry commit together. The version check rejects stale or repeated submissions.
- The customer sees the service, progress, pause state, and last update. Internal hold reasons, deadlines, staff names, and audit history stay on the operations side.

## Part 2 · The morning queue

The queue takes up to ten orders that can be advanced and sorts by the earlier of the service due date and the customer’s requested date. It breaks ties by oldest received date, then reference. Each row explains the date used. Overdue deadlines rise to the top, while an earlier customer commitment can bring a seemingly on-track order forward. Held orders have their own list so a blocker is visible and does not consume a work slot.

This can rank badly if a late submission is waiting on an authority and the team cannot speed it up. It could sit ahead of an order the team can finish today. Before changing the ranking, I’d ask the operations lead which stages she can act on directly, how long those actions take, and when a hold can be resolved with a quick call.

## Implementation and review

The project uses Node’s built-in SQLite interface with prepared statements and explicit transactions for stage changes and history. Its [API reference](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) explains the synchronous connection and statement API. One implementation detail worth reviewing is the separation between the application’s simulated business date and SQLite’s real audit timestamp, which the app writes explicitly on each successful change.

Codex read the brief, implemented the app and tests, and generated the artwork for the initial dashboard. The automated tests exercise the running API as well as the business rules. An early mobile layout used a horizontally scrolling table. It now uses cards so the stage, deadline, and order link fit on a phone.

Before submission, add your own account of which tool was new to you, how you learned it, what confused you, what you reviewed or changed in the AI output, and how much time you spent. Those details depend on your own experience.

<details>
<summary>Dashboard artwork</summary>

The initial design used an illustration produced by the built-in image generation tool and saved as [public/dispatch.jpg](public/dispatch.jpg). The current theme uses a shared CSS illustration. This was the prompt for the initial artwork.

> Use case: stylized-concept. Create a wide, refined editorial 3D paper-sculpture illustration for the right half of a document operations dashboard banner. Deep evergreen backdrop exactly around #103d34, full bleed, mostly quiet, with an isometric floating stack of pale ivory document sheets and thin jade-green offset sheets, the top document marked only by 3 thin green lines and a little emerald approval seal, and a folded pale mint paper airplane lifting above the stack. Add a restrained hairline curved dotted orbit and a tiny warm chartreuse gleam or two, evoking document delivery. Composition weight on the right two-thirds, keep the far left and all edges empty deep evergreen to blend, generous breathing room, all objects visible, aspect ratio 3:2 landscape. Tactile matte cardstock, geometric minimalism, subtle dimensional shadows, sophisticated fintech art direction. No letters, no digits, no copy, no watermarks, no border.

</details>

## Scope and next steps

The operations API is a local take-home demo without staff authentication, as allowed by the brief. Before hosting with real data, add staff authentication and role-based access, customer lookup rate limiting or stronger verification, and a privacy review. To walk through the implementation, open one order, demonstrate advancing, holding, and resuming it, then show how [server/store.ts](server/store.ts) commits the stage and audit row together. The priority queue and normalized customer lookup provide two short follow-up examples.

The accompanying `PaperTrail Demo.mp4` is a 3 minute, 20 second captioned walkthrough of these flows and the transaction code. It is a separate submission artifact.
