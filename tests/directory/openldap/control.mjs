// Drives the test slapd for the dynamic smartldap-groups tests (b and c):
//
//   node tests/directory/openldap/control.mjs <work directory> [ldap port] [control port] [password]
//
// Starts slapd through start.sh, then takes commands on the control port (default 1392):
//
//   POST /member/add     adds uid=ldapstaff to cn=chemists (the memberof overlay then computes it)
//   POST /member/remove  takes them out again
//   POST /stop           stops slapd, to act as a directory that has gone away
//   POST /start          starts it again, with the same base and groups (no portal restart)
//
// A spec reads the control address from SLAPD_CONTROL_URL. Stop it with Ctrl-C.

/* global console, process, setTimeout */

import { execFile, spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { promisify } from "node:util";

const work = process.argv[2];
if (!work) {
  console.error(
    "usage: node control.mjs <work directory> [ldap port] [control port] [password]",
  );
  process.exit(2);
}
const ldapPort = process.argv[3] ?? "1390";
const controlPort = Number(process.argv[4] ?? "1392");
const password = process.argv[5] ?? "portal";
const host = "127.0.0.1";
const binddn = "cn=portal,dc=example,dc=edu";
const person = "uid=ldapstaff,ou=people,dc=example,dc=edu";
const group = "cn=chemists,ou=groups,dc=example,dc=edu";
const run = promisify(execFile);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The slapd pid this process is managing. slapd rewrites its pid file at each start and removes it
// at a clean exit, so it isn't a reliable liveness flag; this tracks the pid instead. null = stopped.
let slapdPid = null;

async function readPid() {
  const { readFile } = await import("node:fs/promises");
  for (let i = 0; i < 100; i++) {
    try {
      const pid = Number(
        (await readFile(path.join(work, "slapd.pid"), "utf8")).trim(),
      );
      if (pid) return pid;
    } catch {
      // not written yet
    }
    await sleep(100);
  }
  throw new Error("slapd wrote no pid");
}

async function ldapReady() {
  for (let i = 0; i < 100; i++) {
    try {
      await run("ldapsearch", [
        ...["-x", "-H", `ldap://${host}:${ldapPort}`, "-b", "", "-s", "base"],
      ]);
      return;
    } catch {
      await sleep(100);
    }
  }
  throw new Error("slapd not answering");
}

/** The first start: start.sh writes the config, loads base.ldif and groups.ldif (online, so the
 *  overlay fills memberOf), and starts slapd. */
function initialStart() {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "bash",
      [path.join(import.meta.dirname, "start.sh"), work, ldapPort, password],
      { stdio: ["ignore", "pipe", "inherit"] },
    );
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += String(chunk);
      if (out.includes("slapd ready")) resolve();
    });
    child.on("exit", (code) => {
      if (!out.includes("slapd ready"))
        reject(new Error(`start.sh exited ${code}`));
    });
  }).then(async () => {
    slapdPid = await readPid();
  });
}

/** A later start: run slapd again against the same config and data, so the groups are unchanged. */
async function startSlapd() {
  if (slapdPid !== null) return; // already running
  spawn(
    "/usr/sbin/slapd",
    ["-f", path.join(work, "slapd.conf"), "-h", `ldap://${host}:${ldapPort}/`],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  await ldapReady();
  slapdPid = await readPid();
}

async function stopSlapd() {
  if (slapdPid === null) return; // already stopped
  const pid = slapdPid;
  try {
    process.kill(pid);
  } catch {
    slapdPid = null;
    return;
  }
  for (let i = 0; i < 100; i++) {
    try {
      process.kill(pid, 0);
    } catch {
      slapdPid = null;
      return;
    }
    await sleep(100);
  }
  throw new Error(`slapd ${pid} did not stop`);
}

/**
 * Adds or removes the member with ldapmodify, so the overlay recomputes memberOf. Reaching a state
 * that already holds (adding a member twice, removing one that isn't there) is not an error here.
 */
async function member(action) {
  const child = run("ldapmodify", [
    ...["-x", "-H", `ldap://${host}:${ldapPort}`],
    ...["-D", binddn, "-w", password],
  ]);
  child.child.stdin.end(
    [
      `dn: ${group}`,
      "changetype: modify",
      `${action}: member`,
      `member: ${person}`,
      "",
    ].join("\n"),
  );
  try {
    await child;
  } catch (error) {
    // ldapmodify's exit code is the LDAP result: 16 no such value (remove when absent),
    // 20 value exists (add when present). Either means the goal state already held.
    const code = error && typeof error === "object" ? error.code : undefined;
    if (code !== 16 && code !== 20) throw error;
  }
}

const actions = {
  "/member/add": () => member("add"),
  "/member/remove": () => member("delete"),
  "/stop": () => stopSlapd(),
  "/start": () => startSlapd(),
};

await initialStart();

const server = http.createServer(async (request, response) => {
  const action = actions[request.url];
  if (request.method !== "POST" || !action) {
    response.writeHead(404).end();
    return;
  }
  try {
    await action();
    response.writeHead(204).end();
  } catch (error) {
    console.error(`${request.url}: ${error}`);
    response.writeHead(500).end(String(error));
  }
});
server.listen(controlPort, host, () =>
  console.log(`slapd control on http://${host}:${controlPort}/`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stopSlapd().finally(() => process.exit(0));
  });
