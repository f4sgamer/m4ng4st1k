import { sql } from "drizzle-orm";
import {
  boolean, check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, real, serial, text, timestamp, uniqueIndex, uuid, type AnyPgColumn,
} from "drizzle-orm/pg-core";

// Bütün para alanları KURUŞ cinsinden tamsayıdır.
const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();

export const sourceType = pgEnum("source_type", ["api", "affiliate_feed", "xml_feed", "scrape", "sample"]);
export const matchStatus = pgEnum("match_status", ["pending", "auto", "approved", "rejected"]);
export const seriesStatus = pgEnum("series_status", ["ongoing", "completed", "hiatus"]);
export const runStatus = pgEnum("run_status", ["running", "success", "partial", "failed"]);
export const userRole = pgEnum("user_role", ["user", "admin"]);

/* ---------- Katalog ---------- */
export const stores = pgTable("stores", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  homepage: text("homepage").notNull(),
  adapterKey: text("adapter_key").notNull(),
  sourceType: sourceType("source_type").notNull(),
  active: boolean("active").notNull().default(true),
  /** null: bilinmiyor */
  shippingFee: integer("shipping_fee"),
  freeShippingThreshold: integer("free_shipping_threshold"),
  /** "{url}" yer tutuculu affiliate şablonu; boşsa ürün linki doğrudan kullanılır. */
  affiliateTemplate: text("affiliate_template"),
  minRequestIntervalMs: integer("min_request_interval_ms").notNull().default(5000),
  createdAt: createdAt(),
});

export const publishers = pgTable("publishers", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
  /** Manga filtresindeki izin listesi (admin panelden düzenlenecek). */
  allowed: boolean("allowed").notNull().default(true),
  /** Yönetici karar verdiyse koddaki varsayılan liste bunu değiştirmez. */
  decidedByAdmin: boolean("decided_by_admin").notNull().default(false),
});

export const genres = pgTable("genres", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
});

export const series = pgTable("series", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
  author: text("author"),
  publisherId: integer("publisher_id").notNull().references(() => publishers.id),
  status: seriesStatus("status").notNull().default("ongoing"),
  popularity: integer("popularity").notNull().default(0),
  description: text("description"),
  /** Kitaplıktaki raf (kategori). */
  shelf: text("shelf"),
  /** Japonya yayın durumu ve toplam cilt sayısı. */
  jpStatus: seriesStatus("jp_status"),
  jpVolumes: integer("jp_volumes"),
  /** Anime sonrası devam notu ve başlanacak cilt no. */
  animeNote: text("anime_note"),
  animeResumeVolume: integer("anime_resume_volume"),
  /** Yönetici elle düzenlediyse dosyadaki raf ve özet üzerine yazmaz. */
  editedByAdmin: boolean("edited_by_admin").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("series_publisher_idx").on(t.publisherId)]);

export const seriesGenres = pgTable("series_genres", {
  seriesId: integer("series_id").notNull().references(() => series.id, { onDelete: "cascade" }),
  genreId: integer("genre_id").notNull().references(() => genres.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.seriesId, t.genreId] }), index("series_genres_genre_idx").on(t.genreId)]);

export const volumes = pgTable("volumes", {
  id: serial("id").primaryKey(),
  seriesId: integer("series_id").notNull().references(() => series.id),
  number: integer("number").notNull(),
  slug: text("slug").notNull().unique(),
  isbn: text("isbn").unique(),
  /** Doğrulanmış Amazon.com.tr ürün kodu (10 haneli ASIN / ISBN-10). Varsa doğrudan /dp/{ASIN} sayfasına gider. */
  amazonAsin: text("amazon_asin"),
  /** Birden çok cildi içeren baskılar için "25-26" gibi gösterim; yoksa number kullanılır. */
  label: text("label"),
  coverUrl: text("cover_url"),
  /** Sunucumuzda saklanan kapak dosyası (COVER_DIR). */
  coverFile: text("cover_file"),
  /** Çözünürlüğü yetersiz (MIN_COVER_WIDTH altı) ya da bozuk çıkan kapak adresleri; bir daha denenmez. */
  coverRejected: text("cover_rejected").array().notNull().default(sql`'{}'::text[]`),
  /** Kapaktan çıkarılan sırt rengi (#rrggbb). */
  tone: text("tone"),
  releaseDate: date("release_date"),
  /** Yayınevi veya mağazalarda ön siparişe açılmış cilt. */
  isPreorder: boolean("is_preorder").notNull().default(false),
  /** Yayınevinin kutulu seti (birden çok cilt tek üründe). number aralığın ilk cildidir; label setin adıdır. */
  isSet: boolean("is_set").notNull().default(false),
  /** Kapak ISBN ile en son ne zaman arandı (bulunamazsa bir hafta beklenir). */
  coverCheckedAt: ts("cover_checked_at"),
  /** Türkçe karakterleri sadeleştirilmiş arama metni (lib/text.ts içindeki fold). */
  searchText: text("search_text").notNull(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("volumes_series_number_uq").on(t.seriesId, t.number).where(sql`NOT ${t.isSet}`),
  index("volumes_release_idx").on(t.releaseDate),
  index("volumes_amazon_asin_idx").on(t.amazonAsin),
]);

/* ---------- Mağaza ürünleri ve fiyat ---------- */
/** Mağazadan gelen ham ürün. volumeId boş olabilir: eşleşme bekliyor demektir. */
export const listings = pgTable("listings", {
  id: serial("id").primaryKey(),
  storeId: integer("store_id").notNull().references(() => stores.id),
  volumeId: integer("volume_id").references(() => volumes.id),
  externalId: text("external_id").notNull(),
  url: text("url").notNull(),
  rawTitle: text("raw_title").notNull(),
  rawPublisher: text("raw_publisher"),
  rawCategory: text("raw_category"),
  publisherId: integer("publisher_id").references(() => publishers.id),
  rawAuthor: text("raw_author"),
  rawReleaseDate: date("raw_release_date"),
  coverUrl: text("cover_url"),
  isbnCheckedAt: ts("isbn_checked_at"),
  isbn: text("isbn"),
  price: integer("price").notNull(),
  listPrice: integer("list_price"),
  /** Boşsa mağazanın genel kargo kuralı geçerlidir. */
  shippingFee: integer("shipping_fee"),
  inStock: boolean("in_stock").notNull().default(true),
  isPreorder: boolean("is_preorder").notNull().default(false),
  matchStatus: matchStatus("match_status").notNull().default("pending"),
  matchScore: real("match_score"),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("listings_store_external_uq").on(t.storeId, t.externalId),
  index("listings_volume_idx").on(t.volumeId),
  index("listings_isbn_idx").on(t.isbn),
  index("listings_match_idx").on(t.matchStatus),
  check("listings_price_positive", sql`${t.price} > 0`),
]);

/** Yalnızca fiyat veya stok değiştiğinde satır eklenir. */
export const priceHistory = pgTable("price_history", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  price: integer("price").notNull(),
  inStock: boolean("in_stock").notNull(),
  recordedAt: ts("recorded_at").notNull().defaultNow(),
}, (t) => [index("price_history_listing_time_idx").on(t.listingId, t.recordedAt)]);

