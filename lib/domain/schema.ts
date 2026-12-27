import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  doublePrecision,
  boolean,
  index,
  primaryKey,
  check,
  pgEnum,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () => uuid().defaultRandom().primaryKey();
const created = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const expires = () => timestamp("expires_at", { withTimezone: true }).notNull();
const coordinates = () => ({
  lat: doublePrecision().notNull(),
  lng: doublePrecision().notNull(),
});
export const diet = pgEnum("diet", ["veg", "nonveg", "eggetarian", "jain"]);
export const vegType = pgEnum("veg_type", ["veg", "nonveg", "egg"]);

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text().unique(),
    passwordHash: text("password_hash"),
    createdAt: created(),
  },
  (t) => [
    check(
      "paired_credentials",
      sql`(${t.email} IS NULL) = (${t.passwordHash} IS NULL)`,
    ),
  ],
);
const owner = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id);
export const profiles = pgTable(
  "profiles",
  {
    userId: owner().primaryKey(),
    city: text().notNull(),
    address: text().notNull(),
    ...coordinates(),
    diet: diet().notNull(),
    allergens: text().array().notNull(),
    budget: integer().notNull(),
  },
  (t) => [check("positive_budget", sql`${t.budget}>0`)],
);
export const apiTokens = pgTable(
  "api_tokens",
  {
    id: id(),
    userId: owner(),
    name: text().notNull(),
    tokenHash: text("token_hash").unique().notNull(),
    createdAt: created(),
    expiresAt: expires(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [index("tokens_owner").on(t.userId)],
);

export const restaurants = pgTable(
  "restaurants",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    city: text().notNull(),
    cuisine: text().notNull(),
    description: text().notNull(),
    ...coordinates(),
    rating: doublePrecision().notNull(),
    open_hours: text().notNull(),
    is_open: boolean().notNull(),
    price_band: integer().notNull(),
  },
  (t) => [
    index("city_cuisine").on(t.city, t.cuisine),
    index("restaurant_rating").on(t.rating),
  ],
);
const restaurant = () =>
  text("restaurant_id")
    .notNull()
    .references(() => restaurants.id);
export const dishes = pgTable(
  "dishes",
  {
    id: text().primaryKey(),
    restaurant_id: restaurant(),
    name: text().notNull(),
    veg_type: vegType().notNull(),
    jain_friendly: boolean().notNull(),
    spice_level: integer().notNull(),
    allergens: text().array().notNull(),
    price: integer().notNull(),
    prep_minutes: integer().notNull(),
    rating: doublePrecision().notNull(),
  },
  (t) => [
    index("menu").on(t.restaurant_id),
    index("diet_price").on(t.veg_type, t.price),
    index("dish_price").on(t.price),
    index("prep").on(t.prep_minutes),
    index("dish_rating").on(t.rating),
    check(
      "valid_dish",
      sql`${t.price}>0 AND ${t.prep_minutes}>0 AND ${t.spice_level} BETWEEN 0 AND 5`,
    ),
  ],
);

export const carts = pgTable("carts", {
  id: id(),
  userId: owner().unique(),
  restaurantId: restaurant(),
  requestBudget: integer("request_budget"),
  restrictions: jsonb(),
});
const dish = () =>
  text("dish_id")
    .notNull()
    .references(() => dishes.id);
export const cartItems = pgTable(
  "cart_items",
  {
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    members: jsonb(),
    dishId: dish(),
    quantity: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.cartId, t.dishId] }),
    check("cart_quantity", sql`${t.quantity}>0`),
  ],
);
export const confirmations = pgTable(
  "confirmations",
  {
    id: id(),
    userId: owner(),
    receipt: jsonb(),
    cartHash: text("cart_hash").notNull(),
    total: integer().notNull(),
    createdAt: created(),
    expiresAt: expires(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [
    index("confirmation_owner").on(t.userId),
    check("positive_preview", sql`${t.total}>0`),
  ],
);
export const orders = pgTable(
  "orders",
  {
    id: id(),
    userId: owner(),
    restaurantId: restaurant(),
    confirmationId: uuid("confirmation_id")
      .unique()
      .notNull()
      .references(() => confirmations.id),
    total: integer().notNull(),
    address: text().notNull(),
    receipt: jsonb(),
    etaMinutes: integer("eta_minutes").notNull(),
    createdAt: created(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [
    index("order_history").on(t.userId, t.createdAt),
    check("positive_order", sql`${t.total}>0`),
  ],
);
export const orderItems = pgTable(
  "order_items",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id),
    members: jsonb(),
    dishId: dish(),
    name: text().notNull(),
    unitPrice: integer("unit_price").notNull(),
    quantity: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.orderId, t.dishId] }),
    check("valid_order_line", sql`${t.quantity}>0 AND ${t.unitPrice}>0`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    hash: text().primaryKey(),
    userId: owner(),
    expiresAt: expires(),
  },
  (t) => [index("session_expiry").on(t.expiresAt)],
);

export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text().primaryKey(),
    hits: integer().notNull(),
    expiresAt: expires(),
  },
  (t) => [index("rate_limit_expiry").on(t.expiresAt)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    userId: owner(),
    title: text().notNull(),
    messages: jsonb().notNull(),
    state: jsonb().notNull(),
    updated: timestamp("updated", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("chat_owner").on(t.userId, t.updated)],
);
export const groups = pgTable("groups", {
  hash: text().primaryKey(),
  userId: owner().unique(),
  expiresAt: expires(),
});

export const customerData = pgTable("customer_data", {
  userId: owner().primaryKey(),
  verifiedAt: timestamp("verified_at", { withTimezone: true }),
  favourites: text().array().notNull().default([]),
  recent: text().array().notNull().default([]),
  addresses: jsonb()
    .$type<
      {
        label: string;
        address: string;
        city: string;
        lat: number;
        lng: number;
      }[]
    >()
    .notNull()
    .default([]),
});
export const challenges = pgTable("login_challenges", {
  userId: owner().primaryKey(),
  purpose: text().notNull(),
  linkHash: text("link_hash").unique().notNull(),
  codeHash: text("code_hash").notNull(),
  attempts: integer().default(0).notNull(),
  expiresAt: expires(),
});
export const adminLog = pgTable("admin_log", {
  id: id(),
  userId: owner(),
  action: text().notNull(),
  createdAt: created(),
});
