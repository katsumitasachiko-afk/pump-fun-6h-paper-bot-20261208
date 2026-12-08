import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

// Arus Pulih, variant B: RESEARCH.md sections 1.3-1.5 and 5.2-5.8.
// All strategy thresholds are fixed here. Slots and BigInt amounts come only from the wire.
export const PARAMETERS = Object.freeze({
  PROTOCOL: 'agent-fun/replay/v2',
  SOL_QUOTE_MINT: '11111111111111111111111111111111',
  BPS: 10_000n,
  FLOW_SLOTS: 40,
  HISTORY_SLOTS: 120,
  PREVIOUS_FLOW_SLOTS: 80,
  AGE_MIN_SLOTS: 120,
  AGE_MAX_SLOTS: 2400,
  FRESH_SLOTS: 8,
  RECOVERY_PRICE_SLOTS: 4,
  BUY_SLOTS_MIN: 3,
  ALPHA_BUYERS_MIN: 6,
  ALPHA_BUY_SHARE_BPS: 6500n,
  ALPHA_CONCENTRATION_BPS: 3500n,
  ALPHA_NET_FLOW: 300_000_000n,
  ACCELERATION_BPS: 12_000n,
  ALPHA_RETURN_MIN_BPS: 500n,
  ALPHA_RETURN_MAX_BPS: 2500n,
  PULLBACK_MIN_BPS: 300n,
  PULLBACK_MAX_BPS: 1000n,
  REAL_RESERVE_MIN: 2_000_000_000n,
  CREATOR_SELL_VETO: 150_000_000n,
  ALPHA_SPEND: 50_000_000n,
  STRONG_SPEND: 80_000_000n,
  STRONG_BUYERS_MIN: 10,
  STRONG_NET_FLOW: 600_000_000n,
  RESERVE_SPEND_BPS: 75n,
  EQUITY_SPEND_BPS: 100n,
  EXPOSURE_BPS: 300n,
  ALPHA_FRICTION_BPS: 400n,
  MAX_POSITIONS: 4,
  ALPHA_WHILE_COVERAGE: 3,
  MAX_COVERAGE_POSITIONS: 1,
  MAX_NEW_MINTS: 96,
  MAX_BUY_ATTEMPTS: 2,
  BUY_RETRY_SLOTS: 4,
  SELL_RETRY_SLOTS: 8,
  MAX_SENT_ORDERS: 400,
  STOP_NEW_ORDERS_AT: 300,
  BUY_SLIPPAGE_BPS: 150,
  SELL_SLIPPAGE_BPS: 250,
  EMERGENCY_SLIPPAGE_BPS: 500,
  ALPHA_STOP_BPS: 800n,
  ALPHA_PROFIT_BPS: 2000n,
  TRAIL_ARM_BPS: 1200n,
  TRAIL_GIVEBACK_BPS: 600n,
  REVERSAL_SLOTS: 20,
  REVERSAL_SELL_SHARE_BPS: 6500n,
  REVERSAL_SELLERS_MIN: 3,
  REVERSAL_VALUE_SLOTS: 8,
  STALE_SLOTS: 40,
  STALL_SLOTS: 96,
  MAX_HOLD_SLOTS: 300,
  PORTFOLIO_DD_BPS: 800n,
  RULE_MAX_DD_BPS: 5000n,
  MAX_NET_LOSS: 300_000_000n,
  CASH_FLOOR: 8_500_000_000n,
  MIN_QUALIFIED_MINTS: 20,
  TARGET_QUALIFIED_MINTS: 28,
  MIN_ROUND_TRIP_BUY: 10_000_000n,
  COVERAGE_SPEND: 12_000_000n,
  COVERAGE_BUYERS_MIN: 4,
  COVERAGE_BUY_SHARE_BPS: 6000n,
  COVERAGE_CONCENTRATION_BPS: 4500n,
  COVERAGE_NET_FLOW: 100_000_000n,
  COVERAGE_RETURN_MIN_BPS: 100n,
  COVERAGE_RETURN_MAX_BPS: 2000n,
  COVERAGE_STOP_BPS: 500n,
  COVERAGE_PROFIT_BPS: 400n,
  COVERAGE_MAX_HOLD_SLOTS: 80,
  MAX_INPUT_LINE_BYTES: 1_048_576,
  MAX_OUTPUT_LINE_BYTES: 65_536,
});

