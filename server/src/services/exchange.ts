import { and, eq, isNotNull } from 'drizzle-orm'
import type { Deps } from '../context.js'
import { riceExchangeOrders } from '../db/schema.js'
import { RiceError, getPaymentIntent } from '../integrations/rice.js'
import { bjDate } from '../lib/util.js'
import { addLedger } from './fertility.js'

type Order = typeof riceExchangeOrders.$inferSelect

/**
 * 向稻米查询订单并在付款成功时入账。
 * 回跳、手动刷新、后台轮询都走这里；订单状态用条件更新、流水有唯一约束，同时到达也只入账一次。
 */
export async function settleOrder(deps: Deps, order: Order): Promise<Order['status']> {
  if (order.status !== 'pending' || !order.riceIntentId) return order.status
  const intent = await getPaymentIntent(deps, order.riceIntentId)

  // 订单号、外部订单号、积分资产、金额任何一项对不上都不入账
  const matches =
    intent.id === order.riceIntentId &&
    intent.external_order_id === order.id &&
    intent.point_id === deps.env.rice.pointId &&
    intent.amount === String(order.riceAmount)
  if (!matches) {
    console.warn('[exchange] 稻米订单与本地订单不一致', order.id)
    return 'pending'
  }

  const now = deps.now()
  if (intent.status === 'succeeded' && typeof intent.transaction_id === 'string' && intent.transaction_id) {
    deps.db.transaction((tx) => {
      const res = tx
        .update(riceExchangeOrders)
        .set({ status: 'succeeded', transactionId: intent.transaction_id, settledAt: now })
        .where(and(eq(riceExchangeOrders.id, order.id), eq(riceExchangeOrders.status, 'pending')))
        .run()
      if (res.changes !== 1) return
      addLedger(tx, {
        userId: order.userId,
        amount: order.fertility,
        source: 'exchange',
        refId: order.id,
        text: `稻米兑换 ${order.riceAmount} 稻米`,
        date: bjDate(now),
        createdAt: now,
      })
    })
    return 'succeeded'
  }
  if (intent.status === 'expired' || intent.status === 'canceled') {
    deps.db
      .update(riceExchangeOrders)
      .set({ status: intent.status })
      .where(and(eq(riceExchangeOrders.id, order.id), eq(riceExchangeOrders.status, 'pending')))
      .run()
    return intent.status
  }
  return 'pending'
}

/**
 * 稻米没有支付回调，用户也可能付完不点「返回应用」。
 * 后台对待支付订单按退避间隔查询，直到成功、取消或过期。
 */
export function startExchangePoller(deps: Deps) {
  const next = new Map<string, { at: number; delay: number }>()
  const tick = async () => {
    const now = deps.now()
    const pending = deps.db
      .select()
      .from(riceExchangeOrders)
      .where(and(eq(riceExchangeOrders.status, 'pending'), isNotNull(riceExchangeOrders.riceIntentId)))
      .all()
    for (const order of pending) {
      const plan = next.get(order.id) ?? { at: order.createdAt + 20_000, delay: 20_000 }
      if (now < plan.at) continue
      try {
        const status = await settleOrder(deps, order)
        // 稻米订单 30 分钟过期；过期后再宽限几分钟仍未成功就关闭本地订单
        if (status === 'pending' && order.expiresAt && now > order.expiresAt + 5 * 60_000) {
          deps.db
            .update(riceExchangeOrders)
            .set({ status: 'expired' })
            .where(and(eq(riceExchangeOrders.id, order.id), eq(riceExchangeOrders.status, 'pending')))
            .run()
        }
        if (status !== 'pending') {
          next.delete(order.id)
          continue
        }
      } catch (e) {
        if (!(e instanceof RiceError)) console.error('[exchange] 轮询出错', e)
      }
      const delay = Math.min(plan.delay * 2, 5 * 60_000)
      next.set(order.id, { at: now + delay, delay })
    }
    for (const id of next.keys()) if (!pending.some((o) => o.id === id)) next.delete(id)
  }
  const timer = setInterval(() => void tick().catch((e) => console.error('[exchange]', e)), 15_000)
  timer.unref()
  return () => clearInterval(timer)
}
