import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { formatUnits, isAddress, maxUint256, parseUnits, zeroAddress } from 'viem'
import { useAccount, useConnect, useDisconnect, useReadContract, useReadContracts, useSwitchChain } from 'wagmi'
import { erc20Abi, factoryAbi, guardAbi, reactiveAbi } from './abi'
import { fetchRecent, fetchTxs, type ApiEvent } from './api'
import { baseAddr, baseSepolia, baseTx, cfg, configured, lasna, lasnaAddr, lasnaTx, short } from './config'
import { useLoopEvents, useTx, type ChainEvt } from './hooks'

const DEAD = '0x000000000000000000000000000000000000dEaD'
const fmt = (v?: bigint) => (v === undefined ? '…' : v === maxUint256 ? 'UNLIMITED' : formatUnits(v, 18))
const REASONS: Record<string, string> = { unlimited: 'unlimited approval', 'spender-not-allowed': 'spender is not trusted', 'over-cap': 'over your allowance cap', 'spender-removed': 'spender was removed from your list' }

const Logo = ({ className = 'h-8 w-8' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden>
    <path d="M12 2.5 4 5.5v6.2c0 4.6 3.2 8.4 8 9.8 4.8-1.4 8-5.2 8-9.8V5.5l-8-3Z" className="fill-emerald-500/15 stroke-emerald-400" strokeWidth="1.5" />
    <path d="m8.5 12 2.5 2.5 4.5-5" className="stroke-emerald-400" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)
function Card({ title, children, right, className = '' }: { title: string; children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg shadow-black/20 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}
const Btn = ({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...p} className={`rounded-lg bg-emerald-500 px-3.5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40 ${p.className ?? ''}`}>{children}</button>
)
const Link = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-mono text-sky-400 underline-offset-2 hover:underline">{children}</a>
)
const Chain = ({ c }: { c: 'base' | 'lasna' }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${c === 'base' ? 'bg-blue-500/15 text-blue-300' : 'bg-violet-500/15 text-violet-300'}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${c === 'base' ? 'bg-blue-400' : 'bg-violet-400'}`} />
    {c === 'base' ? 'Base Sepolia' : 'Reactive Lasna'}
  </span>
)
const Pill = ({ tone, children }: { tone: 'ok' | 'warn' | 'bad'; children: ReactNode }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${{ ok: 'bg-emerald-500/15 text-emerald-300', warn: 'bg-amber-500/15 text-amber-300', bad: 'bg-rose-500/15 text-rose-300' }[tone]}`}>{children}</span>
)
function Switch({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2 text-sm">
      <span>
        <span className="text-slate-100">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-5 w-9 shrink-0 rounded-full bg-slate-700 transition after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition peer-checked:bg-emerald-500 peer-checked:after:translate-x-4 peer-disabled:opacity-40" />
    </label>
  )
}
function TxState({ t, explorer }: { t: ReturnType<typeof useTx>; explorer?: (h: string) => string }) {
  if (t.status === 'idle') return null
  const color = t.status === 'confirmed' ? 'text-emerald-400' : t.status === 'failed' ? 'text-red-400' : 'text-amber-400'
  const text = { signing: 'Waiting for wallet signature…', pending: 'Pending confirmation…', confirmed: 'Confirmed', failed: `Failed: ${t.error ?? 'transaction reverted'}` }[t.status]
  return <p className={`mt-2 text-xs ${color}`}>{text} {t.hash && <Link href={(explorer ?? baseTx)(t.hash)}>{short(t.hash)}</Link>}</p>
}