const P = PARAMETERS;
type Wire = Record<string, any>;
type Price = { n: bigint; d: bigint; slot: number };
type Curve = { vq: bigint; vt: bigint; rq: bigint; rt: bigint };
type Trade = { slot: number; buy: boolean; user: string; quote: bigint };
type Lane = 'alpha' | 'coverage';
type BuyOrder = { side: 'buy'; client_id: string; mint: string; quote_lamports: string; max_slippage_bps: number };
type SellOrder = { side: 'sell'; client_id: string; mint: string; token_amount: string; max_slippage_bps: number };
type Order = BuyOrder | SellOrder;
type Pending = { order: Order; lane: Lane; slot: number };
type Position = { tokens: bigint; cost: bigint };
type Holding = {
  lane: Lane;
  openedSlot: number;
  bought: bigint;
  cashCost: bigint;
  proceeds: bigint;
  highValue: bigint;
  trailArmed: boolean;
  values: { slot: number; value: bigint }[];
  exitReason: string | null;
  lastSellSlot: number | null;
  slippageRejected: boolean;
};
type Coin = {
  mint: string;
  creator: string;
  createdSlot: number;
  complete: boolean;
  curve: Curve;
  protocolBps: bigint;
  creatorBps: bigint;
  lastTradeSlot: number;
  lastTwo: Trade[];
  trades: Trade[];
  prices: Price[];
  everBought: boolean;
  buyAttempts: number;
  nextBuySlot: number;
};
type Features = {
  coin: Coin;
  buyers: number;
  buys: bigint;
  sells: bigint;
  net: bigint;
  largestBuyer: bigint;
  buySlots: number;
  previousVolume: bigint;
  current: Price;
  reference: Price;
  high: Price;
  recovery: boolean;
  creatorSells: bigint;
};

const min = (...values: bigint[]): bigint => values.reduce((a, b) => a < b ? a : b);
const max = (a: bigint, b: bigint): bigint => a > b ? a : b;
const compareText = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
const compareBig = (a: bigint, b: bigint): number => a < b ? -1 : a > b ? 1 : 0;
const ceilDiv = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;
const fee = (amount: bigint, bps: bigint): bigint => ceilDiv(amount * bps, P.BPS);
const priceCompare = (a: Price, b: Price): number => compareBig(a.n * b.d, b.n * a.d);

function u64(value: unknown): bigint {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,19})$/.test(value)) throw new Error('Invalid u64 decimal string');
  const n = BigInt(value);
  if (n > (1n << 64n) - 1n) throw new Error('Amount exceeds u64');
  return n;
}

function curveFrom(message: Wire): Curve {
  return {
    vq: u64(message.virtual_quote_reserves), vt: u64(message.virtual_token_reserves),
    rq: u64(message.real_quote_reserves), rt: u64(message.real_token_reserves),
  };
}

function priceAt(coin: Coin, slot: number): Price | null {
  let lo = 0;
  let hi = coin.prices.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (coin.prices[mid].slot <= slot) lo = mid + 1;
    else hi = mid;
  }
  return lo === 0 ? null : coin.prices[lo - 1];
}

function returnInRange(current: Price, reference: Price, low: bigint, high: bigint): boolean {
  const numerator = current.n * reference.d * P.BPS;
  const denominator = reference.n * current.d;
  return denominator > 0n && numerator >= denominator * (P.BPS + low) && numerator <= denominator * (P.BPS + high);
}

export function quoteSell(tokens: bigint, curve: Curve, protocolBps: bigint, creatorBps: bigint, capReal = false) {
  const raw = curve.vt + tokens === 0n ? 0n : tokens * curve.vq / (curve.vt + tokens);
  const q = capReal ? min(raw, curve.rq) : raw;
  return { q, proceeds: q - fee(q, protocolBps) - fee(q, creatorBps) };
}

export function quoteBuy(spend: bigint, curve: Curve, protocolBps: bigint, creatorBps: bigint) {
  const net = spend * P.BPS / (P.BPS + protocolBps + creatorBps);
  let protocolFee = fee(net, protocolBps);
  let creatorFee = fee(net, creatorBps);
  let q = net - max(0n, net + protocolFee + creatorFee - spend);
  let tokens = q <= 1n ? 0n : (q - 1n) * curve.vt / (curve.vq + q - 1n);
  if (tokens > curve.rt) {
    tokens = curve.rt;
    if (tokens === 0n || tokens >= curve.vt) return { q: 0n, tokens: 0n, paid: 0n };
    q = tokens * curve.vq / (curve.vt - tokens) + 1n;
    protocolFee = fee(q, protocolBps);
    creatorFee = fee(q, creatorBps);
  }
  return { q, tokens, paid: q + protocolFee + creatorFee };
}

