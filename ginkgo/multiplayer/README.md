# Disc golf rooms

Run `npm ci` and `npm run dev` in this directory. In a second terminal run
`npm start` in the parent directory. Open http://127.0.0.1:3000/#discgolf
and share a room link with a second browser profile for testing.

Run `npm test` with the room server running. Set ROOM_URL to a WebSocket
origin to test a deployment. Run `npm run deploy` to publish the Worker.
The production React build reads REACT_APP_ROOM_SERVER from ../.env.production.
Update the allowed origins in worker.js if the frontend moves.

Anyone with the invite can enter an open lobby. A private key in sessionStorage
lets a player recover their seat by refreshing the same tab. Keep that tab open
through the round. The host starts the round and advances holes.

Each room uses one SQLite-backed Durable Object. The server controls seats,
turns and scores. It trusts the active browser to simulate disc physics and
report the flight, so this mode is intended for friendly games.
