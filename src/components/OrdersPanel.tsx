import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/alpaca'
import { useState, useEffect, useMemo } from 'react'
import { useLivePrices } from '../hooks/useLivePrices'

const isOptionSymbol = (s: string) => /^[A-Z]{1,6}\d{6}[CP]\d{8}$/.test(s)

type Order = {
  id: string
  symbol: string
  side: 'buy' | 'sell'
  type: string
  qty: string
  filled_qty: string
  limit_price: string | null
  stop_price: string | null
  status: string
  created_at: string
  filled_avg_price: string | null
  order_class: string
  asset_class: string
}

const STATUS_COLOR: Record<string, string> = {
  new:              '#2979ff',
  accepted:         '#2979ff',
  pending_new:      '#2979ff',
  partially_filled: '#ffaa00',
  filled:           '#00e676',
  canceled:         '#5a6070',
  expired:          '#5a6070',
  rejected:         '#ff3d57',
  replaced:         '#5a6070',
}

const CANCELLABLE = new Set(['new', 'accepted', 'pending_new', 'partially_filled'])

// ── Order row ─────────────────────────────────────────────────────────────────
function OrderRow({ o, onCancel }: { o: Order; onCancel?: () => void }) {
  const fmt  = (n: string | null) => n ? parseFloat(n).toFixed(2) : '—'
  const time = new Date(o.created_at).toLocaleTimeString('en-US', {
    hour12: false, timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit',
  })
  const price = o.filled_avg_price ?? o.limit_price ?? o.stop_price

  return (
    <tr>
      <td style={{ color: '#5a6070', fontSize: 10 }}>{time}</td>
      <td>
        <span style={{ fontWeight: 700, color: '#e8ecf4' }}>{o.symbol}</span>
        {o.asset_class === 'us_option' && <span className="dim" style={{ fontSize: 9, marginLeft: 4 }}>OPT</span>}
      </td>
      <td className={o.side === 'buy' ? 'up' : 'down'} style={{ fontWeight: 600 }}>
        {o.side.toUpperCase()}
      </td>
      <td className="dim" style={{ fontSize: 10 }}>{o.type}</td>
      <td className="white">{parseFloat(o.filled_qty || '0') > 0 ? `${o.filled_qty}/${o.qty}` : o.qty}</td>
      <td className="white">{price ? `$${fmt(price)}` : '—'}</td>
      <td>
        <span style={{ color: STATUS_COLOR[o.status] ?? '#c8cdd8', fontSize: 10, fontWeight: 600 }}>
          {o.status.replace(/_/g, ' ').toUpperCase()}
        </span>
      </td>
      <td style={{ width: 24, padding: '3px 4px' }}>
        {CANCELLABLE.has(o.status) && onCancel && (
          <button
            onClick={onCancel}
            title="Cancel order"
            style={{
              background: 'none', border: 'none', color: '#5a6070',
              cursor: 'pointer', fontSize: 11, padding: '0 2px',
              lineHeight: 1, fontFamily: 'inherit',
            }}
            onMouseEnter={e => (e.currentTarget.style.color = '#ff3d57')}
            onMouseLeave={e => (e.currentTarget.style.color = '#5a6070')}
          >
            ✕
          </button>
        )}
      </td>
    </tr>
  )
}