/** Admin onayına düşen eşleşme adayları. */
export const matchCandidates = pgTable("match_candidates", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").notNull().references(() => volumes.id, { onDelete: "cascade" }),
  score: real("score").notNull(),
  reasons: jsonb("reasons"),
  status: matchStatus("status").notNull().default("pending"),
  reviewedBy: uuid("reviewed_by").references(() => users.id),
  reviewedAt: ts("reviewed_at"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("match_candidates_uq").on(t.listingId, t.volumeId)]);

export const scraperRuns = pgTable("scraper_runs", {
  id: serial("id").primaryKey(),
  storeId: integer("store_id").notNull().references(() => stores.id),
  status: runStatus("status").notNull().default("running"),
  startedAt: ts("started_at").notNull().defaultNow(),
  finishedAt: ts("finished_at"),
  itemsSeen: integer("items_seen").notNull().default(0),
  itemsUpdated: integer("items_updated").notNull().default(0),
  errorCount: integer("error_count").notNull().default(0),
  lastError: text("last_error"),
}, (t) => [index("scraper_runs_store_idx").on(t.storeId, t.startedAt)]);

/* ---------- Kullanıcı ---------- */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  role: userRole("role").notNull().default("user"),
  emailVerifiedAt: ts("email_verified_at"),
  /** Paylaşılabilir kişisel raf kullanıcı adı (/raf/[handle]). */
  handle: text("handle").unique(),
  shelfPublic: boolean("shelf_public").notNull().default(false),
  /** Kişisel kitaplık görünüm tercihleri (tema, sıralama, vitrin, yıllık hedef…). Bkz. lib/shelf-prefs. */
  shelfPrefs: jsonb("shelf_prefs").notNull().default(sql`'{}'::jsonb`),
  /** Herkese açık rafın görüntülenme sayısı. */
  shelfViews: integer("shelf_views").notNull().default(0),
  wishlistDigest: boolean("wishlist_digest").notNull().default(true),
  createdAt: createdAt(),
});

/** Çerezdeki anahtarın yalnızca özeti saklanır. */
export const sessions = pgTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: createdAt(),
}, (t) => [index("sessions_user_idx").on(t.userId)]);

/** Tek kullanımlık e-posta bağlantıları (doğrulama, parola yenileme) */
export const authTokens = pgTable("auth_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  expiresAt: ts("expires_at").notNull(),
}, (t) => [index("auth_tokens_user_idx").on(t.userId)]);

export const mailOutbox = pgTable("mail_outbox", {
  id: serial("id").primaryKey(),
  recipient: text("recipient").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("pending"),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
  nextTryAt: ts("next_try_at").notNull().defaultNow(),
  sentAt: ts("sent_at"),
  createdAt: createdAt(),
}, (t) => [index("mail_outbox_status_idx").on(t.status, t.nextTryAt)]);

export const favorites = pgTable("favorites", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  seriesId: integer("series_id").notNull().references(() => series.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.seriesId] })]);

export const collectionItems = pgTable("collection_items", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").notNull().references(() => volumes.id, { onDelete: "cascade" }),
  read: boolean("read").notNull().default(false),
  paidPrice: integer("paid_price"),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.volumeId] })]);

export const wishlistItems = pgTable("wishlist_items", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").notNull().references(() => volumes.id, { onDelete: "cascade" }),
  /** İndirim e-postasının kıyas fiyatı (kuruş): son bildirilen ya da o zamandan beri görülen en yüksek fiyat */
  seenPrice: integer("seen_price"),
  notifiedAt: ts("notified_at"),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.volumeId] }), index("wishlist_items_volume_idx").on(t.volumeId)]);

export const priceAlerts = pgTable("price_alerts", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").notNull().references(() => volumes.id, { onDelete: "cascade" }),
  /** "price": hedef fiyata inince, "stock": stoka girince */
  kind: text("kind").notNull().default("price"),
  targetPrice: integer("target_price").notNull().default(0),
  active: boolean("active").notNull().default(true),
  lastNotifiedAt: ts("last_notified_at"),
  /** Alarm çaldığındaki fiyat */
  hitPrice: integer("hit_price"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("price_alerts_user_volume_uq").on(t.userId, t.volumeId), index("price_alerts_volume_idx").on(t.volumeId)]);

