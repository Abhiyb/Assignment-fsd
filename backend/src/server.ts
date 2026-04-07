import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { PrismaClient, Role } from "@prisma/client";
import { z } from "zod";

const prisma = new PrismaClient();
const app = express();
app.use(cors());
app.use(express.json());

const jwtSecret = process.env.JWT_SECRET || "change_me_super_secret";
const port = Number(process.env.PORT || 4000);

type AuthPayload = {
  sub: string;
  role: Role;
  email: string;
};

type AuthedRequest = Request & { user?: AuthPayload };

const nameSchema = z.string().min(20).max(60);
const addressSchema = z.string().max(400);
const passwordSchema = z
  .string()
  .min(8)
  .max(16)
  .regex(/[A-Z]/, "Must include one uppercase letter")
  .regex(/[^A-Za-z0-9]/, "Must include one special character");

const signupSchema = z.object({
  name: nameSchema,
  email: z.string().email(),
  address: addressSchema,
  password: passwordSchema,
});

const adminCreateUserSchema = signupSchema.extend({
  role: z.nativeEnum(Role),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

const storeSchema = z.object({
  name: z.string().min(1).max(120),
  email: z.string().email(),
  address: addressSchema,
  ownerId: z.string().uuid().optional(),
});

const changePasswordSchema = z.object({
  oldPassword: z.string(),
  newPassword: passwordSchema,
});

const ratingSchema = z.object({
  rating: z.number().int().min(1).max(5),
});

function buildToken(payload: AuthPayload) {
  return jwt.sign(payload, jwtSecret, { expiresIn: "1d" });
}

function auth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  try {
    const token = header.replace("Bearer ", "");
    req.user = jwt.verify(token, jwtSecret) as AuthPayload;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
}

function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  };
}

function listQuery(req: Request) {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);
  const sortBy = String(req.query.sortBy || "createdAt");
  const order = String(req.query.order || "desc").toLowerCase() === "asc" ? "asc" : "desc";
  return { page, limit, sortBy, order: order as "asc" | "desc" };
}

app.get("/health", async (_req, res) => {
  res.json({ ok: true });
});

app.post("/auth/signup", async (req, res, next) => {
  try {
    const data = signupSchema.parse(req.body);
    const exists = await prisma.user.findUnique({ where: { email: data.email } });
    if (exists) return res.status(409).json({ message: "Email already exists" });
    const hash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: { ...data, passwordHash: hash, role: Role.USER },
    });
    const token = buildToken({ sub: user.id, role: user.role, email: user.email });
    res.status(201).json({ token });
  } catch (error) {
    next(error);
  }
});

app.post("/auth/login", async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: data.email } });
    if (!user) return res.status(401).json({ message: "Invalid credentials" });
    const ok = await bcrypt.compare(data.password, user.passwordHash);
    if (!ok) return res.status(401).json({ message: "Invalid credentials" });
    const token = buildToken({ sub: user.id, role: user.role, email: user.email });
    res.json({
      token,
      user: { id: user.id, role: user.role, email: user.email, name: user.name, address: user.address },
    });
  } catch (error) {
    next(error);
  }
});

app.patch("/auth/change-password", auth, async (req: AuthedRequest, res, next) => {
  try {
    const data = changePasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub } });
    if (!user) return res.status(404).json({ message: "User not found" });
    const ok = await bcrypt.compare(data.oldPassword, user.passwordHash);
    if (!ok) return res.status(400).json({ message: "Old password is incorrect" });
    const passwordHash = await bcrypt.hash(data.newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    res.json({ message: "Password updated successfully" });
  } catch (error) {
    next(error);
  }
});

app.get("/admin/dashboard", auth, requireRole(Role.ADMIN), async (_req, res) => {
  const [users, stores, ratings] = await Promise.all([
    prisma.user.count(),
    prisma.store.count(),
    prisma.rating.count(),
  ]);
  res.json({ totalUsers: users, totalStores: stores, totalRatings: ratings });
});

app.post("/admin/users", auth, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const data = adminCreateUserSchema.parse(req.body);
    const hash = await bcrypt.hash(data.password, 10);
    const user = await prisma.user.create({
      data: { ...data, passwordHash: hash },
      select: { id: true, name: true, email: true, address: true, role: true },
    });
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
});

app.get("/admin/users", auth, requireRole(Role.ADMIN), async (req, res) => {
  const { page, limit, sortBy, order } = listQuery(req);
  const name = String(req.query.name || "");
  const email = String(req.query.email || "");
  const address = String(req.query.address || "");
  const role = req.query.role ? String(req.query.role) : undefined;
  const where = {
    name: { contains: name, mode: "insensitive" as const },
    email: { contains: email, mode: "insensitive" as const },
    address: { contains: address, mode: "insensitive" as const },
    ...(role ? { role: role as Role } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: { id: true, name: true, email: true, address: true, role: true },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { [sortBy]: order },
    }),
    prisma.user.count({ where }),
  ]);
  res.json({ items, total, page, limit });
});

