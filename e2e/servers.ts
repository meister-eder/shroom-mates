/**
 * Gemeinsamer Server-Aufbau für die Mock-Läufe (visual, smoke): Medusa-Mock,
 * Web-App (Node-Server, liefert statische Seiten und Shop). Die App muss vorher gebaut sein
 * (`scripts/verify.sh` erledigt das). Bei einem Umbau der App-Struktur nur
 * diese Stelle (und visual/routes.ts) anpassen.
 */
export const MOCK_PORT = 9010;

export const MOCK_SERVERS = [
  {
    command: `PORT=${MOCK_PORT} node ../mock/mock-medusa.mjs`,
    port: MOCK_PORT,
  },
  {
    command: `cd ../../apps/web && HOST=127.0.0.1 PORT=8000 node ${process.env.WEB_DIST ?? "dist"}/server/entry.mjs`,
    port: 8000,
  },
];

export const mockWebServers = MOCK_SERVERS.map((s) => ({
  ...s,
  reuseExistingServer: false,
  timeout: 60_000,
  env: { PUBLIC_MEDUSA_BACKEND_URL: `http://localhost:${MOCK_PORT}` },
}));

/** Web-App ohne erreichbares Medusa: Verhalten bei Backend-Ausfall. */
export const OUTAGE_PORT = 8001;
export const outageWebServer = {
  command: `cd ../../apps/web && HOST=127.0.0.1 PORT=${OUTAGE_PORT} MEDUSA_INTERNAL_URL=http://127.0.0.1:9 node ${process.env.WEB_DIST ?? "dist"}/server/entry.mjs`,
  port: OUTAGE_PORT,
  reuseExistingServer: false,
  timeout: 60_000,
};