/* ---------- Gelir ---------- */
/** Kişisel veri (IP vb.) tutulmaz. */
export const clickEvents = pgTable("click_events", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  price: integer("price").notNull(),
  clickedAt: ts("clicked_at").notNull().defaultNow(),
}, (t) => [index("click_events_listing_idx").on(t.listingId, t.clickedAt)]);

export const sponsoredSlots = pgTable("sponsored_slots", {
  id: serial("id").primaryKey(),
  storeId: integer("store_id").notNull().references(() => stores.id),
  placement: text("placement").notNull(),
  startsAt: ts("starts_at").notNull(),
  endsAt: ts("ends_at").notNull(),
  active: boolean("active").notNull().default(true),
});

/* ---------- Mangastik İkinci El Manga Pazaryeri (C2C) ---------- */
/** Üyelerin doğrudan %0 satıcı komisyonuyla ikinci el manga sattığı ilan tablosu. */
export const marketListings = pgTable("market_listings", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  sellerId: uuid("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  seriesId: integer("series_id").references(() => series.id, { onDelete: "set null" }),
  volumeId: integer("volume_id").references(() => volumes.id, { onDelete: "set null" }),
  isSet: boolean("is_set").notNull().default(false),
  /** Ör: "1. Cilt" veya "1-5. Cilt Set" */
  volumeSpec: text("volume_spec"),
  volumeCount: integer("volume_count").notNull().default(1),
  title: text("title").notNull(),
  description: text("description").notNull(),
  /** "sifir_gibi" | "cok_iyi" | "iyi" | "okunmus" */
  condition: text("condition").notNull().default("cok_iyi"),
  conditionTags: text("condition_tags").array().notNull().default(sql`'{}'::text[]`),
  /** Kuruş cinsinden satış fiyatı (satıcıya %100 net kalır) */
  price: integer("price").notNull(),
  city: text("city").notNull(),
  district: text("district"),
  /** "kargo" | "elden" | "ikisi" */
  deliveryMode: text("delivery_mode").notNull().default("ikisi"),
  /** "alici" | "satici" */
  shippingPayer: text("shipping_payer").notNull().default("alici"),
  /** Sunucuda saklanan WebP fotoğraf yolları (/api/pazar/foto/...) */
  photos: text("photos").array().notNull().default(sql`'{}'::text[]`),
  /** "active" | "reserved" | "sold" | "removed" */
  status: text("status").notNull().default("active"),
  views: integer("views").notNull().default(0),
  searchText: text("search_text").notNull(),
  /** "Yenile" ile sıralamada en üste taşınma zamanı */
  bumpedAt: ts("bumped_at").notNull().defaultNow(),
  /** Süre dolunca "expired" olur; satıcı ücretsiz yeniden yayına alabilir. */
  expiresAt: ts("expires_at"),
  /** Fiyat düşürüldüyse önceki fiyat ("Fiyatı düştü" rozeti) */
  previousPrice: integer("previous_price"),
  /** Takasa açık mı; satıcının karşılığında aradığı */
  swapOk: boolean("swap_ok").notNull().default(false),
  swapWants: text("swap_wants"),
  /** Şikayet eşiğini aşan ilanlar yönetici incelemesine kadar listelerde gizlenir. */
  flagged: boolean("flagged").notNull().default(false),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index("market_listings_status_created_idx").on(t.status, t.createdAt),
  index("market_listings_series_idx").on(t.seriesId, t.status),
  index("market_listings_seller_idx").on(t.sellerId, t.status),
  index("market_listings_price_idx").on(t.status, t.price),
  index("market_listings_bumped_idx").on(t.status, t.bumpedAt),
]);

/** Sistem içi teklif / pazarlık (özel ilan açma derdini bitirir). */
export const marketOffers = pgTable("market_offers", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => marketListings.id, { onDelete: "cascade" }),
  buyerId: uuid("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  offerPrice: integer("offer_price").notNull(),
  message: text("message"),
  /** "pending" | "countered" | "accepted" | "rejected" | "cancelled" | "expired" | "used" */
  status: text("status").notNull().default("pending"),
  sellerReply: text("seller_reply"),
  /** "fiyat" | "takas" | "ozel" (favorileyenlere satıcı teklifi) */
  kind: text("kind").notNull().default("fiyat"),
  /** Satıcının karşı teklifi */
  counterPrice: integer("counter_price"),
  /** Takas teklifinde alıcının karşılığında verdiği ilan veya açıklama */
  swapListingId: integer("swap_listing_id").references(() => marketListings.id, { onDelete: "set null" }),
  swapText: text("swap_text"),
  expiresAt: ts("expires_at"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index("market_offers_listing_idx").on(t.listingId, t.status),
  index("market_offers_buyer_idx").on(t.buyerId, t.createdAt),
]);