app.get("/admin/users/:id", auth, requireRole(Role.ADMIN), async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: {
      id: true,
      name: true,
      email: true,
      address: true,
      role: true,
      ownedStore: { select: { id: true, name: true } },
    },
  });
  if (!user) return res.status(404).json({ message: "User not found" });
  let ownerRating: number | null = null;
  if (user.role === Role.STORE_OWNER && user.ownedStore) {
    const avg = await prisma.rating.aggregate({
      _avg: { rating: true },
      where: { storeId: user.ownedStore.id },
    });
    ownerRating = avg._avg.rating || null;
  }
  res.json({ ...user, ownerRating });
});

app.post("/admin/stores", auth, requireRole(Role.ADMIN), async (req, res, next) => {
  try {
    const data = storeSchema.parse(req.body);
    if (data.ownerId) {
      const owner = await prisma.user.findUnique({ where: { id: data.ownerId } });
      if (!owner || owner.role !== Role.STORE_OWNER) {
        return res.status(400).json({ message: "ownerId must belong to STORE_OWNER role" });
      }
    }
    const store = await prisma.store.create({ data });
    res.status(201).json(store);
  } catch (error) {
    next(error);
  }
});

app.get("/admin/stores", auth, requireRole(Role.ADMIN), async (req, res) => {
  const { page, limit, sortBy, order } = listQuery(req);
  const name = String(req.query.name || "");
  const email = String(req.query.email || "");
  const address = String(req.query.address || "");
  const stores = await prisma.store.findMany({
    where: {
      name: { contains: name, mode: "insensitive" },
      email: { contains: email, mode: "insensitive" },
      address: { contains: address, mode: "insensitive" },
    },
    include: { ratings: { select: { rating: true } } },
    skip: (page - 1) * limit,
    take: limit,
    orderBy: { [sortBy]: order },
  });
  const total = await prisma.store.count({
    where: {
      name: { contains: name, mode: "insensitive" },
      email: { contains: email, mode: "insensitive" },
      address: { contains: address, mode: "insensitive" },
    },
  });
  const items = stores.map((s) => ({
    id: s.id,
    name: s.name,
    email: s.email,
    address: s.address,
    rating:
      s.ratings.length > 0
        ? Number((s.ratings.reduce((acc, r) => acc + r.rating, 0) / s.ratings.length).toFixed(2))
        : null,
  }));
  res.json({ items, total, page, limit });
});

app.get("/stores", auth, async (req: AuthedRequest, res) => {
  const { page, limit, sortBy, order } = listQuery(req);
  const name = String(req.query.name || "");
  const address = String(req.query.address || "");
  const stores = await prisma.store.findMany({
    where: {
      name: { contains: name, mode: "insensitive" },
      address: { contains: address, mode: "insensitive" },
    },
    include: {
      ratings: true,
    },
    skip: (page - 1) * limit,
    take: limit,
    orderBy: { [sortBy]: order },
  });
  const total = await prisma.store.count({
    where: {
      name: { contains: name, mode: "insensitive" },
      address: { contains: address, mode: "insensitive" },
    },
  });
  const items = stores.map((s) => {
    const overallRating =
      s.ratings.length > 0
        ? Number((s.ratings.reduce((acc, r) => acc + r.rating, 0) / s.ratings.length).toFixed(2))
        : null;
    const own = s.ratings.find((r) => r.userId === req.user!.sub);
    return {
      id: s.id,
      name: s.name,
      address: s.address,
      overallRating,
      userSubmittedRating: own?.rating || null,
    };
  });
  res.json({ items, total, page, limit });
});

app.post("/stores/:id/ratings", auth, requireRole(Role.USER), async (req: AuthedRequest, res, next) => {
  try {
    const { rating } = ratingSchema.parse(req.body);
    const store = await prisma.store.findUnique({ where: { id: req.params.id } });
    if (!store) return res.status(404).json({ message: "Store not found" });
    const record = await prisma.rating.upsert({
      where: { storeId_userId: { storeId: store.id, userId: req.user!.sub } },
      update: { rating },
      create: { storeId: store.id, userId: req.user!.sub, rating },
    });
    res.status(201).json(record);
  } catch (error) {
    next(error);
  }
});

app.get("/owner/dashboard", auth, requireRole(Role.STORE_OWNER), async (req: AuthedRequest, res) => {
  const store = await prisma.store.findFirst({
    where: { ownerId: req.user!.sub },
    include: {
      ratings: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });
  if (!store) return res.status(404).json({ message: "No store linked to this owner" });
  const averageRating =
    store.ratings.length > 0
      ? Number((store.ratings.reduce((acc, r) => acc + r.rating, 0) / store.ratings.length).toFixed(2))
      : null;
  const raters = store.ratings.map((r) => ({
    ratingId: r.id,
    rating: r.rating,
    userId: r.user.id,
    name: r.user.name,
    email: r.user.email,
  }));
  res.json({ store: { id: store.id, name: store.name }, averageRating, raters });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof z.ZodError) {
    return res.status(400).json({ message: "Validation failed", issues: error.issues });
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  return res.status(500).json({ message });
});

app.listen(port, () => {
  console.log(`API running at http://localhost:${port}`);
});
