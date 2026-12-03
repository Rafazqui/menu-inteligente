// Gestiona contraseñas de usuarios del panel.
//
// Uso:
//   npm run usuario:clave -- --list              Lista usuarios del panel
//   npm run usuario:clave -- admin               Genera una contraseña nueva para "admin"
//
// Usa la base definida en .env.local. Para producción, define DATABASE_URL_DIRECT:
//   $env:DATABASE_URL_DIRECT="postgresql://..."; npm run usuario:clave -- admin

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";

const args = process.argv.slice(2).map((a) => a.trim()).filter(Boolean);
const wantsHelp = args.includes("--help") || args.includes("-h");
const wantsList = args.includes("--list") || args.includes("-l");
const username = (args.find((a) => !a.startsWith("-")) ?? "").toLowerCase();

function usage() {
  console.log(`
Uso:
  npm run usuario:clave -- --list                 Lista usuarios del panel
  npm run usuario:clave -- <usuario>              Genera una contraseña nueva
  npm run usuario:clave -- --help                 Muestra esta ayuda

Ejemplos:
  npm run usuario:clave -- --list
  npm run usuario:clave -- admin

Notas:
  - Usa DATABASE_URL_DIRECT, DATABASE_URL_UNPOOLED o DATABASE_URL (en ese orden).
  - Carga .env.local automáticamente por el script de package.json.
  - La contraseña generada se muestra una sola vez; guárdala.
`);
}

if (wantsHelp || (!wantsList && !username)) {
  usage();
  process.exit(wantsHelp ? 0 : 1);
}

const connectionString =
  process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
  console.error("\n✗ Falta la conexión a PostgreSQL.");
  console.error("  Define DATABASE_URL en .env.local, o DATABASE_URL_DIRECT para producción.\n");
  process.exit(1);
}

function safeDbLabel(cs: string): string {
  try {
    const u = new URL(cs);
    const db = u.pathname.replace(/^\//, "") || "(sin base)";
    return `${u.hostname}${u.port ? `:${u.port}` : ""}/${db}`;
  } catch {
    return "(cadena de conexión inválida)";
  }
}

function formatUser(u: { username: string; name: string; role: string; active: number | boolean }) {
  const role = u.role === "owner" ? "dueño/owner" : u.role;
  const active = u.active ? "activo" : "DESACTIVADO";
  return `- ${u.username}  (${u.name}, ${role}, ${active})`;
}

// Mismo alfabeto que la app: sin caracteres que se confundan (0/O, 1/l/I).
const alphabet = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const password = Array.from({ length: 14 }, () => alphabet[crypto.randomInt(alphabet.length)]).join("");

const client = new pg.Client({ connectionString });
await client.connect();
try {
  const usersRes = await client.query<{
    username: string;
    name: string;
    role: string;
    active: number | boolean;
  }>("SELECT username, name, role, active FROM staff ORDER BY role, username, name");
  const users = usersRes.rows;

  console.log(`\nBase de datos: ${safeDbLabel(connectionString)}`);

  if (wantsList) {
    if (users.length === 0) {
      console.log("\nNo hay usuarios en la tabla staff.");
      console.log("Si la base es nueva, arranca la app (npm run dev) para que cree el esquema y usuarios iniciales.\n");
    } else {
      console.log("\nUsuarios del panel:\n");
      for (const u of users) console.log(formatUser(u));
      console.log("");
    }
    process.exit(0);
  }

  const r = await client.query("UPDATE staff SET password_hash = $1 WHERE username = $2 RETURNING name, active", [
    await bcrypt.hash(password, 10),
    username,
  ]);

  if (r.rowCount === 0) {
    console.error(`\n✗ No existe el usuario "${username}".`);
    if (users.length === 0) {
      console.error("  La tabla staff está vacía.");
      console.error("  Si la base es nueva, arranca la app (npm run dev) para que cree usuarios iniciales.");
      console.error("  También puedes pedirme que cree un usuario admin directamente en esta BD.\n");
    } else {
      console.error("\nUsuarios disponibles:\n");
      for (const u of users) console.error(formatUser(u));
      console.error("\nUsa el nombre exacto del usuario, por ejemplo:");
      console.error(`  npm run usuario:clave -- ${users[0].username}\n`);
    }
    process.exitCode = 1;
  } else {
    console.log(`\n✓ Nueva contraseña para "${username}" (${r.rows[0].name})\n`);
    console.log(`    ${password}\n`);
    if (!r.rows[0].active) {
      console.log("  ⚠ Este usuario está DESACTIVADO; actívalo en Configuración → Personal.\n");
    }
    console.log("  Guárdala en un lugar seguro. La puedes cambiar después en Configuración → Personal.\n");
  }
} finally {
  await client.end();
}