export class ArusPulih {
  private hello: Wire;
  private coins = new Map<string, Coin>();
  private active = new Set<string>();
  private positions = new Map<string, Position>();
  private holdings = new Map<string, Holding>();
  private pending = new Map<string, Pending>();
  private qualified = new Set<string>();
  private attempted = new Set<string>();
  private marks = new Map<string, Curve>();
  private startCash: bigint;
  private cash: bigint;
  private peak: bigint;
  private equity: bigint;
  private worstDrawdownBps = 0n;
  private ruleDrawdownBreached = false;
  private halted = false;
  private sequence = 0;
  private lastSeq = -1;
  private slot = -1;
  private sent = 0;
  private done = false;

  constructor(hello: Wire) {
    if (hello.type !== 'hello' || hello.protocol !== P.PROTOCOL) throw new Error('Expected replay/v2 hello');
    if (!Number.isSafeInteger(hello.caps.max_orders_per_batch) || hello.caps.max_orders_per_batch < 0) throw new Error('Invalid order cap');
    this.hello = hello;
    this.startCash = u64(hello.capital.lamports);
    this.cash = this.startCash;
    this.peak = this.startCash;
    this.equity = this.startCash;
    this.txFee();
  }

  private txFee(): bigint {
    return u64(this.hello.fees.base_fee_lamports) + u64(this.hello.fees.priority_fee_lamports);
  }

  private rates(coin: Coin): [bigint, bigint] {
    return coin.protocolBps > 0n
      ? [coin.protocolBps, coin.creatorBps]
      : [BigInt(this.hello.fees.protocol_bps_fallback), BigInt(this.hello.fees.creator_bps_fallback)];
  }

  private isInUniverse(event: Wire): boolean {
    if (event.is_mayhem_mode || event.is_cashback_enabled || event.quote_mint !== P.SOL_QUOTE_MINT) return false;
    const sample = this.hello.universe.sample;
    if (!Number.isSafeInteger(sample.modulus) || sample.modulus < 1) throw new Error('Invalid universe sample');
    const digest = BigInt('0x' + createHash('sha256').update(event.mint, 'utf8').digest('hex'));
    return digest % BigInt(sample.modulus) === BigInt(sample.residue);
  }

  private applyEvent(event: Wire): void {
    if (!Number.isSafeInteger(event.slot) || event.slot > this.slot) throw new Error('Future event');
    if (event.event === 'CreateEvent') {
      if (this.coins.has(event.mint) || !this.isInUniverse(event)) return;
      const curve = {
        vq: u64(event.virtual_quote_reserves), vt: u64(event.virtual_token_reserves),
        rq: 0n, rt: u64(event.real_token_reserves),
      };
      this.coins.set(event.mint, {
        mint: event.mint, creator: event.creator, createdSlot: event.slot, complete: false, curve,
        protocolBps: 0n, creatorBps: 0n, lastTradeSlot: -1, lastTwo: [], trades: [],
        prices: [{ n: curve.vq, d: curve.vt, slot: event.slot }],
        everBought: false, buyAttempts: 0, nextBuySlot: event.slot,
      });
      return;
    }
    const coin = this.coins.get(event.mint);
    if (!coin) return;
    if (event.event === 'CompleteEvent') {
      coin.complete = true;
      this.active.delete(coin.mint);
      return;
    }
    if (event.event !== 'TradeEvent' || coin.complete) return;
    coin.curve = curveFrom(event);
    coin.protocolBps = u64(event.fee_basis_points);
    coin.creatorBps = u64(event.creator_fee_basis_points);
    coin.lastTradeSlot = event.slot;
    const trade = { slot: event.slot, buy: event.is_buy, user: event.user, quote: u64(event.quote_amount) };
    coin.trades.push(trade);
    coin.lastTwo.push(trade);
    if (coin.lastTwo.length > 2) coin.lastTwo.shift();
    coin.prices.push({ n: coin.curve.vq, d: coin.curve.vt, slot: event.slot });
    this.prune(coin);
    this.active.add(coin.mint);
  }

  private prune(coin: Coin): void {
    const oldest = this.slot - P.HISTORY_SLOTS;
    let cut = 0;
    while (cut < coin.trades.length && coin.trades[cut].slot <= oldest) cut++;
    if (cut > 0) coin.trades.splice(0, cut);
    cut = 0;
    // Keep one anchor at/before the history boundary for a causal price lookup.
    while (cut + 1 < coin.prices.length && coin.prices[cut + 1].slot <= oldest) cut++;
    if (cut > 0) coin.prices.splice(0, cut);
  }