/** The three hops of the product, used on the landing screen. */
function HowItWorks() {
  const steps: { c: 'base' | 'lasna'; t: string; d: string }[] = [
    { c: 'base', t: 'Your Guard approves a spender', d: 'The Guard is a vault you own. Every approval it makes emits an event.' },
    { c: 'lasna', t: 'react() checks your policy', d: 'A reactive contract sees the event and decides: keep it or revoke it.' },
    { c: 'base', t: 'A callback revokes it', d: 'The Guard sets the allowance back to zero. No bot, no server.' },
  ]
  return (
    <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
      {steps.map((s, i) => (
        <div key={s.t} className="contents">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="mb-2 flex items-center gap-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-slate-800 text-xs font-semibold text-slate-300">{i + 1}</span><Chain c={s.c} /></div>
            <p className="font-medium text-slate-100">{s.t}</p>
            <p className="mt-1 text-sm text-slate-400">{s.d}</p>
          </div>
          {i < 2 && <div className="hidden items-center text-slate-600 md:flex">→</div>}
        </div>
      ))}
    </div>
  )
}

const RECENT: Record<string, (e: ApiEvent) => string> = {
  guard_created: () => 'Guard created',
  guard_registered: () => 'react() registered the Guard',
  approved: (e) => `Guard approved ${fmt(BigInt(e.value ?? 0))}`,
  revoke_requested: (e) => `react() decided: REVOKE${e.data?.reason ? ` (${REASONS[e.data.reason] ?? e.data.reason})` : ''}`,
  approval_ignored: (e) => `react() decided: keep ${fmt(BigInt(e.value ?? 0))}`,
  revoked: (e) => `Guard revoked (was ${fmt(BigInt(e.value ?? 0))})`,
}