/** Güvenli alışveriş & emanet siparişleri (iade halinde alıcı güvencesi %100 iade garantili). */
export const marketOrders = pgTable("market_orders", {
  id: serial("id").primaryKey(),
  orderCode: text("order_code").notNull().unique(),
  listingId: integer("listing_id").notNull().references(() => marketListings.id, { onDelete: "restrict" }),
  buyerId: uuid("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  sellerId: uuid("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  itemPrice: integer("item_price").notNull(),
  /** %4,9 (min 9,90 TL, tavan 49 TL); elden teslimde 0 */
  buyerProtectionFee: integer("buyer_protection_fee").notNull().default(0),
  /** Bireysel satıcı komisyonu: %0 */
  sellerCommission: integer("seller_commission").notNull().default(0),
  shippingFee: integer("shipping_fee").notNull().default(0),
  totalPaid: integer("total_paid").notNull(),
  /** "kargo" | "elden" */
  deliveryMethod: text("delivery_method").notNull().default("kargo"),
  /** "awaiting_shipment" | "shipped" | "completed" | "disputed" | "refunded" | "cancelled" */
  status: text("status").notNull().default("awaiting_shipment"),
  shippingCarrier: text("shipping_carrier"),
  trackingCode: text("tracking_code"),
  shippingAddress: text("shipping_address"),
  buyerNote: text("buyer_note"),
  /** Aynı satıcıdan aynı kargoyla alınan ek ilanlar (paket sipariş) */
  bundleListingIds: integer("bundle_listing_ids").array().notNull().default(sql`'{}'::int[]`),
  bundleDiscount: integer("bundle_discount").notNull().default(0),
  /** Kuponla alıcı güvence bedelinden düşülen tutar */
  couponDiscount: integer("coupon_discount").notNull().default(0),
  shippedAt: ts("shipped_at"),
  completedAt: ts("completed_at"),
  /** Otomatik kapanış / iptal açıklaması */
  closeNote: text("close_note"),
  disputeReason: text("dispute_reason"),
  disputeDetails: text("dispute_details"),
  disputePhotos: text("dispute_photos").array().notNull().default(sql`'{}'::text[]`),
  disputeOpenedAt: ts("dispute_opened_at"),
  sellerResponse: text("seller_response"),
  /** "buyer_refund" | "seller_release" */
  resolution: text("resolution"),
  resolvedAt: ts("resolved_at"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index("market_orders_buyer_idx").on(t.buyerId, t.createdAt),
  index("market_orders_status_idx").on(t.status, t.updatedAt),
  index("market_orders_seller_idx").on(t.sellerId, t.createdAt),
]);

/** Tamamlanan sipariş sonrası satıcı değerlendirmesi. */
export const marketReviews = pgTable("market_reviews", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id").notNull().unique().references(() => marketOrders.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  sellerId: uuid("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  createdAt: createdAt(),
}, (t) => [index("market_reviews_seller_idx").on(t.sellerId)]);

/* ---------- Pazar Yeri Gelir Modeli: Cüzdan, Öne Çıkarma, Pro Dükkan, Kupon ---------- */
/** Kullanıcı başına Mangastik bakiyesi (kuruş). Bakiye yalnızca onaylı yüklemeler, kuponlar ve iadelerle artar. */
export const marketWallets = pgTable("market_wallets", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  balance: integer("balance").notNull().default(0),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [check("market_wallets_balance_nonneg", sql`${t.balance} >= 0`)]);

/** Bakiye hareket defteri (pozitif: giriş, negatif: harcama). */
export const marketWalletTx = pgTable("market_wallet_tx", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  /** "topup" | "bonus" | "promotion" | "subscription" | "coupon" | "refund" | "admin" */
  kind: text("kind").notNull(),
  note: text("note"),
  refId: integer("ref_id"),
  createdAt: createdAt(),
}, (t) => [index("market_wallet_tx_user_idx").on(t.userId, t.createdAt), index("market_wallet_tx_kind_idx").on(t.kind, t.createdAt)]);

/** Havale/EFT (ileride kart) ile bakiye yükleme talepleri; yönetici onayıyla bakiyeye geçer. */
export const marketTopups = pgTable("market_topups", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  bonus: integer("bonus").notNull().default(0),
  /** "havale" | "kart" */
  method: text("method").notNull().default("havale"),
  reference: text("reference").notNull().unique(),
  /** "pending" | "approved" | "rejected" | "cancelled" */
  status: text("status").notNull().default("pending"),
  adminNote: text("admin_note"),
  decidedAt: ts("decided_at"),
  createdAt: createdAt(),
}, (t) => [index("market_topups_status_idx").on(t.status, t.createdAt), index("market_topups_user_idx").on(t.userId, t.createdAt)]);

/** Satın alınmış öne çıkarma (doping) paketleri. Ana sayfada yalnızca "vitrin" paketli ilanlar görünür. */
export const marketPromotions = pgTable("market_promotions", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => marketListings.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  /** "vitrin" | "ust_sira" | "vurgu" | "seri" | "yenile" */
  kind: text("kind").notNull(),
  startsAt: ts("starts_at").notNull().defaultNow(),
  endsAt: ts("ends_at").notNull(),
  pricePaid: integer("price_paid").notNull().default(0),
  createdAt: createdAt(),
}, (t) => [
  index("market_promotions_kind_end_idx").on(t.kind, t.endsAt),
  index("market_promotions_listing_idx").on(t.listingId, t.endsAt),
]);

/** Satıcı ayarları: Pro Dükkan aboneliği, dükkan profili, tatil modu ve paket indirimi. */
export const marketSellers = pgTable("market_sellers", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  shopName: text("shop_name"),
  shopBio: text("shop_bio"),
  /** Pro Dükkan bitiş zamanı (null: Pro değil) */
  proUntil: ts("pro_until"),
  proAutoRenew: boolean("pro_auto_renew").notNull().default(true),
  /** "aylik" | "yillik" */
  proPlan: text("pro_plan"),
  /** Pro'nun aylık ücretsiz yenileme hakkı */
  freeBumps: integer("free_bumps").notNull().default(0),
  freeBumpsResetAt: ts("free_bumps_reset_at"),
  vacationUntil: ts("vacation_until"),
  vacationNote: text("vacation_note"),
  /** Aynı siparişte en az bundleMin ilan alana %bundlePct indirim (0: kapalı) */
  bundleMin: integer("bundle_min").notNull().default(0),
  bundlePct: integer("bundle_pct").notNull().default(0),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
});

