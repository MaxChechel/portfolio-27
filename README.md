# maxchechel.dev

Portfolio for a design engineer. A small mascot travels the interface: a selection frame while it browses and selects, a terminal only when something runs.

## Develop

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Mascot

| Key | Does |
| --- | --- |
| ← → | Walk |
| Space | Jump |
| Enter | Preview a run (frame → terminal → frame) |
| F | Switch form (step 1 only) |
| Click the floor | Walk there |
| ` | Open the tuning panel (development and preview only) |

Every motion value lives in [components/mascot/config.ts](components/mascot/config.ts). The tuning panel edits them live and keeps them in localStorage. When the movement feels right, press **Copy config** and paste the result over the object in `config.ts`.

## Layout

```
app/                  routes and the root layout, which mounts the floor and the mascot
components/mascot/    engine (rAF loop, springs), expressions, input, panel
components/ui/        shared UI
styles/tokens.css     color, radius, type and spacing tokens, light and dark
```
