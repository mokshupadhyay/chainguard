# 3-minute demo (UI)
1. Connect wallet on Base Sepolia. Click **Deploy Guard** (confirm in wallet).
2. Click **Mint 1,000 demo tokens into Guard**.
3. Wait until the policy card says **Policy active on Reactive Lasna ✓**.
4. Click **Approve UNLIMITED** (spender prefilled). Allowance turns red (UNLIMITED).
5. Watch **Reactive loop status**: approval → react() decision on Lasna → callback → allowance 0. Open each explorer link.
6. Try **Approve limited** (100): no revoke — the policy only targets unlimited.
7. Turn on **Trusted spenders → revoke approvals to any spender not on the list**, wait for “Mode active on Reactive Lasna ✓”, and **Approve limited** again: this time the loop revokes it (`spender-not-allowed`). Click **Trust this spender** and approve again: it stays.

Hashes from the first live run (3 Dec 2026) are in the README under "Full loop on-chain": approval `0xd01b2921…1304fd` (Base Sepolia) → `react()` `0x74ce07cb…589666` (Lasna) → revoke callback `0xf0fbcc11…24f45f` (Base Sepolia).