// ── New order form ────────────────────────────────────────────────────────────
function NewOrderForm({ onDone, defaultSymbol = '', defaultSide = 'buy' }: {
  onDone: () => void; defaultSymbol?: string; defaultSide?: 'buy' | 'sell'
}) {
  const qc = useQueryClient()
  const [sym,   setSym]   = useState(defaultSymbol)
  const [side,  setSide]  = useState<'buy' | 'sell'>(defaultSide)
  const [type,  setType]  = useState<'market' | 'limit'>('market')
  const [qty,   setQty]   = useState('')
  const [limit, setLimit] = useState('')
  const [tif,   setTif]   = useState('day')
  const [err,   setErr]   = useState('')
  const isOpt = isOptionSymbol(sym.trim().toUpperCase())

  useEffect(() => { if (isOpt) setTif('day') }, [isOpt])

  const mutation = useMutation({
    mutationFn: () => api.placeOrder({
      symbol: sym.trim().toUpperCase(),
      qty,
      side,
      type,
      time_in_force: tif,
      ...(type === 'limit' ? { limit_price: limit } : {}),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] })
      onDone()
    },
    onError: (e: any) => setErr(e.message ?? 'Order failed'),
  })

  const inp: React.CSSProperties = {
    background: '#0a0c0f', border: '1px solid #1e2229', color: '#c8cdd8',
    fontSize: 11, padding: '4px 6px', borderRadius: 2, fontFamily: 'inherit',
    outline: 'none', width: '100%',
  }

  const btnBase: React.CSSProperties = {
    background: 'none', border: '1px solid #1e2229', color: '#5a6070',
    fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', padding: '4px 8px',
    cursor: 'pointer', borderRadius: 2, fontFamily: 'inherit', flex: 1,
  }

  const submit = () => {
    setErr('')
    if (!sym.trim()) return setErr('Symbol required')
    if (!qty || parseFloat(qty) <= 0) return setErr('Qty required')
    if (type === 'limit' && (!limit || parseFloat(limit) <= 0)) return setErr('Limit price required')
    mutation.mutate()
  }

  return (
    <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>

      {/* Side + Type toggles */}
      <div style={{ display: 'flex', gap: 6 }}>
        <div style={{ display: 'flex', flex: 1, borderRadius: 2, overflow: 'hidden', border: '1px solid #1e2229' }}>
          {(['buy', 'sell'] as const).map(s => (
            <button key={s} onClick={() => setSide(s)} style={{
              flex: 1, background: side === s ? (s === 'buy' ? '#00e67620' : '#ff3d5720') : 'none',
              border: 'none', color: side === s ? (s === 'buy' ? '#00e676' : '#ff3d57') : '#3a4050',
              fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', padding: '4px 0',
              cursor: 'pointer', fontFamily: 'inherit',
            }}>
              {s.toUpperCase()}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', flex: 1, borderRadius: 2, overflow: 'hidden', border: '1px solid #1e2229' }}>
          {(['market', 'limit'] as const).map(t => (
            <button key={t} onClick={() => setType(t)} style={{
              flex: 1, background: type === t ? '#2979ff20' : 'none',
              border: 'none', color: type === t ? '#2979ff' : '#3a4050',
              fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', padding: '4px 0',
              cursor: 'pointer', fontFamily: 'inherit',
            }}>
              {t === 'market' ? 'MKT' : 'LMT'}
            </button>
          ))}
        </div>
      </div>

      {/* Symbol + Qty */}
      <div style={{ display: 'flex', gap: 6 }}>
        <div style={{ flex: 2 }}>
          <div style={{ fontSize: 8, color: '#3a4050', letterSpacing: '0.1em', marginBottom: 3 }}>SYMBOL</div>
          <input
            style={inp}
            value={sym}
            onChange={e => setSym(e.target.value.toUpperCase())}
            placeholder="SPY or AAPL250117C00150000"
            maxLength={21}
          />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 8, color: '#3a4050', letterSpacing: '0.1em', marginBottom: 3 }}>QTY</div>
          <input
            style={inp}
            value={qty}
            onChange={e => setQty(e.target.value)}
            placeholder="1"
            type="number"
            min="0"
          />
        </div>
      </div>

      {/* Limit price + TIF */}
      <div style={{ display: 'flex', gap: 6 }}>
        <div style={{ flex: 2 }}>
          <div style={{ fontSize: 8, color: '#3a4050', letterSpacing: '0.1em', marginBottom: 3 }}>
            {type === 'limit' ? 'LIMIT PRICE' : 'LIMIT PRICE'}
          </div>
          <input
            style={{ ...inp, opacity: type === 'limit' ? 1 : 0.35 }}
            value={limit}
            onChange={e => setLimit(e.target.value)}
            placeholder="0.00"
            type="number"
            min="0"
            step="0.01"
            disabled={type === 'market'}
          />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 8, color: '#3a4050', letterSpacing: '0.1em', marginBottom: 3 }}>TIF</div>
          <select
            value={tif}
            onChange={e => setTif(e.target.value)}
            style={{ ...inp, cursor: 'pointer' }}
            disabled={isOpt}
          >
            <option value="day">DAY</option>
            <option value="gtc">GTC</option>
            <option value="ioc">IOC</option>
            <option value="fok">FOK</option>
          </select>
        </div>
      </div>

      {/* Error */}
      {err && <div style={{ fontSize: 9, color: '#ff3d57' }}>{err}</div>}

      {/* Submit */}
      <div style={{ display: 'flex', gap: 6 }}>
        <button
          onClick={submit}
          disabled={mutation.isPending}
          style={{
            ...btnBase,
            background: side === 'buy' ? '#00e67615' : '#ff3d5715',
            borderColor: side === 'buy' ? '#00e676' : '#ff3d57',
            color: side === 'buy' ? '#00e676' : '#ff3d57',
            opacity: mutation.isPending ? 0.5 : 1,
          }}
        >
          {mutation.isPending ? 'PLACING…' : `PLACE ${side.toUpperCase()} ORDER`}
        </button>
      </div>
    </div>
  )
}