  private applyFills(fills: Wire[]): void {
    for (const fill of fills) {
      if (fill.slot > this.slot) throw new Error('Future fill');
      const pending = this.pending.get(fill.client_id);
      this.pending.delete(fill.client_id);
      const coin = this.coins.get(fill.mint);
      if (fill.side === 'buy') {
        if (!coin) throw new Error('Buy fill without a known coin');
        if (fill.status === 'filled') {
          coin.everBought = true;
          let holding = this.holdings.get(fill.mint);
          if (!holding) {
            holding = {
              lane: pending?.lane ?? 'alpha', openedSlot: fill.slot, bought: 0n, cashCost: 0n,
              proceeds: 0n, highValue: 0n, trailArmed: false, values: [], exitReason: null,
              lastSellSlot: null, slippageRejected: false,
            };
            this.holdings.set(fill.mint, holding);
          }
          holding.bought += u64(fill.quote_lamports);
          holding.cashCost += u64(fill.quote_lamports) + u64(fill.tx_fee_lamports);
        } else {
          coin.nextBuySlot = fill.slot + P.BUY_RETRY_SLOTS;
        }
      } else {
        const holding = this.holdings.get(fill.mint);
        if (!holding) continue;
        if (fill.status === 'filled') {
          holding.proceeds += u64(fill.quote_lamports) - u64(fill.tx_fee_lamports);
        } else {
          if (fill.status === 'failed') holding.proceeds -= u64(fill.tx_fee_lamports);
          if (fill.reason === 'max_slippage') holding.slippageRejected = true;
        }
      }
    }
  }

  private reconcile(account: Wire): void {
    this.cash = u64(account.cash_lamports);
    this.positions.clear();
    for (const position of account.positions) {
      const tokens = u64(position.token_amount);
      if (tokens > 0n) {
        if (!this.holdings.has(position.mint)) throw new Error('Position without an acknowledged buy');
        this.positions.set(position.mint, { tokens, cost: u64(position.cost_lamports) });
      }
    }
    for (const mint of [...this.holdings.keys()].sort(compareText)) {
      if (this.positions.has(mint)) continue;
      const holding = this.holdings.get(mint)!;
      if (holding.bought >= P.MIN_ROUND_TRIP_BUY) this.qualified.add(mint);
      this.holdings.delete(mint);
    }
  }

  private liquidation(mint: string, tokens: bigint): bigint {
    const coin = this.coins.get(mint);
    if (!coin) return 0n;
    const [protocol, creator] = this.rates(coin);
    const quote = quoteSell(tokens, this.marks.get(mint) ?? coin.curve, protocol, creator, true);
    return max(0n, quote.proceeds - this.txFee());
  }

  private updateRisk(): void {
    this.equity = this.cash;
    for (const mint of [...this.positions.keys()].sort(compareText)) this.equity += this.liquidation(mint, this.positions.get(mint)!.tokens);
    this.peak = max(this.peak, this.equity);
    const decline = this.peak - this.equity;
    const dd = this.peak === 0n ? 0n : decline * P.BPS / this.peak;
    this.worstDrawdownBps = max(this.worstDrawdownBps, dd);
    // Compare exact integers at the rule boundary; a rounded 5000 bps can conceal a breach.
    if (this.peak > 0n && decline * P.BPS > this.peak * P.RULE_MAX_DD_BPS) this.ruleDrawdownBreached = true;
    if ((this.peak > 0n && decline * P.BPS >= this.peak * P.PORTFOLIO_DD_BPS)
      || this.startCash - this.equity >= P.MAX_NET_LOSS) this.halted = true;
  }

  private hasPending(mint: string): boolean {
    return [...this.pending.values()].some(p => p.order.mint === mint);
  }

  private committedMints(): Set<string> {
    const mints = new Set(this.positions.keys());
    for (const pending of this.pending.values()) if (pending.order.side === 'buy') mints.add(pending.order.mint);
    return mints;
  }

  private allocatedCount(): number {
    const mints = new Set(this.qualified);
    for (const [mint, holding] of this.holdings) if (holding.bought >= P.MIN_ROUND_TRIP_BUY) mints.add(mint);
    for (const pending of this.pending.values()) {
      if (pending.order.side === 'buy' && BigInt(pending.order.quote_lamports) >= P.MIN_ROUND_TRIP_BUY) mints.add(pending.order.mint);
    }
    return mints.size;
  }

