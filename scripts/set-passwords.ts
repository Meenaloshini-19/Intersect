import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../lib/auth";

const prisma = new PrismaClient();

async function main() {
  const defaultPassword = process.env.BDM_DEFAULT_PASSWORD || "beatsheet123";
  const bdms = await prisma.bDM.findMany({ select: { code: true, name: true } });

  console.log(`Setting hashed passwords for ${bdms.length} BDMs...`);
  for (const bdm of bdms) {
    await prisma.bDM.update({
      where: { code: bdm.code },
      data: { passwordHash: hashPassword(defaultPassword) },
    });
  }
  console.log("Done! All BDM accounts now have salted scrypt password hashes.");
}

main()
  .catch((err) => {
    console.error("Failed to set BDM passwords:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