/** Kampanya kuponları: "bakiye" (cüzdana TL ekler) veya "guvence" (alıcı güvence bedelinde % indirim). */
export const marketCoupons = pgTable("market_coupons", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  kind: text("kind").notNull(),
  value: integer("value").notNull(),
  maxUses: integer("max_uses").notNull().default(100),
  usedCount: integer("used_count").notNull().default(0),
  /** Yalnızca ilk siparişinde kullanılabilir */
  firstOrderOnly: boolean("first_order_only").notNull().default(false),
  expiresAt: ts("expires_at"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

export const marketCouponUses = pgTable("market_coupon_uses", {
  couponId: integer("coupon_id").notNull().references(() => marketCoupons.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  orderId: integer("order_id").references(() => marketOrders.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.couponId, t.userId] })]);

/* ---------- Pazar Yeri Etkileşim ve Güven ---------- */
/** İlan bazlı alıcı–satıcı mesajlaşması (iletişim bilgileri otomatik maskelenir). */
export const marketThreads = pgTable("market_threads", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => marketListings.id, { onDelete: "cascade" }),
  buyerId: uuid("buyer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  sellerId: uuid("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  buyerUnread: integer("buyer_unread").notNull().default(0),
  sellerUnread: integer("seller_unread").notNull().default(0),
  lastMessageAt: ts("last_message_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("market_threads_listing_buyer_uq").on(t.listingId, t.buyerId),
  index("market_threads_buyer_idx").on(t.buyerId, t.lastMessageAt),
  index("market_threads_seller_idx").on(t.sellerId, t.lastMessageAt),
]);

export const marketMessages = pgTable("market_messages", {
  id: serial("id").primaryKey(),
  threadId: integer("thread_id").notNull().references(() => marketThreads.id, { onDelete: "cascade" }),
  /** null: sistem mesajı */
  senderId: uuid("sender_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  masked: boolean("masked").notNull().default(false),
  createdAt: createdAt(),
}, (t) => [index("market_messages_thread_idx").on(t.threadId, t.createdAt)]);

export const marketFavorites = pgTable("market_favorites", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  listingId: integer("listing_id").notNull().references(() => marketListings.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.listingId] }), index("market_favorites_listing_idx").on(t.listingId)]);

/** "Arıyorum" alarmı: eşleşen yeni ilan açılınca haber verilir. */
export const marketSavedSearches = pgTable("market_saved_searches", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  q: text("q"),
  seriesId: integer("series_id").references(() => series.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").references(() => volumes.id, { onDelete: "cascade" }),
  maxPrice: integer("max_price"),
  city: text("city"),
  active: boolean("active").notNull().default(true),
  lastNotifiedAt: ts("last_notified_at"),
  createdAt: createdAt(),
}, (t) => [index("market_saved_searches_series_idx").on(t.seriesId), index("market_saved_searches_user_idx").on(t.userId)]);

export const marketSellerFollows = pgTable("market_seller_follows", {
  followerId: uuid("follower_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  sellerId: uuid("seller_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.followerId, t.sellerId] }), index("market_seller_follows_seller_idx").on(t.sellerId)]);

/** İlan şikayetleri; 3 farklı şikayette ilan otomatik incelemeye alınır. */
export const marketReports = pgTable("market_reports", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => marketListings.id, { onDelete: "cascade" }),
  reporterId: uuid("reporter_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  details: text("details"),
  /** "open" | "closed" */
  status: text("status").notNull().default("open"),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("market_reports_listing_reporter_uq").on(t.listingId, t.reporterId), index("market_reports_status_idx").on(t.status, t.createdAt)]);

/** Site içi bildirimler (e-posta yapılandırılmamış olsa da panelde görünür). */
export const marketNotifications = pgTable("market_notifications", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  href: text("href"),
  readAt: ts("read_at"),
  createdAt: createdAt(),
}, (t) => [index("market_notifications_user_idx").on(t.userId, t.createdAt)]);

/* ---------- Kişisel Kitaplık Not Defteri ---------- */
/** Kullanıcının özel kitaplığındaki her seri için serbest tuval notları ve çıkartmaları. */
export const bookNotes = pgTable("book_notes", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  seriesId: integer("series_id").notNull().references(() => series.id, { onDelete: "cascade" }),
  paperTone: text("paper_tone").notNull().default("cream"),
  rating: integer("rating"),
  /** Serbest konumlu metin/çıkartma/görsel öğeleri */
  items: jsonb("items").notNull().default(sql`'[]'::jsonb`),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("book_notes_user_series_uq").on(t.userId, t.seriesId)]);

/* ---------- Otomatik Manga Haberleri ---------- */
export const newsItems = pgTable("news_items", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  summary: text("summary"),
  /** Haberin en can alıcı öne çıkan bölümü */
  highlight: text("highlight"),
  url: text("url").notNull().unique(),
  source: text("source").notNull(),
  language: text("language").notNull().default("tr"),
  imageUrl: text("image_url"),
  seriesId: integer("series_id").references(() => series.id, { onDelete: "set null" }),
  /** Haber konusu: "fuar" = anime/manga fuarı, festival, cosplay ve hayran buluşması; null = genel haber */
  topic: text("topic"),
  publishedAt: ts("published_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index("news_published_idx").on(t.publishedAt),
  index("news_series_idx").on(t.seriesId),
  index("news_topic_idx").on(t.topic, t.publishedAt),
]);

/* ---------- Fuar Takvimi (kitap, anime, çizgi roman fuarları) ---------- */
export const fairs = pgTable("fairs", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  /** kitap | anime | cizgi-roman */
  kind: text("kind").notNull().default("kitap"),
  city: text("city").notNull(),
  venue: text("venue").notNull(),
  address: text("address"),
  /** Tarih henüz açıklanmadıysa null */
  startDate: date("start_date"),
  endDate: date("end_date"),
  /** Tarih / ziyaret notu (ör. "2027 tarihi henüz açıklanmadı") */
  note: text("note"),
  organizer: text("organizer"),
  website: text("website"),
  /** Bilginin alındığı kaynak adı ve adresi */
  sourceName: text("source_name"),
  sourceUrl: text("source_url"),
  /** true: organizatör / resmî kaynakla doğrulandı, false: fuar takvimlerinden derlendi */
  verified: boolean("verified").notNull().default(false),
  active: boolean("active").notNull().default(true),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [index("fairs_start_idx").on(t.startDate), index("fairs_city_idx").on(t.city)]);

