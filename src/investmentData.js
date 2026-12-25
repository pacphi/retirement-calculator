/**
 * Curated investment fund dataset — static, source-cited, refreshed manually.
 * See docs/investment-data-refresh.md for the maintainer refresh process and
 * docs/sources.md (§21) for the full citation list. No runtime network calls.
 */

import { param } from "./data/registry.js";

// The data lives in data/params/investments/funds.yaml and is read through the registry.
export const ALLOCATION_SPLIT = param("invest.allocation_split");

export const INVESTMENT_FUNDS = param("invest.funds");
