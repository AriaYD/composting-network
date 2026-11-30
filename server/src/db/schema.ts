import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>()
const bool = (name: string) => integer(name, { mode: 'boolean' })

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    semiIssuer: text('semi_issuer'),
    semiSub: text('semi_sub'),
    handle: text('handle'),
    nickname: text('nickname').notNull(),
    phone: text('phone'),
    role: text('role').$type<'member' | 'host' | 'expert' | 'admin'>().notNull().default('member'),
    title: text('title').notNull().default(''),
    visibility: text('visibility').$type<'public' | 'station' | 'anonymous'>().notNull().default('public'),
    stationId: text('station_id'),
    nfcBound: bool('nfc_bound').notNull().default(false),
    riceUserId: text('rice_user_id'),
    riceHandle: text('rice_handle'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('users_semi_idx').on(t.semiIssuer, t.semiSub)],
)

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  expiresAt: integer('expires_at').notNull(),
  createdAt: integer('created_at').notNull(),
  riceToken: text('rice_token'),
  riceTokenExpiresAt: integer('rice_token_expires_at'),
})

export const oauthStates = sqliteTable('oauth_states', {
  state: text('state').primaryKey(),
  provider: text('provider').$type<'semi' | 'rice' | 'rice_bind'>().notNull(),
  verifier: text('verifier').notNull(),
  next: text('next').notNull(),
  userId: text('user_id'),
  expiresAt: integer('expires_at').notNull(),
  used: bool('used').notNull().default(false),
})

/** 「当季种植」的一块田：在 4×4 的田垄里占一个矩形，row / col 从 0 开始 */
export type Plot = { row: number; col: number; rowSpan: number; colSpan: number; crop: string }

export const stations = sqliteTable('stations', {
  id: text('id').primaryKey(),
  type: text('type').$type<'station' | 'partner'>().notNull(),
  name: text('name').notNull(),
  area: text('area').notNull().default(''),
  status: text('status').$type<'running' | 'preparing' | 'paused'>().notNull().default('preparing'),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  hostId: text('host_id'),
  category: text('category').notNull().default(''),
  consignSlots: integer('consign_slots').notNull().default(0),
  benefits: json<string[]>('benefits').notNull().default(sql`'[]'`),
  linkedStationId: text('linked_station_id'),
  // 为空表示还没编辑过，按 16 个空格子展示
  plots: json<Plot[]>('plots'),
  createdAt: integer('created_at').notNull(),
})

export type ProfileSnapshot = {
  name: string
  area: string
  oneLine: string
  intro: string
  tags: string[]
  address: string
  contact: string
  guide: string[]
  warning: string
  openHours: string
  extraReject: string
  images: { id: string; url: string; caption: string; isCover: boolean }[]
}

export const stationProfiles = sqliteTable('station_profiles', {
  stationId: text('station_id').primaryKey(),
  status: text('status').$type<'draft' | 'pending' | 'published'>().notNull().default('draft'),
  name: text('name').notNull().default(''),
  area: text('area').notNull().default(''),
  oneLine: text('one_line').notNull().default(''),
  intro: text('intro').notNull().default(''),
  tags: json<string[]>('tags').notNull().default(sql`'[]'`),
  address: text('address').notNull().default(''),
  showAddress: bool('show_address').notNull().default(true),
  contact: text('contact').notNull().default(''),
  showContact: bool('show_contact').notNull().default(false),
  guide: json<string[]>('guide').notNull().default(sql`'[]'`),
  warning: text('warning').notNull().default(''),
  openHours: text('open_hours').notNull().default(''),
  extraReject: text('extra_reject').notNull().default(''),
  reviewComment: text('review_comment').notNull().default(''),
  published: json<ProfileSnapshot>('published'),
  updatedBy: text('updated_by'),
  updatedAt: integer('updated_at'),
  submittedAt: integer('submitted_at'),
  reviewedAt: integer('reviewed_at'),
})

export const stationImages = sqliteTable(
  'station_images',
  {
    id: text('id').primaryKey(),
    stationId: text('station_id').notNull(),
    url: text('url').notNull().default(''),
    caption: text('caption').notNull().default(''),
    isCover: bool('is_cover').notNull().default(false),
    sort: integer('sort').notNull().default(0),
  },
  (t) => [index('station_images_station_idx').on(t.stationId)],
)

