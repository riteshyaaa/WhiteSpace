import pg from "pg";

const { Client } = pg;
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing. Set it in the root .env file.");
}

const targetUrl = new URL(databaseUrl);
const databaseName = decodeURIComponent(targetUrl.pathname.slice(1));

if (!databaseName) {
  throw new Error("DATABASE_URL must include a PostgreSQL database name.");
}

const adminUrl = new URL(databaseUrl);
adminUrl.pathname = "/postgres";
adminUrl.searchParams.delete("schema");

const client = new Client({ connectionString: adminUrl.toString() });

try {
  await client.connect();

  const existingDatabase = await client.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [databaseName],
  );

  if (existingDatabase.rowCount) {
    console.log(`PostgreSQL database "${databaseName}" already exists.`);
  } else {
    const escapedName = databaseName.replaceAll('"', '""');

    try {
      await client.query(`CREATE DATABASE "${escapedName}"`);
      console.log(`Created PostgreSQL database "${databaseName}".`);
    } catch (error) {
      // Another dev process may have created the same database concurrently.
      if (error.code !== "42P04") throw error;
      console.log(`PostgreSQL database "${databaseName}" was created concurrently.`);
    }
  }
} catch (error) {
  if (error.code === "28P01" || error.code === "42501") {
    throw new Error(
      `Could not create or inspect database "${databaseName}". Check the PostgreSQL credentials and ensure this role has CREATEDB permission.`,
      { cause: error },
    );
  }

  throw error;
} finally {
  await client.end();
}