  private laneCount(lane: Lane): number {
    const mints = new Set<string>();
    for (const [mint, holding] of this.holdings) if (holding.lane === lane) mints.add(mint);
    for (const pending of this.pending.values()) if (pending.order.side === 'buy' && pending.lane === lane) mints.add(pending.order.mint);
    return mints.size;
  }

  private exposure(): bigint {
    let amount = 0n;
    for (const position of this.positions.values()) amount += position.cost;
    for (const pending of this.pending.values()) if (pending.order.side === 'buy') amount += BigInt(pending.order.quote_lamports);
    return amount;
  }

  private freeCash(reserveCloses: boolean): bigint {
    let amount = this.cash;
    const tx = this.txFee();
    for (const pending of this.pending.values()) {
      amount -= tx;
      if (pending.order.side === 'buy') amount -= BigInt(pending.order.quote_lamports) + (reserveCloses ? tx : 0n);
    }
    if (reserveCloses) amount -= BigInt(this.positions.size) * tx;
    return amount;
  }

  private feature(coin: Coin): Features | null {
    if (coin.complete || coin.everBought || this.hasPending(coin.mint)
      || coin.buyAttempts >= P.MAX_BUY_ATTEMPTS || this.slot < coin.nextBuySlot
      || this.slot - coin.createdSlot < P.AGE_MIN_SLOTS || this.slot - coin.lastTradeSlot > P.FRESH_SLOTS
      || coin.curve.rq < P.REAL_RESERVE_MIN || coin.curve.rt <= 0n || coin.curve.vt <= 0n) return null;
    this.prune(coin);
    const reference = priceAt(coin, this.slot - P.FLOW_SLOTS);
    const beforeRecovery = priceAt(coin, this.slot - P.RECOVERY_PRICE_SLOTS);
    const current = coin.prices[coin.prices.length - 1];
    if (!reference || !beforeRecovery || reference.n <= 0n || reference.d <= 0n || current.n <= 0n) return null;
    const buyers = new Set<string>();
    const buySlots = new Set<number>();
    const byBuyer = new Map<string, bigint>();
    let buys = 0n;
    let sells = 0n;
    let previousVolume = 0n;
    let creatorSells = 0n;
    for (const trade of coin.trades) {
      if (!trade.buy && trade.user === coin.creator) creatorSells += trade.quote;
      if (trade.slot <= this.slot - P.FLOW_SLOTS) {
        previousVolume += trade.quote;
      } else if (trade.buy) {
        buys += trade.quote;
        if (trade.user !== coin.creator) buyers.add(trade.user);
        buySlots.add(trade.slot);
        byBuyer.set(trade.user, (byBuyer.get(trade.user) ?? 0n) + trade.quote);
      } else sells += trade.quote;
    }
    let largestBuyer = 0n;
    for (const amount of byBuyer.values()) largestBuyer = max(largestBuyer, amount);
    let high = current;
    for (const price of coin.prices) if (price.slot > this.slot - P.HISTORY_SLOTS && price.d > 0n && priceCompare(price, high) > 0) high = price;
    const [a, b] = coin.lastTwo;
    const recovery = !!a && !!b && a.buy && b.buy && a.user !== b.user && a.slot !== b.slot
      && a.slot > this.slot - P.FRESH_SLOTS && b.slot > this.slot - P.FRESH_SLOTS && priceCompare(current, beforeRecovery) > 0;
    return { coin, buyers: buyers.size, buys, sells, net: buys - sells, largestBuyer, buySlots: buySlots.size,
      previousVolume, current, reference, high, recovery, creatorSells };
  }

