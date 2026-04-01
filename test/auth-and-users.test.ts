import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { execSync } from "node:child_process";
import { PostgreSqlContainer } from "@testcontainers/postgresql";

type App = ReturnType<(typeof import("../src/app.js"))["createApp"]>;
let app: App;
let prisma: (typeof import("../src/db/prisma.js"))["prisma"];
let container: PostgreSqlContainer;

async function clearDb() {
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
}

describe("auth + users (integration, testcontainers)", () => {
  beforeAll(async () => {
    container = await new PostgreSqlContainer("postgres:16-alpine").start();

    process.env.NODE_ENV = "test";
    process.env.PORT = "3000";
    process.env.DATABASE_URL = `${container.getConnectionUri()}?schema=public`;
    process.env.JWT_SECRET = "test-secret-please-change";
    process.env.JWT_EXPIRES_IN = "1h";
    process.env.REFRESH_TOKEN_TTL_DAYS = "7";

    execSync("npx prisma migrate deploy", {
      stdio: "inherit",
      env: process.env
    });

    const appMod = await import("../src/app.js");
    const dbMod = await import("../src/db/prisma.js");
    app = appMod.createApp();
    prisma = dbMod.prisma;

    await clearDb();
  }, 120_000);

  afterAll(async () => {
    await clearDb();
    await prisma.$disconnect();
    await container.stop();
  }, 120_000);

  it("register -> login returns refresh token; refresh rotates; logout revokes", async () => {
    await request(app).post("/api/v1/auth/register").send({
      fullName: "User One",
      birthDate: "2000-01-02",
      email: "user1@example.com",
      password: "password1234"
    });

    const login = await request(app).post("/api/v1/auth/login").send({
      email: "user1@example.com",
      password: "password1234"
    });
    expect(login.status).toBe(200);
    expect(typeof login.body.accessToken).toBe("string");
    expect(typeof login.body.refreshToken).toBe("string");

    const refresh1 = login.body.refreshToken as string;
    const refreshed = await request(app).post("/api/v1/auth/refresh").send({ refreshToken: refresh1 });
    expect(refreshed.status).toBe(200);
    expect(typeof refreshed.body.accessToken).toBe("string");
    expect(typeof refreshed.body.refreshToken).toBe("string");
    expect(refreshed.body.refreshToken).not.toBe(refresh1);

    const logout = await request(app).post("/api/v1/auth/logout").send({
      refreshToken: refreshed.body.refreshToken
    });
    expect(logout.status).toBe(204);

    const refreshDenied = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: refreshed.body.refreshToken });
    expect(refreshDenied.status).toBe(401);
  });

  it("user cannot read another user; admin can list users", async () => {
    const u1 = await request(app).post("/api/v1/auth/register").send({
      fullName: "User A",
      birthDate: "2000-01-02",
      email: "a@example.com",
      password: "password1234"
    });
    const u2 = await request(app).post("/api/v1/auth/register").send({
      fullName: "User B",
      birthDate: "2000-01-02",
      email: "b@example.com",
      password: "password1234"
    });

    const login2 = await request(app).post("/api/v1/auth/login").send({
      email: "b@example.com",
      password: "password1234"
    });
    const token2 = login2.body.accessToken as string;

    const forbidden = await request(app)
      .get(`/api/v1/users/${u1.body.user.id}`)
      .set("authorization", `Bearer ${token2}`);
    expect(forbidden.status).toBe(403);

    const admin = await prisma.user.create({
      data: {
        fullName: "Admin",
        birthDate: new Date("1990-01-01"),
        email: "admin@example.com",
        passwordHash: await (await import("../src/utils/password.js")).hashPassword("password1234"),
        role: "admin",
        isActive: true
      }
    });
    const adminLogin = await request(app).post("/api/v1/auth/login").send({
      email: "admin@example.com",
      password: "password1234"
    });
    const adminToken = adminLogin.body.accessToken as string;
    const list = await request(app).get("/api/v1/users").set("authorization", `Bearer ${adminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.users.find((x: { id: string }) => x.id === admin.id)).toBeTruthy();

    // silence unused var warning in test runner context
    expect(u2.status).toBe(201);
  });

  it("block increments tokenVersion: old access token becomes invalid", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      fullName: "Block Me",
      birthDate: "2002-03-04",
      email: "blockme@example.com",
      password: "password1234"
    });
    const id = reg.body.user.id as string;

    const login = await request(app).post("/api/v1/auth/login").send({
      email: "blockme@example.com",
      password: "password1234"
    });
    const token = login.body.accessToken as string;

    const blocked = await request(app)
      .post(`/api/v1/users/${id}/block`)
      .set("authorization", `Bearer ${token}`);
    expect(blocked.status).toBe(200);

    const oldTokenDenied = await request(app)
      .get(`/api/v1/users/${id}`)
      .set("authorization", `Bearer ${token}`);
    expect([401, 403]).toContain(oldTokenDenied.status);

    const relogin = await request(app).post("/api/v1/auth/login").send({
      email: "blockme@example.com",
      password: "password1234"
    });
    expect(relogin.status).toBe(403);
  });

  it("change password: self requires currentPassword; admin can reset without it", async () => {
    const reg = await request(app).post("/api/v1/auth/register").send({
      fullName: "Pwd",
      birthDate: "2001-01-01",
      email: "pwd@example.com",
      password: "password1234"
    });
    const id = reg.body.user.id as string;

    const login = await request(app).post("/api/v1/auth/login").send({
      email: "pwd@example.com",
      password: "password1234"
    });
    const token = login.body.accessToken as string;

    const missingCurrent = await request(app)
      .post(`/api/v1/users/${id}/change-password`)
      .set("authorization", `Bearer ${token}`)
      .send({ newPassword: "newpass1234" });
    expect(missingCurrent.status).toBe(400);

    const ok = await request(app)
      .post(`/api/v1/users/${id}/change-password`)
      .set("authorization", `Bearer ${token}`)
      .send({ currentPassword: "password1234", newPassword: "newpass1234" });
    expect(ok.status).toBe(204);

    const reloginOld = await request(app).post("/api/v1/auth/login").send({
      email: "pwd@example.com",
      password: "password1234"
    });
    expect(reloginOld.status).toBe(401);

    const admin = await prisma.user.create({
      data: {
        fullName: "Admin2",
        birthDate: new Date("1990-01-01"),
        email: "admin2@example.com",
        passwordHash: await (await import("../src/utils/password.js")).hashPassword("password1234"),
        role: "admin",
        isActive: true
      }
    });
    const adminLogin = await request(app).post("/api/v1/auth/login").send({
      email: "admin2@example.com",
      password: "password1234"
    });
    const adminToken = adminLogin.body.accessToken as string;

    const adminReset = await request(app)
      .post(`/api/v1/users/${id}/change-password`)
      .set("authorization", `Bearer ${adminToken}`)
      .send({ newPassword: "adminset1234" });
    expect(adminReset.status).toBe(204);

    const reloginNew = await request(app).post("/api/v1/auth/login").send({
      email: "pwd@example.com",
      password: "adminset1234"
    });
    expect(reloginNew.status).toBe(200);

    expect(admin.id).toBeTruthy();
  });
});

