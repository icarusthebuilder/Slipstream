import type { TransactionInstruction } from '@solana/web3.js'
import {
  LIGHTHOUSE_PROGRAM_ADDRESS, LighthouseInstruction,
  getAssertAccountInfoInstructionDataDecoder, getAssertAccountInfoMultiInstructionDataDecoder,
  getAssertTokenAccountInstructionDataDecoder, getAssertTokenAccountMultiInstructionDataDecoder,
  getAssertAccountDataInstructionDataDecoder, getAssertMintAccountInstructionDataDecoder,
} from 'lighthouse-sdk'

const assertions = {
  [LighthouseInstruction.AssertAccountInfo]: getAssertAccountInfoInstructionDataDecoder(),
  [LighthouseInstruction.AssertAccountInfoMulti]: getAssertAccountInfoMultiInstructionDataDecoder(),
  [LighthouseInstruction.AssertTokenAccount]: getAssertTokenAccountInstructionDataDecoder(),
  [LighthouseInstruction.AssertTokenAccountMulti]: getAssertTokenAccountMultiInstructionDataDecoder(),
  [LighthouseInstruction.AssertAccountData]: getAssertAccountDataInstructionDataDecoder(),
  [LighthouseInstruction.AssertMintAccount]: getAssertMintAccountInstructionDataDecoder(),
}

export function isWalletAssertion(ix: TransactionInstruction): boolean {
  if (ix.programId.toBase58() !== LIGHTHOUSE_PROGRAM_ADDRESS || ix.keys.length !== 1) return false
  const discriminator = ix.data[0]
  if (discriminator === undefined || !Object.hasOwn(assertions, discriminator)) return false
  try {
    const [, end] = assertions[discriminator as keyof typeof assertions].read(ix.data, 0)
    return end === ix.data.length
  } catch { return false }
}
