import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash("Admin@123", 10);
  const admin = await prisma.user.upsert({
    where: { email: "admin@platform.com" },
    update: {},
    create: {
      name: "Default Administrator Account Name",
      email: "admin@platform.com",
      address: "123 Admin Street, City, Country",
      passwordHash: hash,
      role: Role.ADMIN,
    },
  });

  const ownerHash = await bcrypt.hash("Owner@123", 10);
  const owner = await prisma.user.upsert({
    where: { email: "owner@store.com" },
    update: {},
    create: {
      name: "Default Store Owner Account Name",
      email: "owner@store.com",
      address: "222 Owner Avenue, City, Country",
      passwordHash: ownerHash,
      role: Role.STORE_OWNER,
    },
  });

  const store = await prisma.store.upsert({
    where: { email: "store@demo.com" },
    update: {},
    create: {
      name: "Demo Store for Platform Seed Data",
      email: "store@demo.com",
      address: "45 Demo Lane, City, Country",
      ownerId: owner.id,
    },
  });

  const userHash = await bcrypt.hash("User@123", 10);
  const user = await prisma.user.upsert({
    where: { email: "user@platform.com" },
    update: {},
    create: {
      name: "Default Normal User Account Name",
      email: "user@platform.com",
      address: "777 User Block, City, Country",
      passwordHash: userHash,
      role: Role.USER,
    },
  });

  await prisma.rating.upsert({
    where: { storeId_userId: { storeId: store.id, userId: user.id } },
    update: { rating: 4 },
    create: { storeId: store.id, userId: user.id, rating: 4 },
  });

  console.log(`Seed complete. Admin id: ${admin.id}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
