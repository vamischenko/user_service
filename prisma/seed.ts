import "dotenv/config";
import { PrismaClient, UserRole } from "@prisma/client";
import { hashPassword } from "../src/utils/password.js";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const fullName = process.env.ADMIN_FULL_NAME;
  const birthDate = process.env.ADMIN_BIRTH_DATE;

  if (!email || !password || !fullName || !birthDate) {
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return;

  await prisma.user.create({
    data: {
      email,
      fullName,
      birthDate: new Date(birthDate),
      passwordHash: await hashPassword(password),
      role: UserRole.admin,
      isActive: true
    }
  });
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });

