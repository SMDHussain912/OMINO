import { eq } from "drizzle-orm";
import { db, sql } from "../db/client";
import { adminAccounts } from "../db/schema";
import { hashPassword } from "../lib/crypto";

async function main() {
  const args = process.argv.slice(2);
  const email = (args[0] ?? process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = (args[1] ?? process.env.ADMIN_PASSWORD ?? "").trim();
  const name = (args[2] ?? process.env.ADMIN_NAME ?? "OMINO Admin").trim();

  if (!email || !email.includes("@") || password.length < 6) {
    console.error(
      "Usage: pnpm --filter @omino/api admin:create -- <email> <password(min 6)> [name]",
    );
    process.exit(1);
  }

  const passwordHash = hashPassword(password);
  const [existing] = await db
    .select({ id: adminAccounts.id })
    .from(adminAccounts)
    .where(eq(adminAccounts.email, email))
    .limit(1);

  if (existing) {
    await db
      .update(adminAccounts)
      .set({ name, passwordHash, isActive: true })
      .where(eq(adminAccounts.id, existing.id));
    console.log(`Updated admin account: ${email}`);
  } else {
    await db.insert(adminAccounts).values({
      email,
      name,
      passwordHash,
      role: "superadmin",
      isActive: true,
    });
    console.log(`Created admin account: ${email}`);
  }

  await sql.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
