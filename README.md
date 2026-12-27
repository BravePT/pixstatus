# PixStatus

**Your homelab as a living pixel-art harbor.** One look tells you if everything is fine.

**[Open the online demo](https://bravept.github.io/pixstatus/)**

![The harbor in motion: a container turns red when the database goes offline](docs/harbor.gif)

PixStatus is a status wall for a screen you leave on. It has no charts, tables or logs. Services are containers in the yard, network traffic is cars on the highway, and trouble is a container that turns red. When you need to know *why*, open Grafana. PixStatus tells you *when* to.

## Try it

You need Docker with Compose. Download this repository, open its folder and run:

```bash
docker compose up -d --build
```

Open `http://localhost:8088`. Without a homelab file it runs a demo with made-up data, marked **Demo**, and a new situation plays every minute.

Without Docker, use Node.js 22.18 or newer:

```bash
npm ci
npm run build
npm start
```

To hold the demo on one situation, set `PIXSTATUS_DEMO_SCENE` to `calm`, `busy`, `warning`, `incident` or `site-down`.

## Read the harbor

![Infographic: how to read the harbor and how it works](docs/infographic.png)

| In the harbor | In your homelab |
| --- | --- |
| Containers in the yard | Up to 24 services. The colour is the health, and red is a failure |
| Red containers on the cargo ship | Containers you switched off on purpose. They never raise an alert |
| Large and small building | The `homelab` group and the `nas` group |
| Highway | Traffic of the server you chose, not of the whole house |
| Billboard | The network and up to 3 websites, in turns |
| Cargo ship and tug | The activity of two services you choose |
| Headline | The most serious problem in your services, and any website that is down |

Green is healthy, amber is a warning, red is offline and grey is unknown. A place without paint has no service.

Hover over something for details. Click it to keep the details open, with a link to the service.

## Connect your homelab

PixStatus reads three things:

- [Netdata](https://github.com/netdata/netdata) on each machine, for containers, load and traffic;
- the web address of each service, to see that it answers;
- one public [Uptime Kuma](https://github.com/louislam/uptime-kuma) status page, if you have one.

1. Copy `config/homelab.example.json` to `my-homelab/homelab.json`.
2. Put in your own addresses and services.
3. Run `docker compose restart`.

Git ignores `my-homelab/homelab.json`, so your addresses are not published.

| Setting | Meaning |
| --- | --- |
| `refreshSeconds` | How often the collector reads, from 5 to 60. The example uses 15 |
| `timezone` | Decides day and night, for example `Europe/London` |
| `netdata` | One address per machine. The first one is the default `host` |
| `network` | The machine and interface whose traffic is shown, and the line speed |
| `network.internetCheck` | A host and port to connect to. The example uses `1.1.1.1` |
| `uptimeKuma` | Optional. `statusPage` is the last part of the page address |
| `parked` | Optional, up to 5 containers that are off on purpose |
| `boats` | Optional. The ids of the services for the cargo ship and the tug |
| `services` | 1 to 24 services |

Each service needs an `id`, a `name`, a `slot` and at least one of these:

- `container`: its name as Netdata shows it;
- `url`: its address, with an optional `check` path such as `/health`;
- `machine`: `true` for a whole machine. Add a `url` too, or it can never be shown as offline.

A slot is a fixed place, so a service is always where you expect it:

| Group | Slots |
| --- | --- |
| `homelab` | `homelab-1-1` to `1-3`, `homelab-2-1` to `2-3`, `homelab-3-1`, `homelab-3-2` |
| `media` | `media-1-1`, `media-1-2` |
| `nas` | `nas-1-1`, `nas-1-2`, `nas-2-1`, `nas-2-2` |
| `storage` | `storage-1-1`, `storage-1-2` |
| `edge` | `edge-1-1` to `1-3`, `edge-2-1` to `2-3` |
| `external` | `external-1-1`, `external-2-1` |

A mistake in the file stops the server, and the log names each problem.

## Decisions behind it

**Read-only, without the Docker socket.** Access to the Docker socket is close to root access to the machine. A wall that only shows colours should not hold that power, so container state comes from Netdata, and a service is tested the way a person would use it: by its address.

**Three minutes before red.** Containers restart for updates every day. The first missed answer is ignored, the next ones are a warning, and three minutes after the first miss the service is offline. A wall that turns red every morning is a wall people stop looking at. A service that was never seen working since the start is offline at once.

**Missing data is never green.** If Netdata does not answer, a container without an address turns grey. If the collector stops, the page keeps the last picture, turns the headline and the counts grey and says that the data is out of date. If nothing was ever loaded, the yard is empty.

**Websites are separate from services.** A website that is down appears on the billboard and under the headline, but it does not say that your homelab is broken.

**Two rhythms.** The collector reads every 15 seconds in the example, and the page asks for the result every 30 seconds.

## Requirements

- **Server:** about 100 MB of memory and under 1% of one processor core, measured with 24 services. This is the server only and does not include the browser.
- **Screen:** a browser with WebGL. It draws the animation, at up to 30 frames per second, and stops while its tab is hidden.
- **Screen size:** made for 1366×768 and larger. It opens on smaller screens, but the bar at the bottom covers part of the billboard.
- **Architecture:** developed on x86-64. The base image also exists for ARM64, but PixStatus has not been tested there.

## Update

Download the new version over the old folder, keep `my-homelab/`, and run `docker compose up -d --build`. Reload the page on the screen.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| The container keeps restarting | `docker compose logs`: the homelab file has a mistake, and the log names it |
| **Demo** instead of your services | `my-homelab/homelab.json` is missing or has another name |
| **No data** or **Stale** | The server stopped or cannot be reached. The page recovers alone |
| Every container is grey | Netdata cannot be reached from the container, or the clocks of the two machines differ by more than 45 seconds |
| A running container is red | The `container` name differs from the one in Netdata, or its `url` does not answer |
| **No data** on the network billboard | `network.interface` is not the name Netdata uses |
| Night at the wrong time | Set `timezone`. Without it, the wall uses UTC |

`localhost` inside the container is the container itself. Use the address of the machine.

## Limits

- No login. [Keep it on a trusted network](SECURITY.md).
- Traffic is what one interface carries, including local copies. It does not read routers.
- An answer below HTTP 500 counts as working, so a login page or a "not found" page is healthy.
- Netdata only shows whether a container runs. Docker's own health checks are not read.
- 24 services, 5 parked containers and 3 websites. The scene is drawn for them.
- The list of services is written by hand.
- Day is from 05:00 to 18:00 all year.

## More pictures

| Day | Night |
| --- | --- |
| ![The harbor by day, all services healthy](docs/screens/day.png) | ![The harbor at night](docs/screens/night.png) |
| **A service is offline** | **Heavy traffic** |
| ![A red container and the headline Database Offline](docs/screens/incident.png) | ![More vehicles on the highway](docs/screens/busy-traffic.png) |

![At night, the billboard and the headline name a website that is down](docs/screens/site-down.png)

## Development

```bash
npm run dev          # the page, with fixed demo data
npm test             # all tests
npm run build        # type check and build
npm run build:demo   # a demo page that needs no server, in dist-demo/
```

- `src/`: the page, with TypeScript, Vite and PixiJS.
- `server/`: the collector and web server, with Node.js and no other packages.
- `public/assets-scene-v2/`: the scene art, by day and by night.

`.github/workflows/demo.yml` publishes the demo page to GitHub Pages when you start it by hand.

## How AI was used

The code was written with OpenAI Codex and Claude Code. BravePT directed the work, made the product and design decisions and reviewed the result. The scene art was generated with AI, then cut into layers, repainted and corrected with scripts.

## License

Copyright (C) BravePT

PixStatus is free software under the [GNU Affero General Public License, version 3](LICENSE). Modified versions offered over a network must make their corresponding source code available under the same license.

The Jersey 15 font is under the SIL Open Font License 1.1, which allows it to be redistributed with its license (`public/fonts/OFL.txt`). The licenses of the packages inside the page are in `public/THIRD-PARTY-NOTICES.txt`.
