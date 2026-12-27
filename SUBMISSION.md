# Twiggy Genie verification

[Live app](https://twiggy-genie-3de69ab.vercel.app) · [Repository](https://github.com/rehanpathan650/twiggy-genie) · [Passing CI run](https://github.com/rehanpathan650/twiggy-genie/actions/runs/52118894493)

## Three-line submission

Twiggy Genie builds simulated food orders through chat, menus or eight authenticated MCP tools.  
It checks diet, allergens and budget, shows a Safety Receipt, and requires a time-limited confirmation before placement.  
Track or cancel orders, invite friends to a shared cart, and review the tool trace. The local evaluation passed 35 of 40 intents with zero detected constraint violations.

## Evidence

Paths are relative to the repository root. “Live SDK” means the official TypeScript MCP client exercised the deployed endpoint. “Try” identifies a reproducible manual check without a recorded live pass. All orders are simulations.

| Requirement | Source | Check | Live evidence or limitation |
|---|---|---|---|
| M1 Auth and profile | lib/domain/accounts.ts | e2e/accounts.spec.ts | Live signup and profile writes passed |
| M2 Commerce | lib/domain/commerce.ts, discovery.ts | tests/commerce.test.ts | Live SDK search through cancellation |
| M3 MCP | app/mcp/route.ts, lib/mcp.ts | scripts/mcp-smoke.ts | Inspector view_cart and live SDK passed. Cursor and Claude unverified |
| M4 Agent | lib/domain/genie.ts, intent.ts | tests/agent.test.ts, scripts/eval.ts | Live dosa, quantity change and yes. Model fallback blocked by gateway 403 |
| M5 Guardrails | lib/domain/rules.ts, commerce.ts | tests/rules.test.ts, tests/commerce.test.ts | Live SDK checked veg and peanut exclusion. Concurrency and replay checked locally |
| M6 Evaluation | scripts/eval.ts | reports/eval.json | 35/40 local. Live batch incomplete |
| G1 Streaming and trace | app/api/chat/route.ts, app/genie/chat.tsx | e2e/order.spec.ts | Try opening the trace after sending a request. Structured events, no guaranteed model token stream |
| G2 Memory | lib/domain/genie.ts | Manual | Try My usual after placement. Recency-weighted dish from eligible past orders |
| G3 Tracking | app/api/commerce/[operation]/route.ts, app/genie/chat.tsx | e2e/order.spec.ts | Try keeping chat open through the first status transition. SDK polling passed separately |
| Voice | app/genie/chat.tsx | Manual | Try Dictate and Read replies aloud. Requires browser support and microphone permission |
| Hinglish | lib/domain/intent.ts | tests/agent.test.ts | Try “mujhe peanut se allergy hai”. Limited phrase coverage |
| Group | app/group, lib/domain/commerce.ts | e2e/order.spec.ts | Try joining a checkout link in another browser. Guest contribution tested locally |
| Suggestions | app/api/suggestion/route.ts | Manual | Live dinner suggestion observed. Weather response unverified |
| Safety Receipt | lib/domain/commerce.ts | scripts/mcp-smoke.ts | Live preview and placement receipts matched |
| Smart Relax | lib/domain/genie.ts | e2e/order.spec.ts | Local browser selected revised cap. Try a veg dish under ₹2 |
| Eval token | app/api/[...action]/route.ts | e2e/accounts.spec.ts | Live SDK used POST with city, diet, allergens and budget, then Bearer token. See README |
| search_restaurants | lib/domain/discovery.ts | scripts/mcp-smoke.ts | Live SDK returned a restaurant under cap |
| get_menu | lib/domain/discovery.ts | scripts/mcp-smoke.ts | Live SDK checked selected dish eligibility |
| add_to_cart | lib/domain/commerce.ts | scripts/mcp-smoke.ts | Live SDK set quantity one |
| view_cart | lib/domain/commerce.ts | scripts/mcp-smoke.ts | Inspector and live SDK. Total matched dish price |
| preview_order | lib/domain/commerce.ts | scripts/mcp-smoke.ts | Live SDK obtained confirmation and receipt |
| place_order | lib/domain/commerce.ts | scripts/mcp-smoke.ts | Live SDK consumed preview |
| track_order | lib/domain/commerce.ts | scripts/mcp-smoke.ts | Live SDK verified order ID |
| cancel_order | lib/domain/commerce.ts | scripts/mcp-smoke.ts | Live SDK verified CANCELLED |

## Interview practice

1. Why should a five-minute confirmation live in server code? What happens when two clients race to use it?
2. When should Genie act on “make it two” and when should it ask a question?
3. Why did the dessert-under-₹150 case fail? How does Smart Relax let a user change the limit without silently exceeding it, and why does that still count as a first-turn miss?
