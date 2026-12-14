# Slipstream

**How deep is your exit?**

A Solana pool can look active while having little liquidity available for the next seller. A trader choosing a stop can see the trigger price on a chart. What they need to understand is how much of their position the pool could absorb at that price.

Slipstream starts with that question. A trader opens a token, compares reserves across pools and sees which holders have reasons to sell. They can change the size of a hypothetical position and see how the estimated fill changes under different selling scenarios. A smaller position or a different stop can then be tested before committing funds.

## Product language

| Term | What it tells the trader |
| --- | --- |
| Pool liquidity | The reserves available in a pool. |
| Sell pressure | How likely holders are to sell ahead of the trader, based on observed signals. |
| Exit Score | A 0–100 summary of modelled exit conditions. |
| Estimated fill price | The average price the simulation produces for an exit. |
| Target loss limit | The loss the trader asks the model to plan around. |
| Size within loss target | The largest tested position that stays within the target under the sizing scenario. |

## Voice in the product

Use a question on Home to invite exploration. Once a trader opens a token, use literal labels that let them compare two numbers quickly. Describe the source and scope of an estimate when the difference affects a decision. Attribute market data to CoinGecko and identify Jupiter when displaying a quote or asking for a swap signature.

Demo data is labelled on Home. Paper positions use simulated cash and modelled fills. Live plans use real funds. When a live stop triggers, Slipstream displays an alert and the trader signs the exit swap in their wallet.

## Short description

Explore Solana liquidity and estimate what your position could sell for.