  private signal(f: Features, lane: Lane): boolean {
    if (!f.recovery || f.buySlots < P.BUY_SLOTS_MIN || f.creatorSells >= P.CREATOR_SELL_VETO || f.buys <= 0n) return false;
    const alpha = lane === 'alpha';
    if (f.buyers < (alpha ? P.ALPHA_BUYERS_MIN : P.COVERAGE_BUYERS_MIN)
      || f.net < (alpha ? P.ALPHA_NET_FLOW : P.COVERAGE_NET_FLOW)
      || f.buys * P.BPS < (f.buys + f.sells) * (alpha ? P.ALPHA_BUY_SHARE_BPS : P.COVERAGE_BUY_SHARE_BPS)
      || f.largestBuyer * P.BPS > f.buys * (alpha ? P.ALPHA_CONCENTRATION_BPS : P.COVERAGE_CONCENTRATION_BPS)) return false;
    if (!returnInRange(f.current, f.reference,
      alpha ? P.ALPHA_RETURN_MIN_BPS : P.COVERAGE_RETURN_MIN_BPS,
      alpha ? P.ALPHA_RETURN_MAX_BPS : P.COVERAGE_RETURN_MAX_BPS)) return false;
    if (!alpha) return true;
    if (this.slot - f.coin.createdSlot > P.AGE_MAX_SLOTS || f.previousVolume <= 0n
      || (f.buys + f.sells) * BigInt(P.PREVIOUS_FLOW_SLOTS) * P.BPS
        < f.previousVolume * BigInt(P.FLOW_SLOTS) * P.ACCELERATION_BPS) return false;
    const peakDenominator = f.high.n * f.current.d;
    const pullback = (peakDenominator - f.current.n * f.high.d) * P.BPS;
    return pullback >= peakDenominator * P.PULLBACK_MIN_BPS && pullback <= peakDenominator * P.PULLBACK_MAX_BPS;
  }

  private candidateOrder(a: Features, b: Features): number {
    return b.buyers - a.buyers
      || -compareBig(a.net * b.coin.curve.rq, b.net * a.coin.curve.rq)
      || compareBig(a.largestBuyer * b.buys, b.largestBuyer * a.buys)
      || a.coin.createdSlot - b.coin.createdSlot || compareText(a.coin.mint, b.coin.mint);
  }

  private emit(order: Order, lane: Lane, orders: Order[]): void {
    orders.push(order);
    this.pending.set(order.client_id, { order, lane, slot: this.slot });
    this.sent++;
  }

  private clientId(): string { return `o${++this.sequence}`; }

  private canEmit(orders: Order[]): boolean {
    return this.sent < P.MAX_SENT_ORDERS && orders.length < this.hello.caps.max_orders_per_batch;
  }

  private tryBuy(f: Features, lane: Lane, orders: Order[]): boolean {
    if (!this.canEmit(orders) || this.halted || this.sent >= P.STOP_NEW_ORDERS_AT
      || (!this.attempted.has(f.coin.mint) && this.attempted.size >= P.MAX_NEW_MINTS)
      || this.committedMints().size >= Math.min(P.MAX_POSITIONS, this.hello.caps.max_open_positions)) return false;
    const coverageNeeded = this.allocatedCount() < P.TARGET_QUALIFIED_MINTS;
    if (lane === 'coverage' && (!coverageNeeded || this.laneCount('coverage') >= P.MAX_COVERAGE_POSITIONS)) return false;
    if (lane === 'alpha' && this.laneCount('alpha') >= (coverageNeeded ? P.ALPHA_WHILE_COVERAGE : P.MAX_POSITIONS)) return false;
    const strong = f.buyers >= P.STRONG_BUYERS_MIN && f.net >= P.STRONG_NET_FLOW;
    const target = lane === 'coverage' ? P.COVERAGE_SPEND : strong ? P.STRONG_SPEND : P.ALPHA_SPEND;
    const spend = min(target, f.coin.curve.rq * P.RESERVE_SPEND_BPS / P.BPS,
      f.coin.curve.rq * BigInt(this.hello.caps.max_order_bps_of_real_reserve) / P.BPS,
      this.equity * P.EQUITY_SPEND_BPS / P.BPS,
      this.equity * P.EXPOSURE_BPS / P.BPS - this.exposure(),
      this.freeCash(true) - P.CASH_FLOOR - this.txFee() * 2n);
    if (spend < P.COVERAGE_SPEND || (lane === 'coverage' && spend !== P.COVERAGE_SPEND)) return false;
    const [protocol, creator] = this.rates(f.coin);
    const buy = quoteBuy(spend, f.coin.curve, protocol, creator);
    if (buy.tokens === 0n || buy.paid < P.MIN_ROUND_TRIP_BUY) return false;
    if (lane === 'alpha') {
      const after = { vq: f.coin.curve.vq + buy.q, vt: f.coin.curve.vt - buy.tokens,
        rq: f.coin.curve.rq + buy.q, rt: f.coin.curve.rt - buy.tokens };
      const sell = quoteSell(buy.tokens, after, protocol, creator);
      const friction = max(0n, buy.paid + 2n * this.txFee() - sell.proceeds);
      if (friction * P.BPS > spend * P.ALPHA_FRICTION_BPS) return false;
    }
    this.emit({ side: 'buy', client_id: this.clientId(), mint: f.coin.mint, quote_lamports: spend.toString(),
      max_slippage_bps: P.BUY_SLIPPAGE_BPS }, lane, orders);
    f.coin.buyAttempts++;
    this.attempted.add(f.coin.mint);
    return true;
  }