/** Haber yönlendirme tıklama takibi (kişisel veri tutulmaz). */
export const newsClickEvents = pgTable("news_click_events", {
  id: serial("id").primaryKey(),
  newsId: integer("news_id").notNull().references(() => newsItems.id, { onDelete: "cascade" }),
  clickedAt: ts("clicked_at").notNull().defaultNow(),
}, (t) => [index("news_click_events_news_idx").on(t.newsId, t.clickedAt)]);

/** Başkalarının kitaplıklarını takip etme ilişkisi. */
export const shelfFollows = pgTable("shelf_follows", {
  followerId: uuid("follower_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  followedUserId: uuid("followed_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.followerId, t.followedUserId] }),
  index("shelf_follows_followed_idx").on(t.followedUserId),
]);

/** Herkese açık raf beğenileri. */
export const shelfLikes = pgTable("shelf_likes", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  shelfUserId: uuid("shelf_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [
  primaryKey({ columns: [t.userId, t.shelfUserId] }),
  index("shelf_likes_shelf_idx").on(t.shelfUserId),
]);

/* ---------- Pazaryeri Satış Ortaklığı (Amazon TR, Trendyol, Hepsiburada) ---------- */
/**
 * Fiyat kazımadan, program kurallarına tam uyumlu pazaryeri satış ortaklığı ayarları.
 * - Amazon.com.tr: directLink = true (link maskelenmez, ?tag=... doğrudan eklenir)
 * - Trendyol / Hepsiburada: {url} deeplink, ?param=deger veya ty.gl / app.hb.biz sabit linki desteklenir
 */
export const affiliatePartners = pgTable("affiliate_partners", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  homepage: text("homepage").notNull(),
  searchTemplate: text("search_template").notNull(),
  tagParam: text("tag_param"),
  trackingTag: text("tracking_tag"),
  affiliateTemplate: text("affiliate_template"),
  badge: text("badge"),
  directLink: boolean("direct_link").notNull().default(false),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
});

