<<<<<<< HEAD
# FullStack Intern Coding Challenge - Implemented Project

This repository contains a complete implementation of the Store Ratings platform.

## Stack

- Backend: Express + TypeScript + Prisma ORM
- Database: PostgreSQL
- Frontend: React + TypeScript + Vite
- Auth: JWT

## Features Implemented

### Common

- Single login system for all roles
- JWT-based authentication
- Role-based authorization (ADMIN, USER, STORE_OWNER)
- Password update endpoint and UI
- Validation for name, email, address, password, rating

### System Administrator

- Add new users (normal/admin/store owner): `POST /admin/users`
- Add new stores: `POST /admin/stores`
- Dashboard totals: users, stores, ratings: `GET /admin/dashboard`
- View/filter/sort users list: `GET /admin/users`
- View user detail including owner rating when role is store owner: `GET /admin/users/:id`
- View/filter/sort stores list with rating: `GET /admin/stores`

### Normal User

- Signup: `POST /auth/signup`
- Login: `POST /auth/login`
- Browse stores with search and sort: `GET /stores`
- Submit or modify rating (1..5): `POST /stores/:id/ratings`

### Store Owner

- Login
- Owner dashboard with:
  - average rating
  - users who submitted ratings
  - endpoint: `GET /owner/dashboard`

## Project Structure

```text
fullstack-intern-challenge/
  backend/
    prisma/
      schema.prisma
      seed.ts
    src/
      server.ts
  frontend/
    src/
      App.tsx
      main.tsx
      styles.css
  docker-compose.yml
```

## Local Run

### 1) Start database

```bash
docker compose up -d
```

### 2) Setup backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run prisma:seed
npm run dev
```

Backend runs on `http://localhost:4000`.

### 3) Setup frontend

```bash
cd ../frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

## Seed Credentials

- Admin: `admin@platform.com` / `Admin@123`
- Store Owner: `owner@store.com` / `Owner@123`
- Normal User: `user@platform.com` / `User@123`

## Notes

- Listing endpoints support pagination and sorting query params:
  - `page`, `limit`, `sortBy`, `order`
- Filters supported for admin lists:
  - users: `name`, `email`, `address`, `role`
  - stores: `name`, `email`, `address`
=======
# Assignment-fsd
>>>>>>> b595532eaabc36862fcba6c216bc422ea3d2feae
