# Crosscurrent

A two-player board game inspired by Quatrix, with a 5×5 board and five tile colors. Each player starts with six **Cross** and six **Slant** pieces. A Cross allows your opponent to play on any empty tile in its row or column, and a Slant allows any empty tile on either diagonal. If the required lines have no empty tiles, any empty tile is open. Win with four in a line or by holding four tiles of the same color anywhere on the board. The opening player is picked at random, then alternates on rematches.

## Play locally

With Node.js 22 or newer, run `npm start` and open [the local game](http://127.0.0.1:4318/). Two people can take turns in the same browser. `npm test` checks the rules and room API. The game has no package dependencies.

## Host on Render

The [Render Blueprint](render.yaml) creates a Free web service and runs the tests before deployment. [Deploy to Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2Famirka-s%2Fcrosscurrent) and share the service's HTTPS URL. The first visit after an idle period can take about a minute. Deploy new releases from the Render dashboard.

## Host from your laptop

Keep `npm start` running. To use a Cloudflare Quick Tunnel, run `cloudflared tunnel --url http://127.0.0.1:4318` in a second terminal. Open the HTTPS URL Cloudflare prints, click **Play online**, and send your friend the link from **Copy invite link**. They can open it in their phone browser and tap **Join match**.

The invite claims one guest seat. Each browser can refresh and keep its own seat. After a game, both players can tap **Rematch** to stay in the same room, or either player can tap **New game** to open a fresh room and invite. Rooms live in memory and expire after three hours without a move or room action. Restarting the server clears them. The laptop must remain awake and connected, and restarting the tunnel gives you a new HTTPS URL.
