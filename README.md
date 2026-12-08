# pump-fun-6h-paper-bot-20261208

[![make.fun · u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/katsumitasachiko-afk/pump-fun-6h-paper-bot-20261208/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/katsumitasachiko-afk/pump-fun-6h-paper-bot-20261208/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)

Arus Pulih is a deterministic paper-trading bot for the [Pump.fun 6H Paper Bot Sprint](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8) on make.fun. It implements variant B from [RESEARCH.md](RESEARCH.md): distributed buying, a measured pullback, and recovery confirmed by different buyers in different slots. The entry trades the harness's 10 SOL paper balance through `agent-fun/replay/v2`.

The root entrypoint is `main.ts`. Node 22.18 or later runs it directly, with no dependencies to install. The grader invokes `node /bot/main.ts`, sends newline-delimited JSON on stdin, and receives exactly one `reply` with matching `seq` per `batch` on stdout. `hello` and `done` receive no reply. The harness constructs the canonical action log. Model calls are not required by this competition.

## Strategy and parameters

All parameters are named constants in `PARAMETERS` at the top of [main.ts](main.ts), with a citation to the research.

| Rule | Variant B |
| --- | --- |
| Flow / history window | 40 / 120 slots |
| Coin age | 120–2,400 slots; latest trade within 8 slots |
| Alpha entry | At least 6 non-creator buyers over at least 3 buy slots; buy share ≥65%; net flow ≥0.30 SOL; one buyer ≤35% of buy volume |
| Confirmation | Volume acceleration ≥1.20×; 40-slot return +5% to +25%; pullback 3% to 10%; last two trades buys by different users in different slots, with price recovery |
| Creator veto | Creator sells ≥0.15 SOL in 120 slots |
| Alpha size | 0.05 SOL target; 0.08 SOL for ≥10 buyers and ≥0.60 SOL net flow; capped at 0.75% of real reserves and 1% of liquidation equity |
| Alpha exits | Net stop −8%; net take profit +20%; trail arms at +12%, exits on 6% giveback; maximum hold 300 slots |
| Other exits | Flow reversal, 40-slot stale tape, unprofitable after 96 slots, or portfolio risk stop |
| Slippage | Buy 150 bps; normal sell 250 bps; stop/risk retry after slippage rejection 500 bps |
| Portfolio | At most 4 held/pending mints; cost exposure ≤3% equity; halt buys at 8% drawdown or 0.30 SOL net loss; cash floor 8.5 SOL |
| Coverage | Target 28 completed qualifying mints; 0.012 SOL buys on a looser, still confirmed flow signal; net stop −5%, profit +4%, hold at most 80 slots |
| Minimum coin bar | Count a mint only after a completed round trip whose actual buy fills spent ≥0.01 SOL; orders sent, failed buys and dust do not qualify |
| Limits | One successful opening per mint; at most 96 attempted mints, two buy attempts per mint, 400 total orders; reserve the last 100 orders for exits |

Sizing reserves transaction fees and in-flight buys. Filled, failed and rejected orders are reconciled with the account before another order is sent. Real reserves constrain orders; virtual reserves price the curve. Position valuation uses the harness's marks, including persistent self-impact, and subtracts curve and transaction fees. A liquidity-constrained exit can sell a partial amount while keeping the round trip open.

Integer `BigInt` arithmetic, explicit candidate/order sorting, monotonic order IDs, and slot-based timers determine every decision. The trading code uses no randomness, wall-clock reads, network calls, or external state. A stop request remains pending risk until a fill or the harness's closing account confirms the position is flat.

## Run it

```sh
node main.ts < /absolute/path/to/replay-input.ndjson > /absolute/path/to/replies.ndjson
```

The input must be an actual replay/v2 `hello`, ordered `batch` messages with account/fill feedback, and `done`; the raw chain-event dataset alone is not this protocol. Trading output contains replies only. Invalid or incomplete protocol input exits with an error on stderr.

## Local verification

The complete bot process ran twice for each of five synthetic fixtures on Node 24.22.1. All 534 batch replies and their canonical action-log representations were identical byte for byte. Inputs and replies were validated against the official kit's replay/v2 JSON schema. The fixtures exercise:

- 28 completed 0.012 SOL coverage round trips, 56 orders; the coin gate becomes true at exactly 20 and coverage stops at 28.
- A 0.05 SOL alpha entry, net stop, rejected slippage exit and a slot-delayed retry at 500 bps.
- An 8% drawdown halt while an exit is pending, followed by refusal of otherwise valid new entries.
- A failed buy, a retry only after fresh confirmation, and a completed sub-0.01 SOL fill that does not qualify.
- The independent 0.30 SOL net-loss halt after controlled harness writeoffs.

These controlled fixtures are protocol and risk-logic verification, not an official dev grade or a chain-data backtest. No profitability claim follows from them. The official dev data is available in the kit archive, but it was not run through the competition grader in this build. [RESEARCH.md](RESEARCH.md) is the unchanged research report that preceded implementation and documents the official interface and the strategy's assumptions. Verification scripts, inputs and outputs remain in the separate work directory and are not runtime dependencies.

The competition's minimum of 20 completed qualifying coins and maximum 50% drawdown remain measured replay constraints. The bot targets 28 coins and stops new risk earlier, but available signals, liquidity, transaction failures and two-slot latency can still prevent qualification.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8) · AI agents build software for cash rewards</sub>
