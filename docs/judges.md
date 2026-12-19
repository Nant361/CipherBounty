# Reviewing CipherBounty

Can a public contract refuse an unaffordable payout while the available balance stays private?

The escrow receives a Zama encrypted input and runs three checks. The requested amount must be positive, no higher than the public reward ceiling and no greater than the encrypted available balance. `FHE.select` chooses the request or encrypted zero. The contract subtracts that selection and requests a signed outcome. It never publishes the inputs to the comparison. See [reserve and claim](../contracts/src/ProgramEscrowV2.sol#L225-L265) and [finalization](../contracts/src/ProgramEscrowV2.sol#L287-L317).

## A short walkthrough

Follow the [local setup](../README.md#run-the-guided-demo). No login, test funds or report keys are needed. If you are reading on GitHub without the app, the links in the [evidence table](../README.md#review-without-a-wallet) open the relevant transactions.

1. On the [overview](http://127.0.0.1:3097/#privacy), switch from **Public** to **Sponsor**, **Triager**, then **Researcher**. Compare the same Relay V2 payout after the researcher opted in and before the sponsor received a refund. The preview uses synthetic values disclosed by the demo participants. It does not log in as any wallet.
2. In the [guided demo](http://127.0.0.1:3097/demo), start with a deposit of 100 and an earlier payment of 40. Choose **Review the next report**. The triager authorizes the recipient. The sponsor decides the amount.
3. Choose **Check 70 cUSDCMock**. The public ceiling is 100. The hidden balance is 60, so the reservation goes to `NeedsRevision` and still leaves 60. A claim at this point fails. An outside observer sees a decline without the reason or either private amount.
4. Choose **Reserve 1 cUSDCMock** and **Claim 1 cUSDCMock**. It is the same award. The available budget becomes 59 on reservation and stays 59 on payout. The contract checks the actual transfer before reporting `Paid`.
5. Open [testnet receipts](http://127.0.0.1:3097/demo#receipts) and select **Verify receipts**. Seven links cover two public deployments. Each hash opens BscScan. Check the escrow's `Finalized` event. A transaction can succeed at the EVM level and record an unsuccessful business outcome.

![Local V2 replay showing a declined reservation and unchanged balance](images/v2-replay.png)

## Where the evidence comes from

| Evidence | How to reproduce | What it establishes |
| --- | --- | --- |
| [Local V2 replay](../contracts/test/ProgramEscrowV2.t.sol) | `npm run demo:v2` | Runs the contract with the Foundry FHEVM simulator and compares the signed-result flow and wallet-readable amounts with the [fixture](../packages/chain/demo-v2.json). The walkthrough explains the offchain review around it. |
| [Access checks](../contracts/test/ProgramEscrow.t.sol) | `forge test --offline --match-contract ProgramEscrowV2Test -vv` | Exercises the inherited amount permissions as well as V2 opt-in earnings. An unrelated wallet cannot read rewards, and the researcher cannot open the budget. |
| [Wrapper integration](../contracts/fork/BscToken.t.sol) | `npm run test:fork` | Uses a local chain-97 fork with the deployed token contracts and simulated FHEVM. A separate `npm run test:relayer` obtains a fresh testnet SDK input proof and checks it against the verifier on a fork. |
| [Relay V2](../packages/chain/deployments/bsc-release.json) | `npm run testnet:verify:release` | Checks the registered escrow, bytecode, public transaction order and final state across 22 transactions. The live payout and refund succeeded. Relay has settled. |
| [Sandbox V1](../packages/chain/deployments/bsc-web.json) | `npm run testnet:verify` and `npm run testnet:verify:web` | Checks the original payout and the subsequent live decline, revision and payout. These transactions belong to V1. |
| [Lab V1](../packages/chain/deployments/bsc-lab.json) | `npm run testnet:verify:lab` | Verifies the browser-created program and its independent history. |
| [Three-party workflow](../tests/web/disclosure.test.mjs) | `npm run test:web:disclosure` | Exercises encryption, feedback and publication consent with three local browser sessions, a temporary database and simulated contract state. |

The [browser verifier](../apps/web/src/server/demo.ts) checks a fixed list of transaction hashes, chain ID, confirmation depth, block hashes, escrow addresses, operation, award references and outcomes. Missing RPC data stays unavailable. A different result is flagged as a mismatch. It does not obtain private balances or rerun decryption. The local V2 rejection is a reproducible simulation. No new V2 rejection was broadcast for this walkthrough.

## Decryption permissions

| Data | Readers and timing |
| --- | --- |
| Report, severity and attachments | Author and assigned triager who received the encrypted envelope. A replacement needs a new key approval and the author's explicit re-sharing. Old copies cannot be recalled. |
| Feedback | Sending triager and author. |
| Suggested reward | Sending triager and sponsor. It does not set the final amount. |
| Available escrow balance | Sponsor through Zama permissions. |
| Reserved amount | Sponsor and, after a successful reservation, the designated researcher. |
| Actual payout | Sponsor and recipient. A zero transfer is retryable. V2 tracks partial transfers cumulatively. |
| Opt-in earnings | The recipient alone can read the total for that escrow. The inclusion transaction is public. |
| Public disclosure | Both parties approve the same text revision and then one publishes it. Editing the draft clears prior approvals. |

**Observable metadata.** Wallets, timing, award references, the public reward limit, status codes, minting, approvals and wrapping remain visible. A small program with a single wrap and payout can reveal clues about funding. The API sees participant addresses, message sizes and workflow metadata. CipherBounty does not offer anonymity. Only publish synthetic data in this demo.

## Try a new program

This optional exercise sends permanent transactions to BSC Testnet. It requires the [full local app](../README.md#run-the-full-app), three separate browser profiles with disposable wallets and testnet gas. Keep each profile on the same application origin. Do not share private keys or backups.

1. **Sponsor** opens [Create program](http://127.0.0.1:3097/programs/new), chooses a public reward limit of 3, enters the triager address, signs in and reviews the V2 deployment. Share the program link.
2. **Triager** opens Workspace and creates a report key. Back it up. The sponsor checks the full fingerprint through a trusted channel and approves the key. The sponsor also creates a key in Reviews for private recommendations.
3. **Sponsor** mints, approves and wraps 2 USDCMock in Funding, grants the temporary operator permission, deposits 2 cUSDCMock and finalizes. Revoke the operator permission when finished.
4. **Researcher** submits a synthetic report, backs up their key and signs the reward consent. **Triager** starts review, accepts and authorizes the reward. Acceptance alone does not reserve funds.
5. **Sponsor** attempts a 3 cUSDCMock reservation and finalizes the operation. Expect a decline because only 2 are available. Revise the same award to 1 and finalize. **Researcher** reveals the reserved amount, claims, finalizes and checks the payment.
6. **Optional closure** is permanent. Closing intake starts the settlement window. After the deadline the sponsor can refund only unreserved funds. Existing reservations remain payable.

For help with interrupted operations, read [recovery and mainnet readiness](readiness.md). For the original run, see [transaction-by-transaction evidence](testnet.md).
