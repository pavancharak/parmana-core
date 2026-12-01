# External assessment: lattice cryptography findings, 2026-11-30

Status: verification note. Read-only. No code changed.

## What is being assessed

Two external sources, read on 2026-11-30:

1. **CIRG, "Initial Assessment of Anthropic's Findings on Lattice Cryptography"** (dated 30 November 2026). The statement is by the Cryptography Incident Review Group. We could not reach its website from the sandbox, so this assessment is based on the full text supplied to us, not on the live page.
2. **`anthropics/formal-math`**, the Lean 4 repository the CIRG statement cites. We cloned it read-only at commit `487d559` and read its README and the lattice formalisation.

## What is verified, and how

| Claim                                                                                                  | Status                              | Basis                                                                                                          |
| ------------------------------------------------------------------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Anthropic published a formal collection of lattice results                                             | Verified                            | The repository exists, is public, and its `lattices/` folder holds four papers' results.                       |
| Paper 1 gives a quantum quasi-polynomial algorithm for search Module-LWE, for fixed rank               | Verified as a stated formal theorem | `lattices/PaperDefs/P01/Cases.lean`, `ModuleLWETheorem`: time `2^(c · rank⁸ · log²(n))`, for every fixed rank. |
| The result is asymptotic in the degree n                                                               | Verified                            | The theorem quantifies over `∀ᶠ n` (sufficiently large powers of two). It makes no claim at n = 256.           |
| The algorithms are not practical for ML-KEM or ML-DSA parameters                                       | Stated by the authors               | The `lattices/README.md` says so. We did not check the parameter arithmetic.                                   |
| The results were produced by an internal research model and the formalisation was written by AI models | Stated by the authors               | The `lattices/README.md`.                                                                                      |
| The repository is a research artifact, not maintained                                                  | Stated by the authors               | The `lattices/README.md`.                                                                                      |

## What is not verified

- **The Lean proofs.** We have not built the project. The README says the build takes over an hour on 12 cores, with 12 GB of memory and 21 GB of disk. The authors also say that only `Challenge/` contains `sorry`, meaning the statements are stated and the proofs elsewhere. We have not checked either claim.
- **Papers 2 to 4.** They cover other lattice problems (approximate SVP reductions, a converse of the dual attack, and public-key encryption from GapSVP). We have not assessed their claims.
- **Classical improvements.** The repository does not address whether classical attacks have improved. The CIRG statement says they have not, for mainstream systems. We have not verified that.
- **The cost estimate.** The CIRG statement says AI models were used to optimise the attack and estimate its cost. We have not checked that estimate, and we have not derived a cost for any Parmana parameter set.

## What this means for Parmana

- **ML-DSA-65 is the parameter set Parmana uses for its optional hybrid signature.** The verified result concerns growing degree, and the formal theorem makes no claim at degree 256. Neither source gives a cost for ML-DSA-65 specifically, so we should not state one.
- **The hybrid still applies.** Parmana's hybrid requires both Ed25519 and ML-DSA-65 to verify. Ed25519 is a discrete-log scheme, so this finding does not affect it. Its quantum risk is separate and long known.
- **The docs should say "externally reported, not independently verified."** That is accurate for the CIRG statement, and for the Lean repository as far as we have read it.
- **No change to the frozen integrity core or to the signature design follows from these sources.** If the Lean build or an independent review changes the picture, reopen this note.

## Next steps, if the question matters for a decision

1. Build the Lean project (`lake build` in `lattices/`, per its README) and run the axiom check. This takes a long build on a machine with enough memory and disk.
2. Get an independent cryptanalyst to review the parameter-level claim for ML-DSA-65.
3. Track the follow-up work the CIRG statement says is expected, on whether the attack can be improved.