  private exitReason(mint: string, holding: Holding, value: bigint): string | null {
    const coin = this.coins.get(mint)!;
    const wealth = holding.proceeds + value;
    const delta = wealth - holding.cashCost;
    holding.highValue = max(holding.highValue, wealth);
    if (delta * P.BPS >= holding.cashCost * P.TRAIL_ARM_BPS) holding.trailArmed = true;
    const age = this.slot - holding.openedSlot;
    let oldValue: bigint | null = null;
    for (const point of holding.values) if (point.slot <= this.slot - P.REVERSAL_VALUE_SLOTS) oldValue = point.value;
    holding.values.push({ slot: this.slot, value: wealth });
    while (holding.values.length > 1 && holding.values[1].slot <= this.slot - P.REVERSAL_VALUE_SLOTS) holding.values.shift();
    if (this.halted) return 'risk';
    if (holding.exitReason) return holding.exitReason;
    const coverage = holding.lane === 'coverage';
    if (-delta * P.BPS >= holding.cashCost * (coverage ? P.COVERAGE_STOP_BPS : P.ALPHA_STOP_BPS)) return 'stop';
    if (delta * P.BPS >= holding.cashCost * (coverage ? P.COVERAGE_PROFIT_BPS : P.ALPHA_PROFIT_BPS)) return 'profit';
    if (!coverage && holding.trailArmed
      && (holding.highValue - wealth) * P.BPS >= holding.highValue * P.TRAIL_GIVEBACK_BPS) return 'trail';
    if (!coverage) {
      let buys = 0n;
      let sells = 0n;
      const sellers = new Set<string>();
      for (const trade of coin.trades) if (trade.slot > this.slot - P.REVERSAL_SLOTS) {
        if (trade.buy) buys += trade.quote;
        else { sells += trade.quote; sellers.add(trade.user); }
      }
      if (oldValue !== null && wealth < oldValue && sellers.size >= P.REVERSAL_SELLERS_MIN
        && sells * P.BPS >= (buys + sells) * P.REVERSAL_SELL_SHARE_BPS) return 'reversal';
    }
    if (this.slot - coin.lastTradeSlot >= P.STALE_SLOTS) return 'stale';
    if (age >= P.STALL_SLOTS && delta <= 0n) return 'stall';
    if (age >= (coverage ? P.COVERAGE_MAX_HOLD_SLOTS : P.MAX_HOLD_SLOTS)) return 'time';
    return null;
  }

  private sellPositions(orders: Order[]): void {
    for (const mint of [...this.positions.keys()].sort(compareText)) {
      const position = this.positions.get(mint)!;
      const holding = this.holdings.get(mint)!;
      const coin = this.coins.get(mint)!;
      const reason = this.exitReason(mint, holding, this.liquidation(mint, position.tokens));
      if (!reason) continue;
      holding.exitReason = reason;
      if (coin.complete || this.hasPending(mint) || !this.canEmit(orders)
        || (holding.lastSellSlot !== null && this.slot - holding.lastSellSlot < P.SELL_RETRY_SLOTS)
        || this.freeCash(false) < this.txFee()) continue;
      const curve = this.marks.get(mint) ?? coin.curve;
      if (curve.rq <= 0n || curve.vq <= 0n || curve.vt <= 0n) continue;
      // A conservative inverse of floor(t*vq/(vt+t)) <= rq; partial sells retain the round trip.
      const tokens = curve.vq > curve.rq ? min(position.tokens, curve.rq * curve.vt / (curve.vq - curve.rq)) : position.tokens;
      const [protocol, creator] = this.rates(coin);
      if (tokens <= 0n || quoteSell(tokens, curve, protocol, creator).proceeds <= 0n) continue;
      const urgent = reason === 'risk' || reason === 'stop';
      this.emit({ side: 'sell', client_id: this.clientId(), mint, token_amount: tokens.toString(),
        max_slippage_bps: urgent && holding.slippageRejected ? P.EMERGENCY_SLIPPAGE_BPS : P.SELL_SLIPPAGE_BPS }, holding.lane, orders);
      holding.lastSellSlot = this.slot;
    }
  }

