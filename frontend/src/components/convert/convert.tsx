import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { HiArrowsUpDown } from "react-icons/hi2";

import Input from "../input/input";
import CurrencyButton from "../currency-button/currency-button";
import CurrencyPicker from "../currency-picker/currency-picker";
import RateTrend from "../rate-trend/rate-trend";
import Markets from "../markets/markets";
import { symbolFor, POPULAR } from "../../data/currencies";
import { convertAmount, formatMoney, formatRate } from "../../utils/format";

import "./convert.scss";

// The Flask route by default (Vercel, local dev); a protected call on Pertoma: /_pertoma/api/rates
const RATES_URL = import.meta.env.VITE_RATES_URL || "/rates";

type PickerMode = "from" | "to" | "markets";

const DEFAULTS = { from: "USD", to: "EUR", amount: "1" };

// Read a saved selection, treating an empty string as "not set".
function saved(key: keyof typeof DEFAULTS): string {
    const v = localStorage.getItem(key);
    return v === null || v === "" ? DEFAULTS[key] : v;
}

function savedWatchlist(): string[] {
    const raw = localStorage.getItem("watchlist");
    if (raw) {
        try {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr) && arr.every((c) => typeof c === "string")) return arr;
        } catch {
            // fall through to default
        }
    }
    return POPULAR;
}

export default function Convert() {
    const [rates, setRates] = useState<Record<string, number> | null>(null);
    const [error, setError] = useState(false);
    // Hydrate selection synchronously from localStorage so the first paint is
    // already populated (no race with the async rates fetch).
    const [from, setFrom] = useState(() => saved("from"));
    const [to, setTo] = useState(() => saved("to"));
    const [amount, setAmount] = useState(() => saved("amount"));
    const [watchlist, setWatchlist] = useState<string[]>(savedWatchlist);
    const [picker, setPicker] = useState<PickerMode | null>(null);

    // Load live rates once; drop any saved code the API no longer provides.
    useEffect(() => {
        fetch(RATES_URL, { headers: { "Content-Type": "application/json" } })
            .then((r) => {
                if (!r.ok) throw new Error(`rates: ${r.status}`);
                return r.json();
            })
            .then((body) => {
                // The Flask route returns the rates alone, the API itself wraps them in "data".
                const json: Record<string, number> = body?.data ?? body;
                if (!json || typeof json !== "object" || Object.keys(json).length === 0) {
                    throw new Error("empty rates");
                }
                setRates(json);
                setFrom((f) => (json[f] ? f : DEFAULTS.from));
                setTo((t) => (json[t] ? t : DEFAULTS.to));
            })
            .catch(() => setError(true));
    }, []);

    useEffect(() => {
        if (from) localStorage.setItem("from", from);
    }, [from]);
    useEffect(() => {
        if (to) localStorage.setItem("to", to);
    }, [to]);
    useEffect(() => {
        localStorage.setItem("amount", amount);
    }, [amount]);
    useEffect(() => {
        localStorage.setItem("watchlist", JSON.stringify(watchlist));
    }, [watchlist]);

    const amountNum = parseFloat(amount) || 0;

    const result = useMemo(
        () => (rates ? convertAmount(amountNum, from, to, rates) : NaN),
        [rates, amountNum, from, to],
    );
    const unitRate = useMemo(
        () => (rates ? convertAmount(1, from, to, rates) : NaN),
        [rates, from, to],
    );
    const inverseRate = useMemo(
        () => (rates ? convertAmount(1, to, from, rates) : NaN),
        [rates, from, to],
    );

    const codes = useMemo(() => {
        if (!rates) return [];
        // Surface known currencies first; still allow any code the API returns.
        return Object.keys(rates);
    }, [rates]);

    const selectCurrency = (code: string) => {
        // If the chosen code is already on the other side, swap to avoid from === to.
        if (picker === "from") {
            if (code === to) setTo(from);
            setFrom(code);
        } else if (picker === "to") {
            if (code === from) setFrom(to);
            setTo(code);
        } else if (picker === "markets") {
            setWatchlist((w) => (w.includes(code) ? w : [...w, code]));
        }
        setPicker(null);
    };

    const removeFromWatchlist = (code: string) => {
        setWatchlist((w) => w.filter((c) => c !== code));
    };

    // A tap on a market row makes it the target currency.
    const pickTarget = (code: string) => {
        if (code !== from) setTo(code);
    };

    const swap = () => {
        setFrom(to);
        setTo(from);
    };

    // For the markets picker, only offer currencies not already shown.
    const pickerCodes =
        picker === "markets" ? codes.filter((c) => c !== from && !watchlist.includes(c)) : codes;
    const pickerTitle =
        picker === "from" ? "Convert from" : picker === "to" ? "Convert to" : "Add to markets";
    const pickerSelected = picker === "from" ? from : picker === "to" ? to : "";

    if (error) {
        return (
            <div className="card converter converter--state">
                <p className="converter__error">
                    Couldn't load live rates. Please try again in a moment.
                </p>
            </div>
        );
    }

    if (!rates) {
        return (
            <div className="card converter converter--state">
                <div className="converter__loading">
                    <span className="converter__spinner" />
                    Fetching live rates
                </div>
            </div>
        );
    }

    const hasResult = from && to && amountNum > 0;

    return (
        <div className="converter-shell">
            <section className="card converter" aria-label="Converter">
                <div className="converter__leg">
                    <Input value={amount} onChange={setAmount} symbol={symbolFor(from)} />
                    <CurrencyButton
                        label="From"
                        code={from}
                        active={picker === "from"}
                        onClick={() => setPicker("from")}
                    />
                </div>

                <div className="converter__bridge">
                    <button type="button" className="converter__swap" onClick={swap} aria-label="Swap currencies">
                        <HiArrowsUpDown />
                    </button>
                    <span className="converter__rate-line">
                        1 {from} = <b>{formatRate(unitRate)}</b> {to}
                        <span className="converter__rate-sep">/</span>
                        <span className="is-inverse">
                            1 {to} = <b>{formatRate(inverseRate)}</b> {from}
                        </span>
                    </span>
                </div>

                <div className="converter__leg converter__leg--out">
                    <div className="converter__result">
                        <span className="converter__result-label">Converted amount</span>
                        <output className="converter__result-value">
                            <span className="converter__result-symbol">{symbolFor(to)}</span>
                            {hasResult ? formatMoney(result) : "0.00"}
                        </output>
                    </div>
                    <CurrencyButton
                        label="To"
                        code={to}
                        active={picker === "to"}
                        onClick={() => setPicker("to")}
                    />
                </div>

                <RateTrend from={from} to={to} />
            </section>

            <aside className="card converter__markets">
                <Markets
                    rates={rates}
                    from={from}
                    to={to}
                    amount={amountNum}
                    watchlist={watchlist}
                    onAdd={() => setPicker("markets")}
                    onRemove={removeFromWatchlist}
                    onPick={pickTarget}
                />
            </aside>

            {picker &&
                createPortal(
                    <CurrencyPicker
                        title={pickerTitle}
                        codes={pickerCodes}
                        selected={pickerSelected}
                        onSelect={selectCurrency}
                        onClose={() => setPicker(null)}
                    />,
                    document.body,
                )}
        </div>
    );
}