/** Past loops from every Guard, shown before a wallet is connected. Data is the backend index (or its snapshot), never typed in by hand. */
function RecentActivity() {
  const q = useQuery({ queryKey: ['recent'], queryFn: fetchRecent, staleTime: 60_000 })
  // a zero-value approval_ignored is the reactive contract seeing its own revoke, not a policy decision
  // the index orders by block number, which is not comparable across two chains, so order by block time here
  const rows = (q.data?.events ?? []).filter((e) => RECENT[e.kind] && !(e.kind === 'approval_ignored' && e.value === '0'))
    .sort((a, b) => (b.blockTime ?? '').localeCompare(a.blockTime ?? '')).slice(0, 14)
  if (!rows.length) return null
  return (
    <Card title="Recent on-chain activity" right={<span className="text-xs text-slate-500">{q.data?.generatedAt ? `Indexed from both chains on ${new Date(q.data.generatedAt).toLocaleDateString()}` : 'Indexed from both chains'}</span>}>
      <ul className="divide-y divide-slate-800 text-sm">
        {rows.map((e) => {
          const c = e.chainId === lasna.id ? 'lasna' : 'base'
          return (
            <li key={`${e.chainId}:${e.txHash}:${e.logIndex}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex items-center gap-2"><Chain c={c} />{RECENT[e.kind](e)} {e.guard && <span className="font-mono text-slate-500">Guard {short(e.guard)}</span>}</span>
              <span className="text-xs text-slate-400">{e.blockTime ? `${new Date(e.blockTime).toLocaleString()} · ` : ''}<Link href={(c === 'lasna' ? lasnaTx : baseTx)(e.txHash)}>{short(e.txHash)}</Link></span>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export default function App() {
  const { address, isConnected, chainId } = useAccount()
  const { connect, connectors, isPending: connecting } = useConnect()
  const { disconnect } = useDisconnect()
  const { switchChain } = useSwitchChain()
  const wrongNet = isConnected && chainId !== baseSepolia.id
  const connectBtn = <Btn disabled={connecting || !connectors.length} onClick={() => connect({ connector: connectors[0] })}>{connecting ? 'Connecting…' : 'Connect wallet'}</Btn>

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-5 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo className="h-9 w-9" />
          <div>
            <h1 className="text-xl font-bold leading-tight tracking-tight">ChainGuard</h1>
            <p className="text-sm text-slate-400">Dangerous token approvals, revoked automatically. No bot.</p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-sm">
          {isConnected ? (
            <>
              {wrongNet ? <Pill tone="bad">Wrong network</Pill> : <Chain c="base" />}
              <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-mono text-slate-300">{short(address!)}</span>
              <button onClick={() => disconnect()} className="text-slate-500 hover:text-slate-200">Disconnect</button>
            </>
          ) : connectBtn}
        </div>
      </header>

      {!configured && (
        <Card title="Configuration needed">
          <p className="text-sm text-amber-300">Contract addresses are not configured. Set <code>VITE_MOCK_ERC20</code>, <code>VITE_GUARD_FACTORY</code> and <code>VITE_CHAINGUARD_REACTIVE</code> after deploying (see docs/DEPLOYMENT.md). No data is shown until real contracts are configured.</p>
        </Card>
      )}
      {wrongNet && <Card title="Switch network"><Btn onClick={() => switchChain({ chainId: baseSepolia.id })}>Switch to Base Sepolia</Btn></Card>}
      {!isConnected && configured && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">Set it and forget it</p>
          <h2 className="mt-2 max-w-3xl text-4xl font-bold leading-tight tracking-tight text-balance">An unlimited approval is how wallets get drained. ChainGuard revokes it before anyone can use it.</h2>
          <p className="mt-3 max-w-2xl text-slate-400">Set a policy once. A reactive contract on Reactive Lasna watches your Guard on Base Sepolia and revokes any approval that breaks the policy.</p>
          <div className="mt-5 flex items-center gap-3">{connectBtn}<span className="text-sm text-slate-500">Base Sepolia testnet</span></div>
          <div className="mt-8"><HowItWorks /></div>
        </section>
      )}
      {!isConnected && configured && <RecentActivity />}
      {isConnected && !wrongNet && configured && <Dashboard owner={address!} />}

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 text-xs text-slate-500">
        <span>Contracts</span>
        {cfg.token && <span>Token <Link href={baseAddr(cfg.token)}>{short(cfg.token)}</Link></span>}
        {cfg.factory && <span>Factory <Link href={baseAddr(cfg.factory)}>{short(cfg.factory)}</Link></span>}
        {cfg.reactive && <span>Reactive (Lasna) <Link href={lasnaAddr(cfg.reactive)}>{short(cfg.reactive)}</Link></span>}
      </footer>
    </div>
  )
}

function Dashboard({ owner }: { owner: `0x${string}` }) {
  const qc = useQueryClient()
  const guards = useReadContract({ chainId: baseSepolia.id, address: cfg.factory, abi: factoryAbi, functionName: 'guardsOf', args: [owner], query: { refetchInterval: 3000 } })
  const guard = guards.data?.at(-1)
  const create = useTx('create-guard', undefined, () => void guards.refetch())

  if (guards.isLoading) return <Card title="Your Guard"><p className="text-sm text-slate-400">Loading…</p></Card>
  if (!guard)
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">Step 1</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight">Deploy your Guard</h2>
        <p className="mt-2 max-w-2xl text-slate-400">The Guard is a vault you own. It holds your tokens and is the approver, so ChainGuard can legitimately revoke its approvals. Default policy: revoke unlimited approvals. A little ETH goes with it to pay for revoke callbacks.</p>
        <Btn className="mt-5" disabled={create.status === 'signing' || create.status === 'pending'} onClick={() => create.send({ address: cfg.factory!, abi: factoryAbi, functionName: 'createGuard', value: parseUnits('0.002', 18) })}>Deploy Guard (+0.002 ETH callback gas)</Btn>
        <TxState t={create} />
        {guards.isError && <p className="mt-2 text-xs text-red-400">Could not read factory: {guards.error.message.split('\n')[0]}</p>}
        <div className="mt-8"><HowItWorks /></div>
      </section>
    )
  return <GuardView guard={guard} owner={owner} refresh={() => void qc.invalidateQueries()} />
}

function GuardView({ guard, owner, refresh }: { guard: `0x${string}`; owner: `0x${string}`; refresh: () => void }) {
  const token = cfg.token!
  const [spender, setSpender] = useState<string>(DEAD)
  const [amount, setAmount] = useState('100')
  const sp = isAddress(spender) ? spender : undefined
  const poll = { refetchInterval: 2000 }

  const policy = useReadContract({ chainId: baseSepolia.id, address: guard, abi: guardAbi, functionName: 'policy', query: poll })
  const mirrored = useReadContract({ chainId: lasna.id, address: cfg.reactive, abi: reactiveAbi, functionName: 'policies', args: [guard], query: { refetchInterval: 4000 } })
  const registeredOnLasna = useReadContract({ chainId: lasna.id, address: cfg.reactive, abi: reactiveAbi, functionName: 'registered', args: [guard], query: poll })
  const readyOnBase = useReadContract({ chainId: baseSepolia.id, address: guard, abi: guardAbi, functionName: 'ready', query: poll })
  const watched = useReadContract({ chainId: lasna.id, address: cfg.reactive, abi: reactiveAbi, functionName: 'tokens' })
  const tokenInfo = useReadContracts({
    allowFailure: true,
    contracts: (watched.data ?? []).flatMap((t) => [
      { chainId: baseSepolia.id, address: t, abi: erc20Abi, functionName: 'symbol' } as const,
      { chainId: baseSepolia.id, address: guard, abi: guardAbi, functionName: 'protectedToken', args: [t] } as const,
    ]),
    query: { enabled: !!watched.data?.length, refetchInterval: 4000 },
  })
  const bal = useReadContract({ chainId: baseSepolia.id, address: token, abi: erc20Abi, functionName: 'balanceOf', args: [guard], query: poll })
  const allowance = useReadContract({ chainId: baseSepolia.id, address: token, abi: erc20Abi, functionName: 'allowance', args: [guard, sp ?? zeroAddress], query: { refetchInterval: 1500, enabled: !!sp } })
  const restrictOn = useReadContract({ chainId: baseSepolia.id, address: guard, abi: guardAbi, functionName: 'restrictSpenders', query: poll })
  const restrictMirror = useReadContract({ chainId: lasna.id, address: cfg.reactive, abi: reactiveAbi, functionName: 'restrictSpenders', args: [guard], query: poll })
  const spenderOk = useReadContract({ chainId: baseSepolia.id, address: guard, abi: guardAbi, functionName: 'allowedSpender', args: [sp ?? zeroAddress], query: { ...poll, enabled: !!sp } })
  const spenderMirror = useReadContract({ chainId: lasna.id, address: cfg.reactive, abi: reactiveAbi, functionName: 'spenderAllowed', args: [guard, sp ?? zeroAddress], query: { ...poll, enabled: !!sp } })
  const events = useLoopEvents(guard, cfg.reactive)
  const apiTxs = useQuery({ queryKey: ['txs', guard], queryFn: () => fetchTxs(guard), refetchInterval: 10000 })

  const mint = useTx('mint-demo-tokens', guard, refresh)
  const approve = useTx('approve-unlimited', guard, refresh)
  const setPol = useTx('set-policy', guard, refresh)
  const limited = useTx('approve-limited', guard, refresh)
  const mode = useTx('set-spender-mode', guard, refresh)
  const rule = useTx('set-spender-allowed', guard, refresh)

  const p = policy.data
  const m = mirrored.data
  const policySync = p && m && p[0] === m[0] && p[1] === m[1] && p[2] === m[2]
  const modeSync = restrictMirror.data !== undefined && restrictMirror.data === restrictOn.data
  const ruleSync = !sp || (spenderMirror.data !== undefined && spenderMirror.data === spenderOk.data)
  const inSync = !!policySync && modeSync && ruleSync
  const ready = readyOnBase.data === true
  const registered = registeredOnLasna.data === true
  const tokenRows = (watched.data ?? []).map((t, i) => ({ addr: t, symbol: (tokenInfo.data?.[2 * i]?.result as string | undefined) ?? short(t), on: tokenInfo.data?.[2 * i + 1]?.result === true }))
  const busy = (t: { status: string }) => t.status === 'signing' || t.status === 'pending'
  const a = allowance.data

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-5">
        <Card title="Your Guard" right={<Pill tone={ready ? 'ok' : 'warn'}>{ready ? 'Protected' : 'Registering…'}</Pill>}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-3xl font-semibold tabular-nums">{bal.data !== undefined ? Number(formatUnits(bal.data, 18)).toLocaleString('en-US') : '…'} <span className="text-base font-normal text-slate-400">cgUSDC</span></p>
              <p className="mt-1 whitespace-nowrap text-xs text-slate-500">Vault <Link href={baseAddr(guard)}>{short(guard)}</Link> · owner <span className="font-mono">{short(owner)}</span></p>
            </div>
            <Btn className="shrink-0 whitespace-nowrap bg-slate-700 text-slate-100 hover:bg-slate-600" disabled={busy(mint)} onClick={() => mint.send({ address: token, abi: erc20Abi, functionName: 'mint', args: [guard, parseUnits('1000', 18)] })}>Mint 1,000 tokens</Btn>
          </div>
          <TxState t={mint} />
          <ol className="mt-4 space-y-1.5 border-t border-slate-800 pt-3 text-sm">
            <li className={`flex items-center justify-between gap-2 ${registered ? 'text-slate-200' : 'text-amber-300'}`}><span>{registered ? '✓' : '…'} Registered by the reactive contract{registeredOnLasna.isError ? ' (Lasna RPC unavailable)' : ''}</span><Chain c="lasna" /></li>
            <li className={`flex items-center justify-between gap-2 ${ready ? 'text-slate-200' : 'text-amber-300'}`}><span>{ready ? '✓' : '…'} Confirmation callback received</span><Chain c="base" /></li>
            {tokenRows.map((t) => (
              <li key={t.addr} className={`flex items-center justify-between gap-2 ${t.on ? 'text-slate-200' : 'text-amber-300'}`}><span>{t.on ? '✓' : '…'} Watching {t.symbol} <Link href={baseAddr(t.addr)}>{short(t.addr)}</Link></span><span className="text-xs text-slate-500">{t.on ? 'protected' : 'not confirmed yet'}</span></li>
            ))}
            {!tokenRows.length && <li className="text-xs text-slate-500">{watched.isError ? 'Could not read the token allowlist from Lasna.' : 'Reading allowlist…'}</li>}
          </ol>
          {!ready && <p className="mt-3 text-xs text-amber-400">Approvals and policy changes stay disabled until Lasna confirms. This is an on-chain handshake, not a timer. You can still withdraw your funds at any time.</p>}
          <p className="mt-3 text-xs text-slate-500">Only watched tokens can be approved. NFT approvals and other tokens are unsupported; you can still withdraw them.</p>
        </Card>

        <Card title="Your policy" right={<span className={`text-xs ${inSync ? 'text-emerald-400' : 'text-amber-400'}`}>{m === undefined ? 'Reading Lasna…' : inSync ? 'Mirrored on Reactive Lasna ✓' : 'Syncing to Reactive Lasna…'}</span>}>
          <div className="divide-y divide-slate-800">
            <Switch label="Protection enabled" checked={p?.[0] ?? false} disabled={!p || !ready || busy(setPol)} onChange={(v) => setPol.send({ address: guard, abi: guardAbi, functionName: 'setPolicy', args: [v, p![1], p![2]] })} />
            <Switch label="Revoke unlimited approvals" checked={p?.[1] ?? false} disabled={!p || !ready || busy(setPol)} onChange={(v) => setPol.send({ address: guard, abi: guardAbi, functionName: 'setPolicy', args: [p![0], v, p![2]] })} />
            <Switch label="Trusted spenders only" hint="Revoke any approval to a spender that is not on your list, even a small one." checked={restrictOn.data ?? false} disabled={!ready || busy(mode)} onChange={(v) => mode.send({ address: guard, abi: guardAbi, functionName: 'setSpenderMode', args: [v] })} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-slate-950/60 px-3 py-2 text-sm">
            <span className="text-slate-400">Spender <span className="font-mono text-slate-300">{sp ? short(sp) : '—'}</span> is {spenderOk.data ? <span className="text-emerald-400">trusted</span> : <span className="text-slate-300">not on your list</span>}</span>
            <button disabled={!ready || !sp || busy(rule)} onClick={() => rule.send({ address: guard, abi: guardAbi, functionName: 'setSpenderAllowed', args: [sp!, !spenderOk.data] })} className="shrink-0 whitespace-nowrap rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40">{spenderOk.data ? 'Remove from list' : 'Trust this spender'}</button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Max allowance cap: {p ? (p[2] === 0n ? 'off' : formatUnits(p[2], 18)) : '…'}</p>
          <TxState t={setPol} /><TxState t={mode} /><TxState t={rule} />
        </Card>
      </div>

      <div className="space-y-5 lg:col-span-7">
        <Card title="Try it: approve a spender">
          <label className="block text-xs text-slate-400">Spender address<input value={spender} onChange={(e) => setSpender(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-emerald-500" /></label>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Btn className="bg-rose-500 text-white hover:bg-rose-400" disabled={!ready || !sp || busy(approve) || !p?.[0]} onClick={() => approve.send({ address: guard, abi: guardAbi, functionName: 'approveToken', args: [token, sp!, maxUint256] })}>Approve UNLIMITED</Btn>
            <span className="pb-2 text-xs text-slate-600">or</span>
            <label className="text-xs text-slate-400">Amount<input value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 block w-24 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-emerald-500" /></label>
            <Btn className="bg-slate-700 text-slate-100 hover:bg-slate-600" disabled={!ready || !sp || busy(limited) || !/^\d+(\.\d+)?$/.test(amount)} onClick={() => limited.send({ address: guard, abi: guardAbi, functionName: 'approveToken', args: [token, sp!, parseUnits(amount, 18)] })}>Approve limited</Btn>
            <div className="ml-auto text-right">
              <p className="text-xs text-slate-400">Allowance on-chain now</p>
              <p className={`font-mono text-2xl font-semibold ${a === 0n ? 'text-emerald-400' : a === maxUint256 ? 'text-rose-400' : 'text-slate-100'}`}>{fmt(a)}</p>
            </div>
          </div>
          {!ready && <p className="mt-2 text-xs text-amber-400">Disabled until your Guard is registered and confirmed by Reactive Lasna.</p>}
          {ready && !inSync && <p className="mt-2 text-xs text-amber-400">Your latest policy change has not reached Lasna yet; wait for “Mirrored” before relying on it.</p>}
          <TxState t={approve} /><TxState t={limited} />
        </Card>

        <Loop events={events.data} loading={events.isLoading} error={events.isError} spender={sp} allowance={a} />
      </div>

      <div className="lg:col-span-12">
        <Card title="On-chain history" right={apiTxs.data?.transactions.length ? <span className="text-xs text-slate-500">{apiTxs.data.transactions.length} transactions indexed by the backend</span> : undefined}>
          {events.data?.length ? (
            <ul className="divide-y divide-slate-800 text-sm">
              {events.data.map((e) => (
                <li key={e.txHash + e.kind} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex items-center gap-2"><Chain c={e.chain} />{label(e)} <span className="font-mono text-slate-500">→ {short(e.spender)}</span></span>
                  <span className="text-xs text-slate-400">{new Date(e.ts * 1000).toLocaleTimeString()} · <Link href={(e.chain === 'lasna' ? lasnaTx : baseTx)(e.txHash)}>{short(e.txHash)}</Link></span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500">No on-chain events yet.</p>}
        </Card>
      </div>
    </div>
  )
}

const label = (e: ChainEvt) => ({ approved: `Guard approved ${fmt(e.value)}`, reactive: `react() decided: REVOKE${e.reason ? ` (${REASONS[e.reason] ?? e.reason})` : ''}`, ignored: `react() decided: keep ${fmt(e.value)}`, revoked: `Guard revoked (was ${fmt(e.value)})` }[e.kind])

/** Follows the newest approval through the loop: origin event, react() verdict on Lasna, callback on Base Sepolia. */
function Loop({ events, loading, error, spender, allowance }: { events?: ChainEvt[]; loading: boolean; error: boolean; spender?: string; allowance?: bigint }) {
  const mine = (events ?? []).filter((e) => !spender || e.spender.toLowerCase() === spender.toLowerCase())
  const ap = mine.find((e) => e.kind === 'approved' && e.value !== 0n)
  // the chains' clocks differ by a second or two, so allow the Lasna block to be slightly "before" the approval
  const verdict = ap && mine.filter((e) => (e.kind === 'reactive' || e.kind === 'ignored') && e.value === ap.value && e.ts >= ap.ts - 3).at(-1)
  const revoke = verdict?.kind === 'reactive'
  const rv = ap && revoke ? mine.filter((e) => e.kind === 'revoked' && e.block >= ap.block).at(-1) : undefined
  const kept = verdict?.kind === 'ignored'
  const stages: { c: 'base' | 'lasna'; t: string; d: string; state: 'done' | 'active' | 'idle' | 'skip'; ev?: ChainEvt }[] = [
    { c: 'base', t: 'Approval event', d: ap ? `${fmt(ap.value)} → ${short(ap.spender)}` : 'Waiting for an approval', state: ap ? 'done' : 'idle', ev: ap },
    { c: 'lasna', t: 'react() checks policy', d: revoke ? `REVOKE: ${REASONS[verdict.reason ?? ''] ?? verdict.reason}` : kept ? 'KEEP: within your policy' : ap ? 'Deciding…' : 'Runs on every approval', state: verdict ? 'done' : ap ? 'active' : 'idle', ev: verdict },
    { c: 'base', t: 'Callback', d: rv ? 'Guard revoked the allowance' : kept ? 'Not needed' : revoke ? 'On its way…' : 'Revokes if the policy says so', state: rv ? 'done' : kept ? 'skip' : revoke ? 'active' : 'idle', ev: rv },
  ]
  const dot = { done: 'bg-emerald-500 text-slate-950', active: 'animate-pulse bg-amber-400 text-slate-950', idle: 'bg-slate-800 text-slate-500', skip: 'bg-slate-800 text-slate-500' }
  return (
    <Card title="Live reactive loop" right={rv && ap ? <Pill tone="ok">approval → revoke: {Math.max(0, rv.ts - ap.ts)}s</Pill> : undefined}>
      {error && <p className="mb-2 text-xs text-red-400">Could not read chain events right now (RPC). Retrying…</p>}
      <div className="grid items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {stages.map((s, i) => (
          <div key={s.t} className="contents">
            <div className={`rounded-xl border p-3 ${s.state === 'done' ? 'border-emerald-500/40 bg-emerald-500/5' : s.state === 'active' ? 'border-amber-400/40 bg-amber-400/5' : 'border-slate-800 bg-slate-950/60'}`}>
              <div className="mb-2 flex items-center gap-2"><span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${dot[s.state]}`}>{s.state === 'done' ? '✓' : s.state === 'skip' ? '–' : i + 1}</span><Chain c={s.c} /></div>
              <p className="text-sm font-medium text-slate-100">{s.t}</p>
              <p className={`mt-0.5 text-xs ${s.state === 'done' ? 'text-slate-300' : 'text-slate-500'}`}>{s.d}</p>
              <p className="mt-1.5 h-4 text-xs">{s.ev && <Link href={(s.ev.chain === 'lasna' ? lasnaTx : baseTx)(s.ev.txHash)}>{short(s.ev.txHash)} ↗</Link>}</p>
            </div>
            {i < 2 && <div className={`hidden items-center md:flex ${stages[i + 1].state === 'idle' ? 'text-slate-700' : 'text-emerald-400'}`}>→</div>}
          </div>
        ))}
      </div>
      <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${rv && allowance === 0n ? 'bg-emerald-500/10 text-emerald-300' : kept ? 'bg-slate-800/60 text-slate-300' : 'bg-slate-950/60 text-slate-500'}`}>
        {rv && allowance === 0n ? 'Revoked automatically. The allowance is 0 on-chain.' : rv ? 'Revoked by the callback.' : kept ? 'Approval kept: it is within your policy, so no callback was sent.' : ap ? 'Waiting for Reactive Lasna…' : loading ? 'Loading events…' : 'Approve a spender above to watch the loop run.'}
      </p>
    </Card>
  )
}