  batch(batch: Wire): { type: 'reply'; seq: number; orders: Order[] } {
    if (this.done || batch.type !== 'batch' || !Number.isSafeInteger(batch.seq) || batch.seq !== this.lastSeq + 1
      || !Number.isSafeInteger(batch.slot) || batch.slot <= this.slot) throw new Error('Invalid batch sequence');
    this.lastSeq = batch.seq;
    this.slot = batch.slot;
    this.applyFills(batch.fills);
    this.reconcile(batch.account);
    for (const event of batch.events) this.applyEvent(event);
    // Marks must win over the recorded event reserves for our own positions and pending orders.
    this.marks.clear();
    for (const mark of batch.marks) {
      if (mark.slot > this.slot) throw new Error('Future mark');
      this.marks.set(mark.mint, curveFrom(mark));
    }
    this.updateRisk();
    const orders: Order[] = [];
    this.sellPositions(orders);
    if (!this.halted && this.canEmit(orders) && this.sent < P.STOP_NEW_ORDERS_AT) {
      const candidates: Features[] = [];
      for (const mint of [...this.active].sort(compareText)) {
        const coin = this.coins.get(mint)!;
        if (coin.complete || this.slot - coin.lastTradeSlot > P.FRESH_SLOTS) { this.active.delete(mint); continue; }
        const feature = this.feature(coin);
        if (feature) candidates.push(feature);
      }
      candidates.sort((a, b) => this.candidateOrder(a, b));
      for (const feature of candidates) if (this.signal(feature, 'alpha')) this.tryBuy(feature, 'alpha', orders);
      for (const feature of candidates) {
        if (this.allocatedCount() >= P.TARGET_QUALIFIED_MINTS) break;
        if (!this.hasPending(feature.coin.mint) && this.signal(feature, 'coverage')) this.tryBuy(feature, 'coverage', orders);
      }
    }
    return { type: 'reply', seq: batch.seq, orders };
  }

  finish(message: Wire): void {
    if (this.done || message.type !== 'done' || message.seq !== this.lastSeq + 1) throw new Error('Invalid done');
    this.done = true;
    this.reconcile(message.account);
    this.equity = this.cash;
    this.peak = max(this.peak, this.equity);
    if (this.peak > 0n) this.worstDrawdownBps = max(this.worstDrawdownBps, (this.peak - this.equity) * P.BPS / this.peak);
    if (this.peak > 0n && (this.peak - this.equity) * P.BPS > this.peak * P.RULE_MAX_DD_BPS) this.ruleDrawdownBreached = true;
  }

  // Read-only diagnostics for local verification; never emitted on the grader's stdout.
  snapshot() {
    return {
      qualified_mints: this.qualified.size,
      allocated_mints: this.allocatedCount(),
      minimum_bar_coins: this.qualified.size >= P.MIN_QUALIFIED_MINTS,
      drawdown_within_rule: !this.ruleDrawdownBreached,
      halted: this.halted, sent_orders: this.sent, attempted_mints: this.attempted.size,
      pending_orders: this.pending.size, open_positions: this.positions.size,
      equity_lamports: this.equity.toString(), max_drawdown_bps: this.worstDrawdownBps.toString(),
    };
  }
}

export async function run(): Promise<void> {
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
  let strategy: ArusPulih | null = null;
  let ended = false;
  for await (const line of input) {
    if (Buffer.byteLength(line, 'utf8') > P.MAX_INPUT_LINE_BYTES) throw new Error('Harness line too large');
    if (!line.trim()) continue;
    const message = JSON.parse(line);
    if (message.type === 'hello') {
      if (strategy) throw new Error('Duplicate hello');
      strategy = new ArusPulih(message);
    } else if (message.type === 'batch') {
      if (!strategy) throw new Error('Batch before hello');
      const reply = JSON.stringify(strategy.batch(message));
      if (Buffer.byteLength(reply, 'utf8') > P.MAX_OUTPUT_LINE_BYTES) throw new Error('Reply too large');
      if (!process.stdout.write(reply + '\n')) await once(process.stdout, 'drain');
    } else if (message.type === 'done') {
      if (!strategy) throw new Error('Done before hello');
      strategy.finish(message);
      ended = true;
      break;
    } else throw new Error('Unknown harness message');
  }
  input.close();
  if (!ended) throw new Error('Input ended before done');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  run().catch(error => {
    process.stderr.write(`Replay protocol error: ${error instanceof Error ? error.message : 'unknown'}\n`);
    process.exitCode = 1;
  });
}