export const rounds = sqliteTable(
  'rounds',
  {
    id: text('id').primaryKey(),
    stationId: text('station_id').notNull(),
    no: integer('no').notNull().default(1),
    title: text('title').notNull(),
    status: text('status').$type<'filling' | 'fermenting' | 'harvesting' | 'done'>().notNull().default('filling'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('rounds_station_idx').on(t.stationId)],
)

export const roundEvents = sqliteTable(
  'round_events',
  {
    id: text('id').primaryKey(),
    roundId: text('round_id').notNull(),
    type: text('type').notNull(),
    date: text('date').notNull(),
    text: text('text').notNull().default(''),
    photoUrl: text('photo_url').notNull().default(''),
    pass: bool('pass'),
  },
  (t) => [index('round_events_round_idx').on(t.roundId, t.date)],
)

export const testRequests = sqliteTable('test_requests', {
  id: text('id').primaryKey(),
  roundId: text('round_id').notNull(),
  stationId: text('station_id').notNull(),
  requestedBy: text('requested_by').notNull(),
  status: text('status').$type<'pending' | 'done'>().notNull().default('pending'),
  temperature: text('temperature').notNull().default(''),
  moisture: text('moisture').notNull().default(''),
  maturity: text('maturity').notNull().default(''),
  pass: bool('pass'),
  testedBy: text('tested_by'),
  createdAt: integer('created_at').notNull(),
  doneAt: integer('done_at'),
})

export const records = sqliteTable(
  'records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    stationId: text('station_id').notNull(),
    partnerId: text('partner_id'),
    kind: text('kind').notNull().default('delivery'),
    containerKey: text('container_key').$type<'small' | 'bucket' | 'basket'>().notNull(),
    count: integer('count').notNull().default(1),
    stdBuckets: real('std_buckets').notNull(),
    photos: json<string[]>('photos').notNull().default(sql`'[]'`),
    date: text('date').notNull(),
    confirmedBy: text('confirmed_by'),
    confirmedAt: integer('confirmed_at'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    // 同人同站同日只计一次（商户名下的投递单列，不受此限制）
    uniqueIndex('records_once_per_day_idx').on(t.userId, t.stationId, t.date).where(sql`partner_id IS NULL`),
    index('records_station_idx').on(t.stationId, t.date),
  ],
)

export const fertilityLedger = sqliteTable(
  'fertility_ledger',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    amount: integer('amount').notNull(),
    source: text('source').$type<'delivery' | 'task' | 'exchange' | 'redeem' | 'honor'>().notNull(),
    refId: text('ref_id').notNull(),
    stationId: text('station_id'),
    text: text('text').notNull(),
    date: text('date').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('ledger_source_ref_idx').on(t.source, t.refId),
    index('ledger_user_idx').on(t.userId, t.createdAt),
  ],
)

export const feedActivities = sqliteTable('feed_activities', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  place: text('place').notNull().default(''),
  date: text('date').notNull(),
  timeText: text('time_text').notNull().default(''),
  description: text('description').notNull().default(''),
  createdBy: text('created_by'),
  createdAt: integer('created_at').notNull(),
})

export const activitySignups = sqliteTable(
  'activity_signups',
  {
    activityId: text('activity_id').notNull(),
    userId: text('user_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.activityId, t.userId] })],
)

export type NewsBlock = { type: 'p'; text: string } | { type: 'img'; url: string; caption: string }

export const newsPosts = sqliteTable('news_posts', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  summary: text('summary').notNull().default(''),
  tag: text('tag').notNull().default(''),
  coverUrl: text('cover_url').notNull().default(''),
  coverCaption: text('cover_caption').notNull().default(''),
  coverTone: integer('cover_tone').notNull().default(0),
  body: json<NewsBlock[]>('body').notNull().default(sql`'[]'`),
  authorId: text('author_id'),
  views: integer('views').notNull().default(0),
  likesBase: integer('likes_base').notNull().default(0),
  createdAt: integer('created_at').notNull(),
})

export const newsLikes = sqliteTable(
  'news_likes',
  {
    postId: text('post_id').notNull(),
    userId: text('user_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
)

export const communityEvents = sqliteTable('community_events', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  city: text('city').notNull(),
  district: text('district').notNull().default(''),
  lat: real('lat'),
  lng: real('lng'),
  date: text('date').notNull(),
  timeText: text('time_text').notNull().default(''),
  description: text('description').notNull().default(''),
  organizerId: text('organizer_id').notNull(),
  organizerType: text('organizer_type').$type<'person' | 'partner'>().notNull().default('person'),
  partnerId: text('partner_id'),
  status: text('status').$type<'pending' | 'approved' | 'rejected'>().notNull().default('pending'),
  createdAt: integer('created_at').notNull(),
})

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  type: text('type').notNull().default('其他'),
  place: text('place').notNull().default(''),
  stationId: text('station_id'),
  timeText: text('time_text').notNull().default(''),
  need: integer('need').notNull().default(1),
  reward: text('reward').$type<'f1' | 'f3' | 'perk' | 'free'>().notNull().default('free'),
  rewardText: text('reward_text').notNull().default(''),
  rewardFertility: integer('reward_fertility').notNull().default(0),
  description: text('description').notNull().default(''),
  publisherId: text('publisher_id').notNull(),
  publisherType: text('publisher_type').$type<'person' | 'partner'>().notNull().default('person'),
  partnerId: text('partner_id'),
  contactAfterClaim: bool('contact_after_claim').notNull().default(true),
  status: text('status').$type<'pending' | 'approved' | 'rejected' | 'closed'>().notNull().default('pending'),
  reviewComment: text('review_comment').notNull().default(''),
  createdAt: integer('created_at').notNull(),
})