// ── Options chain ─────────────────────────────────────────────────────────────
const chainInp: React.CSSProperties = {
  background: '#0a0c0f', border: '1px solid #1e2229', color: '#c8cdd8',
  fontSize: 11, padding: '3px 6px', borderRadius: 2, fontFamily: 'inherit', outline: 'none', width: 110,
}
const tradeBtn = (side: 'buy' | 'sell'): React.CSSProperties => ({
  background: 'none', border: `1px solid ${side === 'buy' ? '#00e67660' : '#ff3d5760'}`,
  color: side === 'buy' ? '#00e676' : '#ff3d57', fontSize: 8, fontWeight: 700,
  padding: '1px 4px', cursor: 'pointer', borderRadius: 2, fontFamily: 'inherit',
  marginRight: side === 'buy' ? 2 : 0,
})
const fmtP  = (n: number) => n > 0 ? n.toFixed(2) : '—'
const fmtIV = (n: number) => n > 0 ? `${(n * 100).toFixed(0)}%` : '—'
const fmtD  = (n: number) => n !== 0 ? n.toFixed(2) : '—'

function OptionsChainTab({ onTrade }: { onTrade: (symbol: string, side: 'buy' | 'sell') => void }) {
  const [input,  setInput]  = useState('')
  const [sym,    setSym]    = useState('')
  const [expiry, setExpiry] = useState('')

  const { data: contractsData, isLoading, error } = useQuery({
    queryKey: ['option-contracts', sym],
    queryFn: () => api.optionContracts(sym),
    enabled: !!sym,
    staleTime: 60_000,
  })

  const contracts: any[] = contractsData?.option_contracts ?? []
  const expiries = useMemo(
    () => [...new Set(contracts.map((c: any) => c.expiration_date as string))].sort(),
    [contracts],
  )

  useEffect(() => {
    if (expiries.length) setExpiry(e => (e && expiries.includes(e) ? e : expiries[0]))
  }, [expiries.join(',')])

  const filtered = useMemo(() => contracts.filter((c: any) => c.expiration_date === expiry), [contracts, expiry])
  const symbols  = useMemo(() => filtered.map((c: any) => c.symbol as string), [filtered])

  const { data: snaps = {} } = useQuery<Record<string, any>>({
    queryKey: ['chain-snaps', symbols.join(',')],
    queryFn: () => api.optionSnapshotsBatch(symbols),
    enabled: symbols.length > 0,
    refetchInterval: 15_000,
  })

  const { trades, quotes } = useLivePrices(sym ? [sym] : [])
  const q = quotes[sym]
  const underlying = trades[sym]?.p || (q?.ap && q?.bp ? (q.ap + q.bp) / 2 : q?.ap || q?.bp || 0)

  const rows = useMemo(() => {
    const calls: Record<number, any> = {}
    const puts:  Record<number, any> = {}
    for (const c of filtered) (c.type === 'call' ? calls : puts)[parseFloat(c.strike_price)] = c
    const strikes = [...new Set([...Object.keys(calls), ...Object.keys(puts)].map(Number))].sort((a, b) => a - b)
    return strikes.map(strike => ({ strike, call: calls[strike], put: puts[strike] }))
  }, [filtered])

  const bid = (s: any) => s?.latestQuote?.bp ?? 0
  const ask = (s: any) => s?.latestQuote?.ap ?? 0
  const iv  = (s: any) => s?.impliedVolatility ?? 0
  const dlt = (s: any) => s?.greeks?.delta ?? 0

  const search = () => { const s = input.trim().toUpperCase(); if (s) { setSym(s); setExpiry('') } }
  const sep = '2px solid #2a3040'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
      <div style={{ padding: '6px 8px', borderBottom: '1px solid #1e2229', display: 'flex', gap: 4, alignItems: 'center', flexShrink: 0 }}>
        <input style={chainInp} placeholder="Underlying" value={input}
          onChange={e => setInput(e.target.value.toUpperCase())}
          onKeyDown={e => e.key === 'Enter' && search()} />
        <button onClick={search} style={{ ...chainInp, width: 'auto', background: '#2979ff15', border: '1px solid #2979ff', color: '#2979ff', cursor: 'pointer', padding: '3px 10px' }}>
          LOAD
        </button>
        {underlying > 0 && <span style={{ fontSize: 11, color: '#e8ecf4', marginLeft: 4 }}>{sym} ${underlying.toFixed(2)}</span>}
      </div>

      {expiries.length > 0 && (
        <div style={{ padding: '4px 8px', borderBottom: '1px solid #1e2229', display: 'flex', gap: 4, flexWrap: 'wrap', flexShrink: 0, maxHeight: 54, overflowY: 'auto' }}>
          {expiries.map(e => (
            <button key={e} onClick={() => setExpiry(e)} style={{
              background: expiry === e ? '#2979ff20' : 'transparent',
              border: `1px solid ${expiry === e ? '#2979ff' : '#1e2229'}`,
              color: expiry === e ? '#2979ff' : '#5a6070',
              fontSize: 9, padding: '2px 6px', cursor: 'pointer', borderRadius: 2, fontFamily: 'inherit',
            }}>{e}</button>
          ))}
        </div>
      )}

      {error ? (
        <div style={{ padding: 12, color: '#ff3d57', fontSize: 11 }}>{String((error as any).message ?? error)}</div>
      ) : isLoading ? (
        <div style={{ padding: 20, textAlign: 'center', color: '#5a6070', fontSize: 11 }}>Loading…</div>
      ) : !sym ? (
        <div style={{ padding: 20, textAlign: 'center', color: '#3a4050', fontSize: 11 }}>Enter an underlying to view its options chain</div>
      ) : rows.length === 0 ? (
        <div style={{ padding: 20, textAlign: 'center', color: '#3a4050', fontSize: 11 }}>No contracts found</div>
      ) : (
        <div className="panel-body" style={{ overflow: 'auto' }}>
          <table style={{ fontSize: 10 }}>
            <thead>
              <tr>
                <th colSpan={5} style={{ color: '#00e676', borderRight: sep }}>CALLS</th>
                <th style={{ background: '#1a1e26' }}>STRIKE</th>
                <th colSpan={5} style={{ color: '#ff3d57', borderLeft: sep }}>PUTS</th>
              </tr>
              <tr>
                <th>Bid</th><th>Ask</th><th>IV</th><th>Δ</th><th style={{ borderRight: sep }} />
                <th style={{ background: '#1a1e26' }} />
                <th style={{ borderLeft: sep }} /><th>Δ</th><th>IV</th><th>Bid</th><th>Ask</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ strike, call, put }) => {
                const cs = call ? snaps[call.symbol] : undefined
                const ps = put  ? snaps[put.symbol]  : undefined
                return (
                  <tr key={strike}>
                    <td className="up">{fmtP(bid(cs))}</td>
                    <td className="white">{fmtP(ask(cs))}</td>
                    <td className="warn">{fmtIV(iv(cs))}</td>
                    <td className="up">{fmtD(dlt(cs))}</td>
                    <td style={{ borderRight: sep, whiteSpace: 'nowrap', background: underlying > strike ? 'rgba(41,121,255,0.08)' : undefined }}>
                      {call && <>
                        <button onClick={() => onTrade(call.symbol, 'buy')}  style={tradeBtn('buy')}>B</button>
                        <button onClick={() => onTrade(call.symbol, 'sell')} style={tradeBtn('sell')}>S</button>
                      </>}
                    </td>
                    <td style={{ fontWeight: 700, color: '#e8ecf4', background: '#1a1e26', textAlign: 'center' }}>{strike.toFixed(2)}</td>
                    <td style={{ borderLeft: sep, whiteSpace: 'nowrap', background: underlying > 0 && underlying < strike ? 'rgba(41,121,255,0.08)' : undefined }}>
                      {put && <>
                        <button onClick={() => onTrade(put.symbol, 'buy')}  style={tradeBtn('buy')}>B</button>
                        <button onClick={() => onTrade(put.symbol, 'sell')} style={tradeBtn('sell')}>S</button>
                      </>}
                    </td>
                    <td className="down">{fmtD(dlt(ps))}</td>
                    <td className="warn">{fmtIV(iv(ps))}</td>
                    <td className="up">{fmtP(bid(ps))}</td>
                    <td className="white">{fmtP(ask(ps))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────
export function OrdersPanel() {
  const [tab, setTab] = useState<'open' | 'all' | 'chain' | 'new'>('open')
  const [prefill, setPrefill] = useState<{ symbol: string; side: 'buy' | 'sell' } | null>(null)
  const qc = useQueryClient()

  const { data: orders = [] } = useQuery<Order[]>({
    queryKey: ['orders', tab === 'all' ? 'all' : 'open'],
    queryFn: () => api.orders(tab === 'all' ? 'all' : 'open', 50),
    refetchInterval: 5000,
    enabled: tab === 'open' || tab === 'all',
  })

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.cancelOrder(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['orders'] }),
  })

  const TabBtn = ({ id, label }: { id: 'open' | 'all' | 'chain' | 'new'; label: string }) => (
    <button
      onClick={() => { if (id === 'new') setPrefill(null); setTab(id) }}
      style={{
        background: 'none',
        border: 'none',
        color: tab === id ? (id === 'new' ? '#00e676' : '#e8ecf4') : '#3a4050',
        fontSize: 9,
        fontWeight: 700,
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        cursor: 'pointer',
        padding: '0 4px',
        borderBottom: tab === id ? `1px solid ${id === 'new' ? '#00e676' : '#2979ff'}` : '1px solid transparent',
        fontFamily: 'inherit',
      }}
    >
      {label}
    </button>
  )

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="panel-header">
        <span>Orders</span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <TabBtn id="open"  label="Open" />
          <TabBtn id="all"   label="Recent" />
          <TabBtn id="chain" label="Options" />
          <TabBtn id="new"   label="+ New" />
          {(tab === 'open' || tab === 'all') && <span className="dim">{orders.length}</span>}
        </div>
      </div>

      {tab === 'new' ? (
        <NewOrderForm
          key={prefill?.symbol ?? 'manual'}
          onDone={() => setTab('open')}
          defaultSymbol={prefill?.symbol ?? ''}
          defaultSide={prefill?.side ?? 'buy'}
        />
      ) : tab === 'chain' ? (
        <OptionsChainTab onTrade={(symbol, side) => { setPrefill({ symbol, side }); setTab('new') }} />
      ) : (
        <div className="panel-body">
          {orders.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: '#3a4050' }}>
              {tab === 'open' ? 'No open orders' : 'No recent orders'}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Time</th>
                  <th style={{ textAlign: 'left' }}>Symbol</th>
                  <th>Side</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {orders.map(o => (
                  <OrderRow
                    key={o.id}
                    o={o}
                    onCancel={tab === 'open' ? () => cancelMutation.mutate(o.id) : undefined}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