/** Pazaryeri ortaklık yönlendirme tıklamaları (IP veya kişisel veri tutulmaz). */
export const partnerClickEvents = pgTable("partner_click_events", {
  id: serial("id").primaryKey(),
  partnerId: integer("partner_id").notNull().references(() => affiliatePartners.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").references(() => volumes.id, { onDelete: "set null" }),
  seriesId: integer("series_id").references(() => series.id, { onDelete: "set null" }),
  source: text("source").notNull().default("volume"),
  clickedAt: ts("clicked_at").notNull().defaultNow(),
}, (t) => [index("partner_click_events_partner_idx").on(t.partnerId, t.clickedAt)]);

/* ---------- Rahatsız Etmeyen Reklam Ayarları (Google AdSense) ---------- */
export const adSettings = pgTable("ad_settings", {
  id: integer("id").primaryKey().default(1),
  enabled: boolean("enabled").notNull().default(false),
  adsenseClient: text("adsense_client"),
  slotHome: text("slot_home"),
  slotNews: text("slot_news"),
  slotCatalog: text("slot_catalog"),
  adsTxtExtra: text("ads_txt_extra"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/* ---------- Mevsim ve özel gün temaları (bkz. lib/season.ts) ---------- */
export const seasonSettings = pgTable("season_settings", {
  id: integer("id").primaryKey().default(1),
  /** "auto" | "off" | tema anahtarı */
  mode: text("mode").notNull().default("auto"),
  until: date("until"),
  effects: boolean("effects").notNull().default(true),
  /** Otomatik takvimde atlanan temalar, virgülle ayrılmış */
  disabled: text("disabled").notNull().default(""),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/* ---------- İletişim formu (bir yıl sonra silinir) ---------- */
export const contactMessages = pgTable("contact_messages", {
  id: serial("id").primaryKey(),
  topic: text("topic").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  body: text("body").notNull(),
  handledAt: ts("handled_at"),
  createdAt: createdAt(),
});

/* ---------- Yapay Zeka Otomatik Eşleştirme ve Sayfa Açma ---------- */
export const aiSettings = pgTable("ai_settings", {
  id: integer("id").primaryKey().default(1),
  /** Taramalar ve arka plan zamanlayıcısı eşleşmeyen ürünleri otomatik işler */
  autoEnabled: boolean("auto_enabled").notNull().default(true),
  /** Katalogda olmayan gerçek mangalar için otomatik seri + cilt sayfası açar */
  autoCreatePages: boolean("auto_create_pages").notNull().default(true),
  /** Manga dışı ürünleri (roman, çizgi roman, kırtasiye, set vb.) otomatik gizler */
  autoRejectNonManga: boolean("auto_reject_non_manga").notNull().default(true),
  /** "auto" | "builtin" | "gemini" | "openai" */
  provider: text("provider").notNull().default("auto"),
  model: text("model"),
  /** İsteğe bağlı harici LLM API anahtarı (arayüzde maskelenir; yoksa yerleşik AI + AniList çalışır) */
  apiKey: text("api_key"),
  /** İsteğe bağlı OpenAI-uyumlu uç nokta (Groq, OpenRouter, Ollama vb.) */
  apiBaseUrl: text("api_base_url"),
  minConfidence: real("min_confidence").notNull().default(0.78),
  batchLimit: integer("batch_limit").notNull().default(50),
  lastRunAt: ts("last_run_at"),
  lastRunSummary: text("last_run_summary"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Bir kez uygulanan katalog düzeltmeleri; details geri izlemek için eski kayıtları tutar. */
export const catalogFixes = pgTable("catalog_fixes", {
  key: text("key").primaryKey(),
  details: jsonb("details").notNull().default(sql`'[]'::jsonb`),
  appliedAt: ts("applied_at").notNull().defaultNow(),
});

/** Yapay zekanın yaptığı her eşleştirme, yeni sayfa açma veya gizleme kararının geri alınabilir günlüğü. */
export const aiMatchLogs = pgTable("ai_match_logs", {
  id: serial("id").primaryKey(),
  listingId: integer("listing_id").notNull().references(() => listings.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").references(() => volumes.id, { onDelete: "set null" }),
  seriesId: integer("series_id").references(() => series.id, { onDelete: "set null" }),
  /** "matched" | "created_volume" | "created_series" | "rejected" | "skipped" */
  action: text("action").notNull(),
  /** "builtin" | "gemini" | "openai" | "manual" */
  engine: text("engine").notNull(),
  confidence: real("confidence").notNull().default(0),
  reason: text("reason").notNull(),
  createdNewSeries: boolean("created_new_series").notNull().default(false),
  createdNewVolume: boolean("created_new_volume").notNull().default(false),
  undoneAt: ts("undone_at"),
  createdAt: createdAt(),
}, (t) => [
  index("ai_match_logs_listing_idx").on(t.listingId),
  index("ai_match_logs_created_idx").on(t.createdAt),
]);

/* ---------- Yapay Zeka Destekli Öneri Asistanı Ayarları ---------- */
export const assistantSettings = pgTable("assistant_settings", {
  id: integer("id").primaryKey().default(1),
  enabled: boolean("enabled").notNull().default(true),
  /** "gemini" | "openai" | "groq" | "openrouter" | "custom" */
  provider: text("provider").notNull().default("gemini"),
  /** Boşsa sunucu ortam değişkeninden (GEMINI_API_KEY, OPENAI_API_KEY vb.) okunur. */
  apiKey: text("api_key"),
  /** Boşsa sağlayıcının güncel varsayılan modeli kullanılır. */
  model: text("model"),
  /** Yalnızca "custom" OpenAI uyumlu uç noktalar için. */
  baseUrl: text("base_url"),
  /** Gemini Google Search + canlı AniList keşfi açık mı? */
  webSearch: boolean("web_search").notNull().default(true),
  /** IP başına 24 saatlik istek kotası. */
  dailyLimitPerIp: integer("daily_limit_per_ip").notNull().default(30),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});




/* ---------- Topluluk: cilt incelemeleri, tartışmalar, bildirimler, şikâyetler ---------- */
/**
 * Cilt bazlı baskı değerlendirmesi. Puanlar 1–5 (her eksen isteğe bağlı), yorum isteğe bağlı.
 * spoilerUpTo: yorum bu serinin kaçıncı cildine kadar spoiler içeriyor (null = spoiler yok).
 */
export const volumeReviews = pgTable("volume_reviews", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").notNull().references(() => volumes.id, { onDelete: "cascade" }),
  rTranslation: integer("r_translation"),
  rPrint: integer("r_print"),
  rCover: integer("r_cover"),
  rValue: integer("r_value"),
  body: text("body"),
  spoilerUpTo: integer("spoiler_up_to"),
  hidden: boolean("hidden").notNull().default(false),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("volume_reviews_user_volume_uq").on(t.userId, t.volumeId),
  index("volume_reviews_volume_idx").on(t.volumeId, t.createdAt),
  index("volume_reviews_created_idx").on(t.createdAt),
]);

/** "Faydalı" oyları. */
export const reviewVotes = pgTable("review_votes", {
  reviewId: integer("review_id").notNull().references(() => volumeReviews.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.reviewId, t.userId] })]);

/**
 * Seri tartışma başlıkları.
 * kind: "discussion" (kullanıcı başlığı), "release" (çıkış günü, otomatik), "question" (cilt sahiplerine soru), "club" (Ayın Serisi), "room" (genel sohbet odası; seriye bağlı değildir)
 * userId null ise başlığı Mangastik açmıştır.
 */
export const threads = pgTable("threads", {
  id: serial("id").primaryKey(),
  seriesId: integer("series_id").references(() => series.id, { onDelete: "cascade" }),
  volumeId: integer("volume_id").references(() => volumes.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  kind: text("kind").notNull().default("discussion"),
  /** Genel odaların sabit anahtarı ve simgesi. */
  roomKey: text("room_key").unique("threads_room_key_uq"),
  icon: text("icon"),
  title: text("title").notNull(),
  body: text("body"),
  spoilerUpTo: integer("spoiler_up_to"),
  pinned: boolean("pinned").notNull().default(false),
  locked: boolean("locked").notNull().default(false),
  hidden: boolean("hidden").notNull().default(false),
  postCount: integer("post_count").notNull().default(0),
  lastPostAt: ts("last_post_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index("threads_series_idx").on(t.seriesId, t.lastPostAt),
  index("threads_last_idx").on(t.lastPostAt),
  index("threads_volume_idx").on(t.volumeId),
  uniqueIndex("threads_release_uq").on(t.volumeId).where(sql`kind = 'release'`),
]);

/** Yorumlar: bir başlığa, habere ya da bir cilt incelemesine yazılır (tam olarak biri dolu). */
export const posts = pgTable("posts", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: integer("thread_id").references(() => threads.id, { onDelete: "cascade" }),
  newsId: integer("news_id").references(() => newsItems.id, { onDelete: "cascade" }),
  reviewId: integer("review_id").references(() => volumeReviews.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  spoilerUpTo: integer("spoiler_up_to"),
  hidden: boolean("hidden").notNull().default(false),
  /** Alıntılanan mesaj */
  replyTo: integer("reply_to").references((): AnyPgColumn => posts.id, { onDelete: "set null" }),
  /** Görsel, GIF, çıkartma, manga kartı, anket. Bkz. lib/chat-shared Media. */
  media: jsonb("media"),
  editedAt: ts("edited_at"),
  /** Yazarı silince dolar (hidden da true olur). */
  deletedAt: ts("deleted_at"),
  /** Düzenleme, silme ve tepkide ilerler; canlı sohbet yalnızca değişenleri bununla çeker. */
  updatedAt: ts("updated_at").notNull().defaultNow(),
  createdAt: createdAt(),
}, (t) => [
  index("posts_thread_upd_idx").on(t.threadId, t.updatedAt),
  index("posts_news_upd_idx").on(t.newsId, t.updatedAt),
  index("posts_reply_idx").on(t.replyTo),
  index("posts_thread_idx").on(t.threadId, t.createdAt),
  index("posts_news_idx").on(t.newsId, t.createdAt),
  index("posts_review_idx").on(t.reviewId, t.createdAt),
  index("posts_user_idx").on(t.userId, t.createdAt),
  check("posts_one_target", sql`num_nonnulls(thread_id, news_id, review_id) = 1`),
]);

/** Mesaj tepkileri. Anket oyları da burada tutulur: emoji = "oy:0", "oy:1"… */
export const postReactions = pgTable("post_reactions", {
  postId: integer("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  emoji: text("emoji").notNull(),
  createdAt: createdAt(),
}, (t) => [primaryKey({ name: "post_reactions_pk", columns: [t.postId, t.userId, t.emoji] })]);

/** Kullanıcının bir sohbette en son gördüğü mesaj ve sessize alma tercihi. */
export const threadReads = pgTable("thread_reads", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  threadId: integer("thread_id").notNull().references(() => threads.id, { onDelete: "cascade" }),
  lastPostId: integer("last_post_id").notNull().default(0),
  muted: boolean("muted").notNull().default(false),
  updatedAt: ts("updated_at").notNull().defaultNow(),
}, (t) => [primaryKey({ name: "thread_reads_pk", columns: [t.userId, t.threadId] }), index("thread_reads_thread_idx").on(t.threadId)]);

/** Sohbete yüklenen görseller. postId boşsa henüz gönderilmemiştir; bir gün sonra silinir. */
export const chatUploads = pgTable("chat_uploads", {
  name: text("name").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  postId: integer("post_id").references(() => posts.id, { onDelete: "set null" }),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  createdAt: createdAt(),
}, (t) => [index("chat_uploads_post_idx").on(t.postId)]);

/** Sitenin geneli için bildirimler (pazar bildirimlerinden ayrı). */
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  kind: text("kind").notNull(),
  text: text("text").notNull(),
  href: text("href"),
  readAt: ts("read_at"),
  createdAt: createdAt(),
}, (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)]);

/** Topluluk içeriği şikâyetleri. targetKind: "review" | "post" | "thread" */
export const contentReports = pgTable("content_reports", {
  id: serial("id").primaryKey(),
  reporterId: uuid("reporter_id").references(() => users.id, { onDelete: "set null" }),
  targetKind: text("target_kind").notNull(),
  targetId: integer("target_id").notNull(),
  reason: text("reason").notNull(),
  details: text("details"),
  /** "open" | "removed" | "dismissed" */
  status: text("status").notNull().default("open"),
  handledBy: uuid("handled_by").references(() => users.id, { onDelete: "set null" }),
  handledAt: ts("handled_at"),
  createdAt: createdAt(),
}, (t) => [
  uniqueIndex("content_reports_uq").on(t.reporterId, t.targetKind, t.targetId),
  index("content_reports_status_idx").on(t.status, t.createdAt),
]);

/* ---------- Topluluk Sohbet Aktifliği (İnsansı Üyeler) ---------- */
export const communityBotSettings = pgTable("community_bot_settings", {
  id: integer("id").primaryKey().default(1),
  enabled: boolean("enabled").notNull().default(true),
  dailyMessageCap: integer("daily_message_cap").notNull().default(40),
  dailyThreadCap: integer("daily_thread_cap").notNull().default(2),
  bootstrappedAt: ts("bootstrapped_at"),
  lastRunAt: ts("last_run_at"),
  lastSummary: text("last_summary"),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const communityBotPersonas = pgTable("community_bot_personas", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  personaKey: text("persona_key").notNull().unique(),
  lastSpokeAt: ts("last_spoke_at"),
  createdAt: createdAt(),
});

export const communityBotQueue = pgTable("community_bot_queue", {
  id: serial("id").primaryKey(),
  personaUserId: uuid("persona_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  /** "t" (thread/oda) | "n" (haber) */
  targetKind: text("target_kind").notNull(),
  targetId: integer("target_id").notNull(),
  body: text("body").notNull().default(""),
  replyToPostId: integer("reply_to_post_id").references(() => posts.id, { onDelete: "set null" }),
  media: jsonb("media"),
  reactionPostId: integer("reaction_post_id").references(() => posts.id, { onDelete: "cascade" }),
  reactionEmoji: text("reaction_emoji"),
  runAfter: ts("run_after").notNull(),
  sentAt: ts("sent_at"),
  createdAt: createdAt(),
}, (t) => [index("community_bot_queue_due_idx").on(t.runAfter).where(sql`${t.sentAt} IS NULL`)]);

/* ---------- Ziyaret Takibi ---------- */
/** Anonim sayfa görüntülemeleri. IP veya çerez tutulmaz; `visitor` her gün değişen tek yönlü özettir. */
export const pageViews = pgTable("page_views", {
  id: serial("id").primaryKey(),
  path: text("path").notNull(),
  referrer: text("referrer"),
  visitor: text("visitor").notNull(),
  device: text("device").notNull().default("desktop"),
  createdAt: createdAt(),
}, (t) => [index("page_views_created_idx").on(t.createdAt)]);