export const taskClaims = sqliteTable(
  'task_claims',
  {
    id: text('id').primaryKey(),
    taskId: text('task_id').notNull(),
    userId: text('user_id').notNull(),
    status: text('status').$type<'claimed' | 'confirmed'>().notNull().default('claimed'),
    confirmedBy: text('confirmed_by'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('task_claims_once_idx').on(t.taskId, t.userId)],
)

export const questions = sqliteTable('questions', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  askerId: text('asker_id').notNull(),
  createdAt: integer('created_at').notNull(),
})

export const answers = sqliteTable(
  'answers',
  {
    id: text('id').primaryKey(),
    questionId: text('question_id').notNull(),
    userId: text('user_id').notNull(),
    roleLabel: text('role_label').$type<'host' | 'expert' | 'member'>().notNull().default('member'),
    text: text('text').notNull(),
    endorsed: bool('endorsed').notNull().default(false),
    endorsedBy: text('endorsed_by'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('answers_question_idx').on(t.questionId)],
)

export const knowledgeCards = sqliteTable('knowledge_cards', {
  id: text('id').primaryKey(),
  category: text('category').$type<'hot' | 'worm' | 'bsf' | 'enzyme'>().notNull(),
  title: text('title').notNull(),
  meta: text('meta').notNull().default(''),
  signedBy: text('signed_by'),
  sort: integer('sort').notNull().default(0),
})

export const comments = sqliteTable('comments', {
  id: text('id').primaryKey(),
  stationId: text('station_id').notNull(),
  userId: text('user_id').notNull(),
  text: text('text').notNull(),
  status: text('status').$type<'pending' | 'approved' | 'rejected'>().notNull().default('pending'),
  createdAt: integer('created_at').notNull(),
})

export const joinApplications = sqliteTable('join_applications', {
  id: text('id').primaryKey(),
  userId: text('user_id'),
  identity: text('identity').$type<'station' | 'partner' | 'member'>().notNull(),
  nickname: text('nickname').notNull(),
  area: text('area').notNull(),
  phone: text('phone').notNull().default(''),
  note: text('note').notNull().default(''),
  status: text('status').$type<'pending' | 'handled'>().notNull().default('pending'),
  handledBy: text('handled_by'),
  createdAt: integer('created_at').notNull(),
})

export const riceExchangeOrders = sqliteTable(
  'rice_exchange_orders',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    riceAmount: integer('rice_amount').notNull(),
    rate: integer('rate').notNull(),
    fertility: integer('fertility').notNull(),
    status: text('status').$type<'pending' | 'succeeded' | 'expired' | 'canceled'>().notNull().default('pending'),
    riceIntentId: text('rice_intent_id'),
    transactionId: text('transaction_id'),
    expiresAt: integer('expires_at'),
    createdAt: integer('created_at').notNull(),
    settledAt: integer('settled_at'),
  },
  (t) => [index('rice_orders_user_idx').on(t.userId, t.createdAt), index('rice_orders_intent_idx').on(t.riceIntentId)],
)

/** 肥力兑换稻米：通过稻米的应用钱包（Faucet）发放，每个稻米账号终身只能领一次固定数量 */
export const riceRedemptions = sqliteTable(
  'rice_redemptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    riceUserId: text('rice_user_id').notNull(),
    riceAmount: integer('rice_amount').notNull(),
    rate: integer('rate').notNull(),
    fertility: integer('fertility').notNull(),
    status: text('status').$type<'pending' | 'succeeded'>().notNull().default('pending'),
    transactionId: text('transaction_id'),
    createdAt: integer('created_at').notNull(),
    settledAt: integer('settled_at'),
  },
  (t) => [uniqueIndex('rice_redeem_user_idx').on(t.userId), uniqueIndex('rice_redeem_rice_user_idx').on(t.riceUserId)],
)

export const ricePublications = sqliteTable(
  'rice_publications',
  {
    id: text('id').primaryKey(),
    targetType: text('target_type').$type<'activity' | 'task' | 'news'>().notNull(),
    targetId: text('target_id').notNull(),
    text: text('text').notNull().default(''),
    status: text('status').$type<'pending' | 'published'>().notNull().default('pending'),
    idempotencyKey: text('idempotency_key').notNull(),
    riceUserId: text('rice_user_id').notNull().default(''),
    postUrl: text('post_url').notNull().default(''),
    uri: text('uri').notNull().default(''),
    cid: text('cid').notNull().default(''),
    publishedBy: text('published_by').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('rice_pub_target_idx').on(t.targetType, t.targetId)],
)

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})
